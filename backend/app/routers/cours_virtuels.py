import uuid
from datetime import datetime, timezone, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import courriels, visio
from app import notifications
from app.routers.publications import _annee_courante
from app.config import parametres
from app.database import get_db
from app.dependances import exiger_roles, utilisateur_courant
from app.modeles import CoursVirtuel, PresenceCours, Utilisateur, maintenant
from app.routers.publications import _affecte, _cible_existe, _cibles, _etudiants_de_cible

routeur = APIRouter(prefix="/cours-virtuels", tags=["cours virtuels"])
GESTION = ("SCOLARITE", "ADMIN")


class CoursIn(BaseModel):
    titre: str
    matiere_id: uuid.UUID
    debut: datetime
    fin_prevue: datetime | None = None
    cible_type: Literal["PROMOTION"]
    cible_id: uuid.UUID
    notifier: bool = True


def _aware(instant: datetime) -> datetime:
    return instant if instant.tzinfo else instant.replace(tzinfo=timezone.utc)


def _accessible(cours: CoursVirtuel, utilisateur: Utilisateur, cibles: set) -> bool:
    if utilisateur.role in GESTION:
        return True
    if utilisateur.role == "ENSEIGNANT":
        return cours.enseignant_id == utilisateur.id
    return (cours.cible_type, cours.cible_id) in cibles  # RG28


def _vue(cours: CoursVirtuel, utilisateur: Utilisateur) -> dict:
    vue = {
        "id": str(cours.id),
        "titre": cours.titre,
        "matiere_id": str(cours.matiere_id),
        "statut": cours.statut,
        "debut_prevu": cours.debut_prevu.isoformat(),
        "fin_prevue": cours.fin_prevue.isoformat() if cours.fin_prevue else None,
        "debut_reel": cours.debut_reel.isoformat() if cours.debut_reel else None,
        "fin_reel": cours.fin_reel.isoformat() if cours.fin_reel else None,
        "cible": {"type": cours.cible_type, "id": str(cours.cible_id)},
        "joignable": cours.statut == "EN_COURS",  # RG26
    }
    if utilisateur.role == "ENSEIGNANT" and cours.enseignant_id == utilisateur.id:
        vue["nom_salle"] = cours.nom_salle  # visible du seul enseignant (RG25)
    return vue


def _cours_du_proprietaire(db: Session, cours_id: uuid.UUID, utilisateur: Utilisateur, gestion_ok: bool = False) -> CoursVirtuel:
    cours = db.get(CoursVirtuel, cours_id)
    if cours is None:
        raise HTTPException(404, "Cours introuvable.")
    autorise = cours.enseignant_id == utilisateur.id or (gestion_ok and utilisateur.role in GESTION)
    if not autorise:
        raise HTTPException(403, "Seul l'enseignant du cours peut effectuer cette action (RG28).")
    return cours


def _adresses(db: Session, ids: list) -> list[str]:
    if not ids:
        return []
    return list(db.scalars(select(Utilisateur.email).where(Utilisateur.id.in_(ids))).all())


def _prevenir(adresses: list[str], sujet: str, corps: str) -> None:
    for adresse in adresses:
        courriels.envoyer(adresse, sujet, corps)


@routeur.get("")
def lister(utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    cibles = _cibles(db, utilisateur)
    cours = db.scalars(select(CoursVirtuel).order_by(CoursVirtuel.debut_prevu)).all()
    return [_vue(c, utilisateur) for c in cours if _accessible(c, utilisateur, cibles)]


@routeur.get("/{cours_id}")
def detail(cours_id: uuid.UUID, utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    cours = db.get(CoursVirtuel, cours_id)
    if cours is None or not _accessible(cours, utilisateur, _cibles(db, utilisateur)):
        raise HTTPException(404, "Cours introuvable.")
    return _vue(cours, utilisateur)


@routeur.post("", status_code=201)
def planifier(donnees: CoursIn, utilisateur: Utilisateur = Depends(exiger_roles("ENSEIGNANT")), db: Session = Depends(get_db)):
    if not donnees.titre.strip():
        raise HTTPException(422, "Le titre est obligatoire (RG09).")
    debut = _aware(donnees.debut)
    if debut <= maintenant():
        raise HTTPException(422, "Le cours doit être planifié dans le futur.")
    fin = _aware(donnees.fin_prevue) if donnees.fin_prevue else None
    if fin is not None and fin <= debut:
        raise HTTPException(422, "La fin prévue doit être après le début.")
    if not _affecte(db, utilisateur, donnees.matiere_id):
        raise HTTPException(403, "Cette matière ne vous est pas affectée (RG08).")
    if not _cible_existe(db, donnees.cible_type, donnees.cible_id):
        raise HTTPException(404, "Cible introuvable.")

    cours = CoursVirtuel(
        enseignant_id=utilisateur.id,
        matiere_id=donnees.matiere_id,
        titre=donnees.titre.strip(),
        nom_salle=f"salle-{uuid.uuid4().hex}",  # RG25
        cible_type=donnees.cible_type,
        cible_id=donnees.cible_id,
        debut_prevu=debut,
        fin_prevue=fin,
        statut="PLANIFIEE",
    )
    db.add(cours)
    db.flush()
    adresses = _adresses(db, _etudiants_de_cible(db, donnees.cible_type, donnees.cible_id)) if donnees.notifier else []
    if donnees.notifier:
        notifications.mettre_en_file_cours(db, donnees.cible_type, donnees.cible_id, _annee_courante(), donnees.titre)
    db.commit()
    _prevenir(
        adresses,
        f"Cours virtuel planifié : {cours.titre}",
        f"Le cours « {cours.titre} » est planifié le {debut:%d/%m/%Y à %H:%M} (UTC). "
        "La salle sera accessible une fois démarrée par l'enseignant.",
    )
    return _vue(cours, utilisateur)


@routeur.post("/{cours_id}/demarrer")
def demarrer(cours_id: uuid.UUID, utilisateur: Utilisateur = Depends(exiger_roles("ENSEIGNANT")), db: Session = Depends(get_db)):
    cours = _cours_du_proprietaire(db, cours_id, utilisateur)
    if cours.statut != "PLANIFIEE":
        raise HTTPException(409, "Seul un cours planifié peut être démarré.")
    ouverture = _aware(cours.debut_prevu) - timedelta(minutes=5)
    if maintenant() < ouverture:
        heure_locale = ouverture.astimezone(timezone(timedelta(hours=3)))  # Madagascar, UTC+3
        raise HTTPException(409, f"La salle s'ouvre 5 minutes avant le début prévu : à partir de {heure_locale:%H:%M} (heure de Madagascar).")
    cours.statut = "EN_COURS"
    cours.debut_reel = maintenant()
    db.commit()
    return _vue(cours, utilisateur)


@routeur.post("/{cours_id}/terminer")
def terminer(cours_id: uuid.UUID, utilisateur: Utilisateur = Depends(exiger_roles("ENSEIGNANT")), db: Session = Depends(get_db)):
    cours = _cours_du_proprietaire(db, cours_id, utilisateur)
    if cours.statut != "EN_COURS":
        raise HTTPException(409, "Seul un cours en cours peut être terminé.")
    instant = maintenant()
    cours.statut = "TERMINEE"
    cours.fin_reel = instant
    # Clôture des présences encore ouvertes (RG27)
    db.query(PresenceCours).filter(
        PresenceCours.cours_id == cours.id, PresenceCours.sortie_le.is_(None)
    ).update({"sortie_le": instant}, synchronize_session=False)
    db.commit()
    return _vue(cours, utilisateur)


@routeur.post("/{cours_id}/annuler")
def annuler(cours_id: uuid.UUID, utilisateur: Utilisateur = Depends(exiger_roles("ENSEIGNANT", "SCOLARITE", "ADMIN")), db: Session = Depends(get_db)):
    cours = _cours_du_proprietaire(db, cours_id, utilisateur, gestion_ok=True)
    if cours.statut != "PLANIFIEE":
        raise HTTPException(409, "Seul un cours planifié peut être annulé.")
    cours.statut = "ANNULEE"
    adresses = _adresses(db, _etudiants_de_cible(db, cours.cible_type, cours.cible_id))
    db.commit()
    _prevenir(adresses, f"Cours annulé : {cours.titre}", f"Le cours « {cours.titre} » est annulé. Les étudiants ont été prévenus.")
    return _vue(cours, utilisateur)


@routeur.post("/{cours_id}/rejoindre")
def rejoindre(cours_id: uuid.UUID, utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    cours = db.get(CoursVirtuel, cours_id)
    if cours is None or not _accessible(cours, utilisateur, _cibles(db, utilisateur)):
        raise HTTPException(404, "Cours introuvable.")
    if cours.statut != "EN_COURS":
        raise HTTPException(409, "La salle n'est pas encore démarrée par l'enseignant (RG26).")

    moderateur = cours.enseignant_id == utilisateur.id
    if not moderateur:
        ouverte = db.scalar(select(PresenceCours).where(
            PresenceCours.cours_id == cours.id,
            PresenceCours.utilisateur_id == utilisateur.id,
            PresenceCours.sortie_le.is_(None),
        ))
        if ouverte is None:
            db.add(PresenceCours(cours_id=cours.id, utilisateur_id=utilisateur.id, entree_le=maintenant()))  # RG27
            db.commit()

    nom_affiche = f"{utilisateur.prenom} {utilisateur.nom}"
    return {
        "url": f"https://{parametres.jitsi_domaine}/{cours.nom_salle}",
        "jeton": visio.jeton_jitsi(cours.nom_salle, nom_affiche, moderateur, avatar=visio.url_avatar_signe(utilisateur.id)),
        "moderateur": moderateur,
    }


@routeur.post("/{cours_id}/quitter")
def quitter(cours_id: uuid.UUID, utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    presence = db.scalar(select(PresenceCours).where(
        PresenceCours.cours_id == cours_id,
        PresenceCours.utilisateur_id == utilisateur.id,
        PresenceCours.sortie_le.is_(None),
    ))
    if presence is not None:
        presence.sortie_le = maintenant()
        db.commit()
    return {"message": "Présence clôturée."}


@routeur.get("/{cours_id}/presences")
def presences(cours_id: uuid.UUID, utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    cours = _cours_du_proprietaire(db, cours_id, utilisateur, gestion_ok=True)
    lignes = db.execute(
        select(PresenceCours, Utilisateur)
        .join(Utilisateur, Utilisateur.id == PresenceCours.utilisateur_id)
        .where(PresenceCours.cours_id == cours.id)
        .order_by(PresenceCours.entree_le)
    ).all()
    return {
        "total_presents": len({presence.utilisateur_id for presence, _ in lignes}),
        "presences": [
            {
                "nom": f"{personne.prenom} {personne.nom}",
                "entree_le": presence.entree_le.isoformat(),
                "sortie_le": presence.sortie_le.isoformat() if presence.sortie_le else None,
            }
            for presence, personne in lignes
        ],
    }
