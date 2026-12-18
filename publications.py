import hashlib
import mimetypes
import os
import re
import uuid
from datetime import datetime
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app import stockage
from app.modeles import Remise, Utilisateur, maintenant
from app.config import parametres
from app import notifications
from app.database import get_db
from app.reglages import extensions_autorisees, lire_entier
from app.dependances import exiger_roles, utilisateur_courant
from app.modeles import (
    Affectation, FichierPublication, Inscription, Promotion, Publication, Reception, Utilisateur, maintenant, seq_sync,
)

routeur = APIRouter(prefix="/publications", tags=["publications"])
GESTION = ("SCOLARITE", "ADMIN")
PUBLIEURS = ("ENSEIGNANT", "SCOLARITE", "ADMIN")
EXTENSIONS = {"pdf", "docx", "pptx", "mp4", "jpg", "png"}  # RG11
# Cible « toutes les promotions » : réservée aux annonces de la scolarité (RG12)
TOUTES_PROMOTIONS = uuid.UUID(int=0)


class PublicationIn(BaseModel):
    type: Literal["COURS", "DEVOIR", "VIDEO", "DOCUMENT", "ANNONCE"]
    titre: str
    description: str | None = None
    matiere_id: uuid.UUID | None = None
    date_limite: datetime | None = None
    cible_type: Literal["PROMOTION", "TOUS"]
    cible_id: uuid.UUID
    publier: bool = True


class PublicationMajIn(BaseModel):
    titre: str | None = None
    description: str | None = None
    date_limite: datetime | None = None


class EtatIn(BaseModel):
    etat: Literal["LIVRE", "LU"]


def _annee_courante() -> str:
    instant = maintenant()
    debut = instant.year if instant.month >= 9 else instant.year - 1
    return f"{debut}-{debut + 1}"


def _prochain_sync(db: Session) -> int:
    return db.scalar(select(seq_sync.next_value()))


def _etudiants_de_cible(db: Session, cible_type: str, cible_id: uuid.UUID) -> list:
    """Destinataires : tous les étudiants actifs (annonce) ou la promotion pour l'année courante."""
    if cible_type == "TOUS":
        return db.scalars(select(Utilisateur.id).where(
            Utilisateur.role == "ETUDIANT", Utilisateur.est_actif.is_(True)
        )).all()
    return db.scalars(
        select(Inscription.utilisateur_id).where(
            Inscription.promotion_id == cible_id, Inscription.annee_academique == _annee_courante()
        )
    ).all()


def _cibles(db: Session, utilisateur) -> set:
    """Cibles visibles par l'étudiant : les annonces de l'établissement et sa promotion."""
    if utilisateur.role != "ETUDIANT":
        return set()
    cibles = {("TOUS", TOUTES_PROMOTIONS)}
    inscription = db.scalar(select(Inscription).where(
        Inscription.utilisateur_id == utilisateur.id, Inscription.annee_academique == _annee_courante()
    ))
    if inscription is not None:
        cibles.add(("PROMOTION", inscription.promotion_id))
    return cibles


def _visible(pub: Publication, utilisateur, cibles: set) -> bool:
    if utilisateur.role in GESTION:
        return True
    if utilisateur.role == "ENSEIGNANT":
        return pub.auteur_id == utilisateur.id
    return pub.statut == "PUBLIE" and (pub.cible_type, pub.cible_id) in cibles  # RG28


def _affecte(db: Session, utilisateur, matiere_id: uuid.UUID) -> bool:
    return db.scalar(select(Affectation.id).where(
        Affectation.utilisateur_id == utilisateur.id,
        Affectation.matiere_id == matiere_id,
        Affectation.annee_academique == _annee_courante(),
    )) is not None


def _cible_existe(db: Session, cible_type: str, cible_id: uuid.UUID) -> bool:
    if cible_type == "TOUS":
        return cible_id == TOUTES_PROMOTIONS
    return cible_type == "PROMOTION" and db.get(Promotion, cible_id) is not None


def _promotion_courante(db: Session, utilisateur):
    inscription = db.scalar(select(Inscription).where(
        Inscription.utilisateur_id == utilisateur.id, Inscription.annee_academique == _annee_courante()
    ))
    return inscription.promotion_id if inscription is not None else None


def _condition_cible_etudiant(db: Session, utilisateur):
    """Filtre SQL : les annonces de l'établissement et les publications de la promotion de l'étudiant (RG15)."""
    conditions = [Publication.cible_type == "TOUS"]
    promotion = _promotion_courante(db, utilisateur)
    if promotion is not None:
        conditions.append(and_(Publication.cible_type == "PROMOTION", Publication.cible_id == promotion))
    return or_(*conditions)


def _reception(db: Session, pub: Publication, utilisateur) -> Reception:
    """Accusé d'un étudiant, créé à sa première action pour une annonce destinée à toutes les promotions."""
    reception = db.scalar(select(Reception).where(
        Reception.publication_id == pub.id, Reception.utilisateur_id == utilisateur.id
    ))
    if reception is None:
        reception = Reception(publication_id=pub.id, utilisateur_id=utilisateur.id, statut="ENVOYE")
        db.add(reception)
        db.flush()
    return reception


def _publier(db: Session, pub: Publication) -> None:
    pub.statut = "PUBLIE"
    pub.date_publication = maintenant()
    pub.numero_sync = _prochain_sync(db)
    db.flush()
    if pub.cible_type == "PROMOTION":  # RG15 : les annonces pour toutes les promotions sont lues à la demande
        for etudiant_id in _etudiants_de_cible(db, pub.cible_type, pub.cible_id):
            db.add(Reception(publication_id=pub.id, utilisateur_id=etudiant_id, statut="ENVOYE"))
    notifications.mettre_en_file_publication(db, pub, _annee_courante())


def _pub_modifiable(db: Session, publication_id: uuid.UUID, utilisateur) -> Publication:
    pub = db.get(Publication, publication_id)
    if pub is None:
        raise HTTPException(404, "Publication introuvable.")
    proprietaire = pub.auteur_id == utilisateur.id
    annonce_de_gestion = utilisateur.role in GESTION and pub.type == "ANNONCE"
    if not (proprietaire or annonce_de_gestion):
        raise HTTPException(403, "Vous ne pouvez modifier que vos publications (RG28).")
    return pub


def _vue(db: Session, pub: Publication, utilisateur) -> dict:
    fichiers = db.scalars(select(FichierPublication).where(FichierPublication.publication_id == pub.id)).all()
    reception = db.scalar(select(Reception).where(
        Reception.publication_id == pub.id, Reception.utilisateur_id == utilisateur.id
    ))
    return {
        "id": str(pub.id),
        "type": pub.type,
        "titre": pub.titre,
        "description": pub.description,
        "statut": pub.statut,
        "version": pub.version,
        "auteur_id": str(pub.auteur_id),
        "matiere_id": str(pub.matiere_id) if pub.matiere_id else None,
        "date_limite": pub.date_limite.isoformat() if pub.date_limite else None,
        "cible": {"type": pub.cible_type, "id": str(pub.cible_id)},
        "date_publication": pub.date_publication.isoformat() if pub.date_publication else None,
        "statut_reception": reception.statut if reception else (
            "ENVOYE" if pub.cible_type == "TOUS" and utilisateur.role == "ETUDIANT" and pub.statut == "PUBLIE" else None
        ),
        "fichiers": [
            {"id": str(f.id), "nom": f.nom, "taille_octets": f.taille_octets, "empreinte_sha256": f.empreinte_sha256}
            for f in fichiers
        ],
    }


@routeur.get("")
def lister(utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    """Filtrage dans la base, et non après chargement : seules les publications visibles sont lues."""
    requete = select(Publication).order_by(Publication.date_creation.desc())
    if utilisateur.role == "ETUDIANT":
        requete = requete.where(Publication.statut == "PUBLIE", _condition_cible_etudiant(db, utilisateur))
    elif utilisateur.role == "ENSEIGNANT":
        requete = requete.where(Publication.auteur_id == utilisateur.id)
    return [_vue(db, p, utilisateur) for p in db.scalars(requete).all()]


@routeur.get("/{publication_id}")
def detail(publication_id: uuid.UUID, utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    pub = db.get(Publication, publication_id)
    if pub is None or not _visible(pub, utilisateur, _cibles(db, utilisateur)):
        raise HTTPException(404, "Publication introuvable.")
    return _vue(db, pub, utilisateur)


@routeur.post("", status_code=201)
def creer(
    donnees: PublicationIn,
    utilisateur=Depends(exiger_roles(*PUBLIEURS)),
    db: Session = Depends(get_db),
):
    if donnees.type == "ANNONCE":
        if utilisateur.role not in GESTION:
            raise HTTPException(403, "Seules la scolarité et l'administration publient des annonces (RG12).")
    elif utilisateur.role != "ENSEIGNANT":
        raise HTTPException(403, "Les contenus pédagogiques sont publiés par les enseignants.")
    if not donnees.titre.strip():
        raise HTTPException(422, "Le titre est obligatoire (RG09).")
    if donnees.cible_type == "TOUS" and donnees.type != "ANNONCE":
        raise HTTPException(422, "Seule une annonce peut être destinée à toutes les promotions.")
    if donnees.type == "DEVOIR" and donnees.date_limite is None:
        raise HTTPException(422, "Un devoir doit avoir une date limite (RG10).")
    if donnees.type != "ANNONCE":
        if donnees.matiere_id is None:
            raise HTTPException(422, "Une matière est obligatoire (RG08).")
        if utilisateur.role == "ENSEIGNANT" and not _affecte(db, utilisateur, donnees.matiere_id):
            raise HTTPException(403, "Cette matière ne vous est pas affectée (RG08).")
    if not _cible_existe(db, donnees.cible_type, donnees.cible_id):
        raise HTTPException(404, "Cible introuvable.")

    pub = Publication(
        auteur_id=utilisateur.id, matiere_id=donnees.matiere_id, type=donnees.type,
        titre=donnees.titre.strip(), description=donnees.description, statut="BROUILLON",
        cible_type=donnees.cible_type, cible_id=donnees.cible_id, date_limite=donnees.date_limite,
    )
    db.add(pub)
    db.flush()
    if donnees.publier:
        _publier(db, pub)
    db.commit()
    return _vue(db, pub, utilisateur)


@routeur.post("/{publication_id}/publier")
def publier_brouillon(publication_id: uuid.UUID, utilisateur=Depends(exiger_roles(*PUBLIEURS)), db: Session = Depends(get_db)):
    pub = _pub_modifiable(db, publication_id, utilisateur)
    if pub.statut != "BROUILLON":
        raise HTTPException(409, "Seul un brouillon peut être publié.")
    _publier(db, pub)
    db.commit()
    return _vue(db, pub, utilisateur)


@routeur.patch("/{publication_id}")
def modifier(
    publication_id: uuid.UUID,
    donnees: PublicationMajIn,
    utilisateur=Depends(exiger_roles(*PUBLIEURS)),
    db: Session = Depends(get_db),
):
    pub = _pub_modifiable(db, publication_id, utilisateur)
    if pub.statut == "RETIRE":
        raise HTTPException(409, "Une publication retirée ne se modifie plus.")
    modifs = donnees.model_dump(exclude_unset=True)
    if not modifs:
        return _vue(db, pub, utilisateur)
    if "titre" in modifs:
        if not (modifs["titre"] or "").strip():
            raise HTTPException(422, "Le titre est obligatoire (RG09).")
        pub.titre = modifs["titre"].strip()
    if "description" in modifs:
        pub.description = modifs["description"]
    if "date_limite" in modifs:
        pub.date_limite = modifs["date_limite"]
    if pub.type == "DEVOIR" and pub.date_limite is None:
        raise HTTPException(422, "Un devoir doit avoir une date limite (RG10).")
    pub.version += 1  # RG14 : chaque modification crée une nouvelle version
    if pub.statut == "PUBLIE":
        pub.numero_sync = _prochain_sync(db)
    db.commit()
    return _vue(db, pub, utilisateur)


@routeur.post("/{publication_id}/retirer")
def retirer(publication_id: uuid.UUID, utilisateur=Depends(exiger_roles(*PUBLIEURS)), db: Session = Depends(get_db)):
    pub = _pub_modifiable(db, publication_id, utilisateur)
    pub.statut = "RETIRE"  # RG14 : la donnée reste conservée
    pub.numero_sync = _prochain_sync(db)
    db.commit()
    return _vue(db, pub, utilisateur)


@routeur.post("/{publication_id}/fichiers", status_code=201)
def ajouter_fichier(
    publication_id: uuid.UUID,
    fichier: UploadFile = File(...),
    utilisateur=Depends(exiger_roles(*PUBLIEURS)),
    db: Session = Depends(get_db),
):
    pub = _pub_modifiable(db, publication_id, utilisateur)
    if pub.statut == "RETIRE":
        raise HTTPException(409, "Une publication retirée ne reçoit plus de fichiers.")
    nom = fichier.filename or "fichier"
    extension = Path(nom).suffix.lstrip(".").lower()
    if extension not in extensions_autorisees(db):
        raise HTTPException(415, "Type de fichier non autorisé (RG11).")
    if pub.type == "ANNONCE" and extension not in {"jpg", "png"}:
        raise HTTPException(415, "Une annonce accepte seulement une photo (JPG ou PNG).")
    limite_mo = lire_entier(db, "taille_max_video_mo") if extension == "mp4" else lire_entier(db, "taille_max_document_mo")
    limite = limite_mo * 1024 * 1024

    dossier = Path(parametres.dossier_fichiers) / str(pub.id)
    dossier.mkdir(parents=True, exist_ok=True)
    chemin = dossier / f"{uuid.uuid4().hex}.{extension}"
    empreinte = hashlib.sha256()
    taille = 0
    trop_grand = False
    with open(chemin, "wb") as sortie:
        while bloc := fichier.file.read(1024 * 1024):
            taille += len(bloc)
            if taille > limite:
                trop_grand = True
                break
            empreinte.update(bloc)
            sortie.write(bloc)
    if trop_grand:
        chemin.unlink(missing_ok=True)
        raise HTTPException(413, f"Fichier trop volumineux : {limite_mo} Mo maximum (RG11).")

    stockage.copier_en_base(db, chemin)
    piece = FichierPublication(
        publication_id=pub.id, nom=nom, taille_octets=taille,
        empreinte_sha256=empreinte.hexdigest(), chemin=str(chemin),
    )
    db.add(piece)
    db.commit()
    return {"id": str(piece.id), "nom": piece.nom, "taille_octets": piece.taille_octets, "empreinte_sha256": piece.empreinte_sha256}


PAS_DE_PLAGE = 1024 * 1024  # blocs de 1 Mo envoyés au téléphone


def _reponse_fichier(requete: Request, chemin: str, nom: str, empreinte: str) -> StreamingResponse:
    """Envoie un fichier avec prise en charge des plages d'octets (Range, RG21) et l'empreinte SHA-256."""
    taille = os.path.getsize(chemin)
    entetes = {
        "Accept-Ranges": "bytes",
        "X-Empreinte-SHA256": empreinte,
        "Content-Disposition": f'attachment; filename="{nom}"',
    }
    type_mime = mimetypes.guess_type(nom)[0] or "application/octet-stream"
    plage = requete.headers.get("range")
    if plage is None:
        debut, fin, statut = 0, taille - 1, 200
    else:
        correspondance = re.fullmatch(r"bytes=(\d*)-(\d*)", plage.strip())
        if not correspondance or (not correspondance.group(1) and not correspondance.group(2)):
            raise HTTPException(416, "Plage d'octets invalide.", headers={"Content-Range": f"bytes */{taille}"})
        if correspondance.group(1):
            debut = int(correspondance.group(1))
            fin = int(correspondance.group(2)) if correspondance.group(2) else taille - 1
        else:  # suffixe : les N derniers octets
            debut = max(0, taille - int(correspondance.group(2)))
            fin = taille - 1
        fin = min(fin, taille - 1)
        if debut > fin:
            raise HTTPException(416, "Plage d'octets hors du fichier.", headers={"Content-Range": f"bytes */{taille}"})
        statut = 206
        entetes["Content-Range"] = f"bytes {debut}-{fin}/{taille}"
    longueur = fin - debut + 1
    entetes["Content-Length"] = str(longueur)

    def flux():
        with open(chemin, "rb") as f:
            f.seek(debut)
            restant = longueur
            while restant > 0:
                bloc = f.read(min(PAS_DE_PLAGE, restant))
                if not bloc:
                    break
                restant -= len(bloc)
                yield bloc

    return StreamingResponse(flux(), status_code=statut, media_type=type_mime, headers=entetes)


@routeur.get("/{publication_id}/fichiers/{fichier_id}")
def telecharger(publication_id: uuid.UUID, fichier_id: uuid.UUID, requete: Request, utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    pub = db.get(Publication, publication_id)
    if pub is None or not _visible(pub, utilisateur, _cibles(db, utilisateur)):
        raise HTTPException(404, "Fichier introuvable.")
    piece = db.get(FichierPublication, fichier_id)
    if piece is None or piece.publication_id != pub.id:
        raise HTTPException(404, "Fichier introuvable.")
    # L'empreinte est renvoyée pour que le client la vérifie (RG21)
    stockage.restaurer(db, piece.chemin)
    return _reponse_fichier(requete, piece.chemin, piece.nom, piece.empreinte_sha256)


@routeur.post("/{publication_id}/etat")
def changer_etat(publication_id: uuid.UUID, donnees: EtatIn, utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    pub = db.get(Publication, publication_id)
    if pub is None or not _visible(pub, utilisateur, _cibles(db, utilisateur)):
        raise HTTPException(404, "Publication introuvable.")
    reception = db.scalar(select(Reception).where(
        Reception.publication_id == pub.id, Reception.utilisateur_id == utilisateur.id
    ))
    if reception is None:
        raise HTTPException(404, "Aucune réception pour cet utilisateur.")
    instant = maintenant()
    if reception.date_livraison is None:
        reception.date_livraison = instant
    if donnees.etat == "LIVRE" and reception.statut == "ENVOYE":
        reception.statut = "LIVRE"
    if donnees.etat == "LU":  # RG17 : l'accusé part dès que possible
        reception.statut = "LU"
        reception.date_lecture = reception.date_lecture or instant
    db.commit()
    return {"statut": reception.statut}


# ---------- Remise des devoirs ----------

def _vue_remise(remise: Remise) -> dict:
    return {
        "id": str(remise.id), "nom": remise.nom, "taille_octets": remise.taille_octets,
        "empreinte_sha256": remise.empreinte_sha256, "date_depot": remise.date_depot.isoformat(),
    }


def _remise_de(db: Session, publication_id: uuid.UUID, utilisateur_id: uuid.UUID):
    return db.scalar(select(Remise).where(
        Remise.publication_id == publication_id, Remise.utilisateur_id == utilisateur_id
    ))


def _peut_voir_les_remises(pub: Publication, utilisateur) -> bool:
    return pub.auteur_id == utilisateur.id or utilisateur.role in ("SCOLARITE", "ADMIN")


@routeur.post("/{publication_id}/remise", status_code=201)
async def rendre_devoir(publication_id: uuid.UUID, fichier: UploadFile = File(...),
                        utilisateur=Depends(exiger_roles("ETUDIANT")), db: Session = Depends(get_db)):
    """L'étudiant rend son devoir avant la date limite. Un nouveau dépôt remplace le précédent."""
    pub = db.get(Publication, publication_id)
    if pub is None or not _visible(pub, utilisateur, _cibles(db, utilisateur)):
        raise HTTPException(404, "Publication introuvable.")
    if pub.type != "DEVOIR":
        raise HTTPException(409, "Seul un devoir peut être rendu.")
    if pub.date_limite is not None and maintenant() > pub.date_limite:
        raise HTTPException(409, "La date limite de remise est dépassée.")
    nom = Path(fichier.filename or "devoir").name
    extension = Path(nom).suffix.lstrip(".").lower()
    if extension not in extensions_autorisees(db):
        raise HTTPException(415, "Type de fichier non autorisé.")
    contenu = await fichier.read()
    limite_mo = lire_entier(db, "taille_max_document_mo")
    if len(contenu) > limite_mo * 1024 * 1024:
        raise HTTPException(413, f"Fichier trop volumineux : {limite_mo} Mo maximum.")
    dossier = Path(parametres.dossier_fichiers) / "remises" / str(pub.id)
    dossier.mkdir(parents=True, exist_ok=True)
    for ancien in dossier.glob(f"{utilisateur.id}.*"):
        ancien.unlink(missing_ok=True)
    chemin = dossier / f"{utilisateur.id}.{extension}"
    stockage.enregistrer(db, chemin, contenu)
    remise = _remise_de(db, pub.id, utilisateur.id)
    if remise is None:
        remise = Remise(publication_id=pub.id, utilisateur_id=utilisateur.id)
        db.add(remise)
    remise.nom = nom
    remise.taille_octets = len(contenu)
    remise.empreinte_sha256 = hashlib.sha256(contenu).hexdigest()
    remise.chemin = str(chemin)
    remise.date_depot = maintenant()
    db.commit()
    return _vue_remise(remise)


@routeur.get("/{publication_id}/remise/mienne")
def ma_remise(publication_id: uuid.UUID, utilisateur=Depends(exiger_roles("ETUDIANT")), db: Session = Depends(get_db)):
    remise = _remise_de(db, publication_id, utilisateur.id)
    return _vue_remise(remise) if remise else None


@routeur.get("/{publication_id}/remises")
def remises_du_devoir(publication_id: uuid.UUID, utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    pub = db.get(Publication, publication_id)
    if pub is None or not _peut_voir_les_remises(pub, utilisateur):
        raise HTTPException(403, "Vous ne pouvez pas consulter ces remises.")
    lignes = db.execute(
        select(Remise, Utilisateur).join(Utilisateur, Utilisateur.id == Remise.utilisateur_id)
        .where(Remise.publication_id == pub.id).order_by(Remise.date_depot)
    ).all()
    return [{**_vue_remise(remise), "etudiant": f"{u.prenom} {u.nom}", "numero": u.matricule} for remise, u in lignes]


@routeur.get("/{publication_id}/remises/{remise_id}/fichier")
def telecharger_remise(publication_id: uuid.UUID, remise_id: uuid.UUID, requete: Request,
                       utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    remise = db.get(Remise, remise_id)
    pub = db.get(Publication, publication_id)
    if remise is None or pub is None or remise.publication_id != pub.id:
        raise HTTPException(404, "Remise introuvable.")
    if remise.utilisateur_id != utilisateur.id and not _peut_voir_les_remises(pub, utilisateur):
        raise HTTPException(403, "Accès refusé.")
    stockage.restaurer(db, remise.chemin)
    return _reponse_fichier(requete, remise.chemin, remise.nom, remise.empreinte_sha256)

