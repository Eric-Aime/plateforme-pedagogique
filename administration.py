import csv
import io
import secrets
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from app import courriels, securite
from app.config import parametres
from app.database import get_db
from app.dependances import exiger_roles
from app.modeles import Affectation, Inscription, Matiere, Parcours, Promotion, Reglage, Utilisateur, maintenant
from app.reglages import tous
from app.routers.auth import _corps_code, _nouveau_code, _revoquer_sessions, _valider_courriel
from app.routers.publications import _annee_courante

routeur = APIRouter(prefix="/administration", tags=["administration"])
GESTION = ("SCOLARITE", "ADMIN")
PERSONNEL = ("SCOLARITE", "ADMIN")
ANNEE_PATTERN = r"^\d{4}-\d{4}$"


class CompteIn(BaseModel):
    email: str
    nom: str = Field(min_length=1, max_length=100)
    prenom: str = Field(min_length=1, max_length=100)
    role: Literal["ETUDIANT", "ENSEIGNANT", "SCOLARITE", "ADMIN"]
    matricule: str | None = Field(default=None, max_length=20)


class InscriptionIn(BaseModel):
    utilisateur_id: uuid.UUID
    promotion_id: uuid.UUID


class ParcoursIn(BaseModel):
    code: str = Field(min_length=1, max_length=30)
    nom: str = Field(min_length=1, max_length=150)


class PromotionIn(BaseModel):
    parcours_id: uuid.UUID
    niveau: Literal["L1", "L2", "L3", "M1", "M2"]
    annee_academique: str = Field(pattern=ANNEE_PATTERN)


class MatiereIn(BaseModel):
    promotion_id: uuid.UUID
    code: str = Field(min_length=1, max_length=30)
    nom: str = Field(min_length=1, max_length=150)


class AffectationIn(BaseModel):
    utilisateur_id: uuid.UUID
    matiere_id: uuid.UUID


class ReglagesIn(BaseModel):
    taille_max_document_mo: int | None = Field(default=None, ge=1, le=100)
    taille_max_video_mo: int | None = Field(default=None, ge=1, le=2000)
    conservation_publications_ans: int | None = Field(default=None, ge=1, le=20)
    conservation_notifications_jours: int | None = Field(default=None, ge=7, le=365)
    conservation_journaux_jours: int | None = Field(default=None, ge=30, le=730)
    duree_jeton_acces_minutes: int | None = Field(default=None, ge=5, le=120)
    duree_jeton_rafraichissement_jours: int | None = Field(default=None, ge=1, le=30)
    types_fichiers: str | None = Field(default=None, min_length=3, max_length=200, pattern=r"^[a-z0-9]+(,[a-z0-9]+)*$")


# ---------- Outils internes ----------

def _inscrits_annee(db: Session) -> set:
    return set(db.scalars(select(Inscription.utilisateur_id).where(Inscription.annee_academique == _annee_courante())).all())


def _compte_vue(compte: Utilisateur, inscrits: set) -> dict:
    return {
        "id": str(compte.id),
        "nom": compte.nom,
        "prenom": compte.prenom,
        "email": compte.email,
        "matricule": compte.matricule,
        "role": compte.role,
        "est_actif": compte.est_actif,
        "verrouille_jusqua": compte.verrouille_jusqua.isoformat() if compte.verrouille_jusqua else None,
        "derniere_connexion": compte.derniere_connexion.isoformat() if compte.derniere_connexion else None,
        "en_attente_d_inscription": compte.role == "ETUDIANT" and compte.id not in inscrits,
    }


def _exiger_admin_pour(acteur: Utilisateur, role_cible: str) -> None:
    if role_cible in PERSONNEL and acteur.role != "ADMIN":
        raise HTTPException(403, "Seul l'administrateur gère les comptes de la scolarité et de l'administration.")


def _compte(db: Session, compte_id: uuid.UUID) -> Utilisateur:
    compte = db.get(Utilisateur, compte_id)
    if compte is None:
        raise HTTPException(404, "Compte introuvable.")
    return compte


# ---------- Comptes (UC02) ----------

@routeur.get("/comptes")
def lister_comptes(
    role: str | None = None,
    recherche: str | None = None,
    acteur: Utilisateur = Depends(exiger_roles(*GESTION)),
    db: Session = Depends(get_db),
):
    comptes = db.scalars(select(Utilisateur).order_by(Utilisateur.nom, Utilisateur.prenom)).all()
    if role:
        comptes = [c for c in comptes if c.role == role]
    if recherche:
        texte = recherche.lower()
        comptes = [c for c in comptes if texte in f"{c.nom} {c.prenom} {c.email} {c.matricule or ''}".lower()]
    inscrits = _inscrits_annee(db)
    return [_compte_vue(c, inscrits) for c in comptes]


@routeur.post("/comptes", status_code=201)
def creer_compte(donnees: CompteIn, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    _exiger_admin_pour(acteur, donnees.role)
    email = donnees.email.strip().lower()
    _valider_courriel(email)
    if db.scalar(select(Utilisateur.id).where(Utilisateur.email == email)) is not None:
        raise HTTPException(409, "Un compte existe déjà avec cette adresse.")
    if donnees.matricule and db.scalar(select(Utilisateur.id).where(Utilisateur.matricule == donnees.matricule)) is not None:
        raise HTTPException(409, "Ce matricule est déjà attribué.")
    # Mot de passe aléatoire que personne ne connaît : l'utilisateur le définit par « Mot de passe oublié »
    compte = Utilisateur(
        email=email,
        nom=donnees.nom.strip(),
        prenom=donnees.prenom.strip(),
        matricule=donnees.matricule,
        role=donnees.role,
        mot_de_passe_hash=securite.hacher(secrets.token_urlsafe(24)),
        est_actif=True,
    )
    db.add(compte)
    db.commit()
    courriels.envoyer(
        email,
        "Bienvenue sur la plateforme pédagogique",
        "Votre compte a été créé par la scolarité.\n\nPour définir votre mot de passe, utilisez « Mot de passe oublié » "
        "sur la page de connexion. Vous recevrez un code à 6 chiffres.",
    )
    return _compte_vue(compte, _inscrits_annee(db))


@routeur.post("/comptes/{compte_id}/desactiver")
def desactiver_compte(compte_id: uuid.UUID, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    compte = _compte(db, compte_id)
    _exiger_admin_pour(acteur, compte.role)
    if compte.id == acteur.id:
        raise HTTPException(422, "Vous ne pouvez pas désactiver votre propre compte.")
    compte.est_actif = False
    _revoquer_sessions(db, compte.id)  # toutes les sessions sont fermées (RG29 : jamais supprimé)
    db.commit()
    return _compte_vue(compte, _inscrits_annee(db))


@routeur.post("/comptes/{compte_id}/reactiver")
def reactiver_compte(compte_id: uuid.UUID, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    compte = _compte(db, compte_id)
    _exiger_admin_pour(acteur, compte.role)
    compte.est_actif = True
    db.commit()
    return _compte_vue(compte, _inscrits_annee(db))


@routeur.post("/comptes/{compte_id}/deverrouiller")
def deverrouiller_compte(compte_id: uuid.UUID, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    compte = _compte(db, compte_id)
    _exiger_admin_pour(acteur, compte.role)
    compte.tentatives_echec = 0
    compte.verrouille_jusqua = None
    db.commit()
    return _compte_vue(compte, _inscrits_annee(db))


@routeur.post("/comptes/{compte_id}/reinitialiser-mot-de-passe", status_code=202)
def reinitialiser_mot_de_passe(compte_id: uuid.UUID, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    compte = _compte(db, compte_id)
    _exiger_admin_pour(acteur, compte.role)
    code = _nouveau_code(db, compte.email, "REINITIALISATION", utilisateur_id=compte.id)
    db.commit()
    courriels.envoyer(compte.email, "Réinitialisation de votre mot de passe", _corps_code(code, "réinitialiser votre mot de passe"))
    return {"message": "Un code de réinitialisation a été envoyé à l'utilisateur."}


# ---------- Inscriptions (UC04) ----------

@routeur.get("/inscriptions/en-attente")
def etudiants_en_attente(acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    inscrits = _inscrits_annee(db)
    etudiants = db.scalars(select(Utilisateur).where(Utilisateur.role == "ETUDIANT", Utilisateur.est_actif.is_(True))).all()
    return [_compte_vue(e, inscrits) for e in etudiants if e.id not in inscrits]


@routeur.post("/inscriptions", status_code=201)
def rattacher_a_promotion(donnees: InscriptionIn, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    etudiant = _compte(db, donnees.utilisateur_id)
    if etudiant.role != "ETUDIANT":
        raise HTTPException(422, "Seul un étudiant peut être inscrit dans une promotion.")
    if db.get(Promotion, donnees.promotion_id) is None:
        raise HTTPException(404, "Promotion introuvable.")
    annee = _annee_courante()
    inscription = db.scalar(select(Inscription).where(
        Inscription.utilisateur_id == etudiant.id, Inscription.annee_academique == annee
    ))
    if inscription is None:  # RG06 : une seule inscription par année
        db.add(Inscription(utilisateur_id=etudiant.id, promotion_id=donnees.promotion_id, annee_academique=annee))
    else:
        inscription.promotion_id = donnees.promotion_id
    db.commit()
    return {"promotion_id": str(donnees.promotion_id), "annee_academique": annee}


@routeur.delete("/inscriptions/{utilisateur_id}")
def retirer_de_promotion(utilisateur_id: uuid.UUID, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    inscription = db.scalar(select(Inscription).where(
        Inscription.utilisateur_id == utilisateur_id, Inscription.annee_academique == _annee_courante()
    ))
    if inscription is None:
        raise HTTPException(404, "Aucune inscription pour cette année.")
    db.delete(inscription)
    db.commit()
    return {"message": "Étudiant retiré de la promotion."}


# ---------- Structure académique (UC03) ----------

@routeur.get("/structure")
def structure(acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    annee = _annee_courante()
    resultat = []
    for parcours in db.scalars(select(Parcours).order_by(Parcours.code)).all():
        promotions = []
        for promotion in db.scalars(select(Promotion).where(Promotion.parcours_id == parcours.id).order_by(Promotion.niveau)).all():
            effectif = db.scalar(select(func.count()).select_from(Inscription).where(
                Inscription.promotion_id == promotion.id, Inscription.annee_academique == annee
            ))
            matieres = []
            for matiere in db.scalars(select(Matiere).where(Matiere.promotion_id == promotion.id).order_by(Matiere.code)).all():
                enseignants = []
                for affectation in db.scalars(select(Affectation).where(
                    Affectation.matiere_id == matiere.id, Affectation.annee_academique == annee
                )).all():
                    enseignant = db.get(Utilisateur, affectation.utilisateur_id)
                    enseignants.append({"affectation_id": str(affectation.id), "nom": f"{enseignant.prenom} {enseignant.nom}"})
                matieres.append({"id": str(matiere.id), "code": matiere.code, "nom": matiere.nom, "enseignants": enseignants})
            promotions.append({
                "id": str(promotion.id), "niveau": promotion.niveau, "annee_academique": promotion.annee_academique,
                "effectif": effectif, "matieres": matieres,
            })
        resultat.append({"id": str(parcours.id), "code": parcours.code, "nom": parcours.nom, "promotions": promotions})
    return resultat


@routeur.post("/parcours", status_code=201)
def creer_parcours(donnees: ParcoursIn, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    if db.scalar(select(Parcours.id).where(Parcours.code == donnees.code)) is not None:
        raise HTTPException(409, "Ce code de parcours existe déjà.")
    parcours = Parcours(code=donnees.code.strip(), nom=donnees.nom.strip())
    db.add(parcours)
    db.commit()
    return {"id": str(parcours.id), "code": parcours.code}


@routeur.post("/promotions", status_code=201)
def creer_promotion(donnees: PromotionIn, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    if db.get(Parcours, donnees.parcours_id) is None:
        raise HTTPException(404, "Parcours introuvable.")
    if db.scalar(select(Promotion.id).where(
        Promotion.parcours_id == donnees.parcours_id,
        Promotion.niveau == donnees.niveau,
        Promotion.annee_academique == donnees.annee_academique,
    )) is not None:
        raise HTTPException(409, "Cette promotion existe déjà.")
    promotion = Promotion(parcours_id=donnees.parcours_id, niveau=donnees.niveau, annee_academique=donnees.annee_academique)
    db.add(promotion)
    db.commit()
    return {"id": str(promotion.id), "niveau": promotion.niveau}


@routeur.post("/matieres", status_code=201)
def creer_matiere(donnees: MatiereIn, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    if db.get(Promotion, donnees.promotion_id) is None:
        raise HTTPException(404, "Promotion introuvable.")
    matiere = Matiere(promotion_id=donnees.promotion_id, code=donnees.code.strip(), nom=donnees.nom.strip())
    db.add(matiere)
    db.commit()
    return {"id": str(matiere.id), "code": matiere.code}


@routeur.post("/affectations", status_code=201)
def affecter_enseignant(donnees: AffectationIn, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    enseignant = _compte(db, donnees.utilisateur_id)
    if enseignant.role != "ENSEIGNANT":
        raise HTTPException(422, "Seul un enseignant peut être affecté à une matière.")
    if db.get(Matiere, donnees.matiere_id) is None:
        raise HTTPException(404, "Matière introuvable.")
    annee = _annee_courante()
    if db.scalar(select(Affectation.id).where(
        Affectation.utilisateur_id == enseignant.id,
        Affectation.matiere_id == donnees.matiere_id,
        Affectation.annee_academique == annee,
    )) is not None:
        raise HTTPException(409, "Cette affectation existe déjà.")
    affectation = Affectation(utilisateur_id=enseignant.id, matiere_id=donnees.matiere_id, annee_academique=annee)
    db.add(affectation)
    db.commit()
    return {"id": str(affectation.id), "annee_academique": annee}


@routeur.delete("/affectations/{affectation_id}")
def retirer_affectation(affectation_id: uuid.UUID, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    affectation = db.get(Affectation, affectation_id)
    if affectation is None:
        raise HTTPException(404, "Affectation introuvable.")
    db.delete(affectation)
    db.commit()
    return {"message": "Affectation retirée."}


# ---------- Recherche, filtres, export et compteurs des comptes ----------

def _requete_comptes(role, niveau, parcours_id, statut, q):
    """Une seule source de vérité pour les filtres : liste paginée, export et compteurs."""
    annee = _annee_courante()
    inscrits = (
        select(
            Inscription.utilisateur_id.label("utilisateur_id"),
            Promotion.niveau.label("niveau"),
            Promotion.parcours_id.label("parcours_id"),
            Parcours.nom.label("parcours_nom"),
        )
        .join(Promotion, Inscription.promotion_id == Promotion.id)
        .join(Parcours, Promotion.parcours_id == Parcours.id)
        .where(Inscription.annee_academique == annee)
        .subquery()
    )
    requete = select(Utilisateur, inscrits.c.niveau, inscrits.c.parcours_nom).outerjoin(
        inscrits, inscrits.c.utilisateur_id == Utilisateur.id
    )
    conditions = []
    if role:
        conditions.append(Utilisateur.role == role)
    if niveau:
        conditions.append(inscrits.c.niveau == niveau)
    if parcours_id:
        conditions.append(inscrits.c.parcours_id == parcours_id)
    if statut == "actif":
        conditions.append(Utilisateur.est_actif.is_(True))
    elif statut == "desactive":
        conditions.append(Utilisateur.est_actif.is_(False))
    elif statut == "sans_promotion":
        conditions.append(inscrits.c.niveau.is_(None))
    if q and q.strip():
        motif = f"%{q.strip()}%"
        conditions.append(or_(
            Utilisateur.nom.ilike(motif), Utilisateur.prenom.ilike(motif),
            Utilisateur.email.ilike(motif), Utilisateur.matricule.ilike(motif),
        ))
    if conditions:
        requete = requete.where(and_(*conditions))
    return requete.order_by(Utilisateur.nom, Utilisateur.prenom)


def _ligne_compte(compte, niveau, parcours_nom) -> dict:
    if not compte.est_actif:
        statut = "desactive"
    elif compte.role == "ETUDIANT" and niveau is None:
        statut = "sans_promotion"
    else:
        statut = "actif"
    return {
        "id": str(compte.id), "nom": compte.nom, "prenom": compte.prenom, "email": compte.email,
        "role": compte.role, "matricule": compte.matricule, "niveau": niveau, "parcours": parcours_nom,
        "statut": statut,
        "verrouille": bool(compte.verrouille_jusqua and compte.verrouille_jusqua > maintenant()),
    }


@routeur.get("/comptes/recherche")
def rechercher_comptes(
    role: str | None = None,
    niveau: str | None = None,
    parcours_id: uuid.UUID | None = None,
    statut: str | None = None,
    q: str | None = None,
    page: int = Query(1, ge=1),
    taille: int = Query(25, ge=1, le=100),
    acteur: Utilisateur = Depends(exiger_roles(*GESTION)),
    db: Session = Depends(get_db),
):
    base = _requete_comptes(role, niveau, parcours_id, statut, q)
    total = db.scalar(select(func.count()).select_from(base.subquery()))
    lignes = db.execute(base.offset((page - 1) * taille).limit(taille)).all()
    return {
        "total": total,
        "page": page,
        "taille": taille,
        "elements": [_ligne_compte(compte, niv, parc) for compte, niv, parc in lignes],
    }


@routeur.get("/comptes/export")
def exporter_comptes(
    role: str | None = None,
    niveau: str | None = None,
    parcours_id: uuid.UUID | None = None,
    statut: str | None = None,
    q: str | None = None,
    acteur: Utilisateur = Depends(exiger_roles(*GESTION)),
    db: Session = Depends(get_db),
):
    """Export CSV des comptes filtrés. Séparateur « ; » et BOM UTF-8 : s'ouvre correctement dans Excel."""
    tampon = io.StringIO()
    ecrivain = csv.writer(tampon, delimiter=";")
    ecrivain.writerow(["Nom", "Prénom", "Email", "Rôle", "Matricule", "Niveau", "Parcours", "Statut"])
    for compte, niv, parc in db.execute(_requete_comptes(role, niveau, parcours_id, statut, q)).all():
        ligne = _ligne_compte(compte, niv, parc)
        ecrivain.writerow([
            ligne["nom"], ligne["prenom"], ligne["email"], ligne["role"], ligne["matricule"] or "",
            ligne["niveau"] or "", ligne["parcours"] or "", ligne["statut"],
        ])
    return Response(
        content=tampon.getvalue().encode("utf-8-sig"),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="comptes.csv"'},
    )


@routeur.get("/comptes/compteurs")
def compteurs_comptes(acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    annee = _annee_courante()
    etudiants = db.scalar(select(func.count()).select_from(Utilisateur).where(Utilisateur.role == "ETUDIANT"))
    inscrits = db.scalar(select(func.count()).select_from(Inscription).where(Inscription.annee_academique == annee))
    par_niveau = db.execute(
        select(Promotion.niveau, func.count(Inscription.id))
        .join(Inscription, Inscription.promotion_id == Promotion.id)
        .where(Inscription.annee_academique == annee)
        .group_by(Promotion.niveau)
    ).all()
    par_parcours = db.execute(
        select(Parcours.code, Parcours.nom, func.count(Inscription.id))
        .join(Promotion, Promotion.parcours_id == Parcours.id)
        .join(Inscription, Inscription.promotion_id == Promotion.id)
        .where(Inscription.annee_academique == annee)
        .group_by(Parcours.code, Parcours.nom)
        .order_by(Parcours.code)
    ).all()
    return {
        "etudiants": etudiants,
        "inscrits": inscrits,
        "sans_promotion": max(0, etudiants - inscrits),
        "par_niveau": {niv: total for niv, total in par_niveau},
        "par_parcours": [{"code": c, "nom": n, "effectif": t} for c, n, t in par_parcours],
    }


# ---------- Correction d'un compte par la scolarité ----------

class ModifierCompteIn(BaseModel):
    nom: str | None = Field(default=None, min_length=1, max_length=100)
    prenom: str | None = Field(default=None, min_length=1, max_length=100)
    email: str | None = Field(default=None, min_length=3, max_length=150)
    matricule: str | None = Field(default=None, min_length=3, max_length=20)


@routeur.patch("/comptes/{compte_id}")
def modifier_compte(compte_id: uuid.UUID, donnees: ModifierCompteIn, acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    """Correction d'un compte (faute de frappe, changement de situation). Un compte administrateur ne peut être modifié que par un administrateur."""
    compte = db.get(Utilisateur, compte_id)
    if compte is None:
        raise HTTPException(404, "Compte introuvable.")
    if compte.role == "ADMIN" and acteur.role != "ADMIN":
        raise HTTPException(403, "Seul un administrateur peut modifier un compte administrateur.")
    champs = donnees.model_dump(exclude_none=True)
    if "email" in champs:
        email = champs["email"].strip().lower()
        if "@" not in email:
            raise HTTPException(422, "Adresse électronique invalide.")
        if db.scalar(select(Utilisateur.id).where(Utilisateur.email == email, Utilisateur.id != compte.id)) is not None:
            raise HTTPException(409, "Cette adresse est déjà utilisée.")
        champs["email"] = email
    if "matricule" in champs:
        numero = champs["matricule"].strip()
        if db.scalar(select(Utilisateur.id).where(Utilisateur.matricule == numero, Utilisateur.id != compte.id)) is not None:
            raise HTTPException(409, "Ce numéro d'inscription est déjà utilisé.")
        champs["matricule"] = numero
    for cle, valeur in champs.items():
        setattr(compte, cle, valeur.strip() if isinstance(valeur, str) else valeur)
    db.commit()
    return {"message": "Compte mis à jour."}


# ---------- Import CSV des comptes ----------

@routeur.post("/comptes/importer")
async def importer_comptes(fichier: UploadFile = File(...), acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    """Import CSV des comptes (séparateur « ; ») : email;nom;prenom;role;matricule.
    Les étudiants ne sont pas importés : ils s'inscrivent eux-mêmes. Chaque personne reçoit un courriel
    pour définir son mot de passe."""
    if not fichier.filename or not fichier.filename.lower().endswith(".csv"):
        raise HTTPException(422, "Fichier CSV attendu.")
    try:
        contenu = (await fichier.read()).decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(422, "Le fichier doit être encodé en UTF-8.")
    lignes = list(csv.DictReader(io.StringIO(contenu), delimiter=";"))
    if len(lignes) > 1000:
        raise HTTPException(422, "Import limité à 1000 comptes par fichier.")
    crees, erreurs, a_prevenir = 0, [], []
    for numero_ligne, ligne in enumerate(lignes, start=2):
        email = (ligne.get("email") or "").strip().lower()
        nom = (ligne.get("nom") or "").strip()
        prenom = (ligne.get("prenom") or "").strip()
        role = (ligne.get("role") or "").strip().upper()
        matricule = (ligne.get("matricule") or "").strip() or None
        try:
            if not all([email, nom, prenom, role]):
                raise ValueError("champs obligatoires manquants")
            if role not in {"ENSEIGNANT", "SCOLARITE", "ADMIN"}:
                raise ValueError("rôle inconnu : ENSEIGNANT, SCOLARITE ou ADMIN")
            _exiger_admin_pour(acteur, role)
            _valider_courriel(email)
            if db.scalar(select(Utilisateur.id).where(Utilisateur.email == email)) is not None:
                raise ValueError("un compte existe déjà avec cette adresse")
            if matricule and db.scalar(select(Utilisateur.id).where(Utilisateur.matricule == matricule)) is not None:
                raise ValueError("ce matricule est déjà attribué")
            db.add(Utilisateur(
                email=email, nom=nom, prenom=prenom, matricule=matricule, role=role,
                mot_de_passe_hash=securite.hacher(secrets.token_urlsafe(24)), est_actif=True,
            ))
            crees += 1
            a_prevenir.append(email)
        except HTTPException as e:
            erreurs.append(f"Ligne {numero_ligne} : {e.detail}")
        except ValueError as e:
            erreurs.append(f"Ligne {numero_ligne} : {e}")
    db.commit()
    for email in a_prevenir:
        try:
            courriels.envoyer(
                email,
                "Votre compte est créé",
                "Bonjour,\n\nUn compte vous a été créé sur la plateforme pédagogique.\n\n"
                "Pour définir votre mot de passe, utilisez « Mot de passe oublié » sur la page de connexion.",
            )
        except Exception:
            pass  # le compte existe : le courriel pourra être renvoyé depuis « Mot de passe oublié »
    return {"crees": crees, "total_erreurs": len(erreurs), "erreurs": erreurs[:50]}


# ---------- Paramètres de la plateforme (UC19) ----------

@routeur.get("/parametres")
def lire_parametres(acteur: Utilisateur = Depends(exiger_roles(*GESTION)), db: Session = Depends(get_db)):
    return {
        "reglages": tous(db),
        "regles_fixes": {  # RG03 et RG04 : non modifiables
            "jeton_acces_minutes": parametres.duree_jeton_acces_minutes,
            "jeton_rafraichissement_jours": parametres.duree_jeton_rafraichissement_jours,
            "echecs_avant_blocage": parametres.echecs_avant_blocage,
            "duree_blocage_minutes": parametres.duree_blocage_minutes,
        },
    }


@routeur.put("/parametres")
def modifier_parametres(donnees: ReglagesIn, acteur: Utilisateur = Depends(exiger_roles("ADMIN")), db: Session = Depends(get_db)):
    for cle, valeur in donnees.model_dump(exclude_none=True).items():
        reglage = db.get(Reglage, cle)
        if reglage is None:
            db.add(Reglage(cle=cle, valeur=str(valeur)))
        else:
            reglage.valeur = str(valeur)
            reglage.modifie_le = maintenant()
    db.commit()
    return {"reglages": tous(db)}
