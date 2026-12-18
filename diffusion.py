import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependances import exiger_roles
from sqlalchemy import func
from app.modeles import Publication, Reception, Utilisateur

routeur = APIRouter(prefix="/diffusion", tags=["diffusion"])
PUBLIEURS = ("ENSEIGNANT", "SCOLARITE", "ADMIN")


def _stats(db: Session, pub: Publication) -> dict:
    receptions = db.scalars(select(Reception).where(Reception.publication_id == pub.id)).all()
    total = len(receptions)

    def compter(statut: str) -> int:
        return sum(1 for r in receptions if r.statut == statut)

    envoye, livre, lu = compter("ENVOYE"), compter("LIVRE"), compter("LU")
    if pub.cible_type == "TOUS":  # destinataires calculés à la lecture, pas stockés
        total = db.scalar(select(func.count()).select_from(Utilisateur).where(
            Utilisateur.role == "ETUDIANT", Utilisateur.est_actif.is_(True)
        ))
        envoye = max(0, total - livre - lu)
    delais = [
        (r.date_livraison - pub.date_publication).total_seconds()
        for r in receptions
        if r.date_livraison and pub.date_publication
    ]

    def pourcentage(valeur: int) -> int:
        return round(100 * valeur / total) if total else 0

    return {
        "publication_id": str(pub.id),
        "titre": pub.titre,
        "statut": pub.statut,
        "total": total,
        "envoye": envoye,           # RG16 : publié, pas encore livré
        "livre": livre,             # RG16 : enregistré sur l'appareil
        "lu": lu,                   # RG16 : ouvert par l'étudiant
        "taux_livraison": pourcentage(livre + lu),  # RG18
        "taux_lecture": pourcentage(lu),            # RG18
        "delai_moyen_secondes": round(sum(delais) / len(delais)) if delais else None,
    }


@routeur.get("/publications")
def publications_suivies(utilisateur=Depends(exiger_roles(*PUBLIEURS)), db: Session = Depends(get_db)):
    requete = select(Publication).where(Publication.statut != "BROUILLON").order_by(Publication.date_creation.desc())
    if utilisateur.role == "ENSEIGNANT":
        requete = requete.where(Publication.auteur_id == utilisateur.id)  # RG28 : vos publications uniquement
    return [_stats(db, p) for p in db.scalars(requete).all()]


@routeur.get("/publications/{publication_id}")
def publication_suivie(publication_id: uuid.UUID, utilisateur=Depends(exiger_roles(*PUBLIEURS)), db: Session = Depends(get_db)):
    pub = db.get(Publication, publication_id)
    if pub is None or pub.statut == "BROUILLON":
        raise HTTPException(404, "Publication introuvable.")
    if utilisateur.role == "ENSEIGNANT" and pub.auteur_id != utilisateur.id:
        raise HTTPException(403, "Vous ne pouvez consulter que le suivi de vos publications (RG28).")
    return _stats(db, pub)
