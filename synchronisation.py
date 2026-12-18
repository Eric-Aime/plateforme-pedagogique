import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependances import utilisateur_courant
from app.modeles import Publication, Reception, maintenant
from app.routers.cours_virtuels import lister as lister_cours
from app.routers.publications import _cibles, _condition_cible_etudiant, _reception, _vue

routeur = APIRouter(prefix="/sync", tags=["synchronisation"])


class EtatHorsLigne(BaseModel):
    publication_id: uuid.UUID
    etat: Literal["LIVRE", "LU"]
    horodatage: datetime  # moment réel de l'accusé, hors ligne (RG22)


class EtatsIn(BaseModel):
    etats: list[EtatHorsLigne] = Field(max_length=500)


def _aware(instant: datetime) -> datetime:
    return instant if instant.tzinfo else instant.replace(tzinfo=timezone.utc)


@routeur.get("/publications")
def publications_depuis(depuis: int = 0, utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    """Renvoie les publications modifiées après le curseur « depuis » (UC11), filtrées dans la base.
    Une publication retirée est renvoyée avec son statut : le client la supprime localement (RG14)."""
    curseur = db.scalar(select(func.coalesce(func.max(Publication.numero_sync), 0)))
    requete = select(Publication).where(Publication.numero_sync > depuis).order_by(Publication.numero_sync)
    if utilisateur.role == "ETUDIANT":
        requete = requete.where(Publication.statut.in_(["PUBLIE", "RETIRE"]), _condition_cible_etudiant(db, utilisateur))
    elif utilisateur.role == "ENSEIGNANT":
        requete = requete.where(Publication.auteur_id == utilisateur.id)
    visibles = [{**_vue(db, pub, utilisateur), "numero_sync": pub.numero_sync} for pub in db.scalars(requete).all()]
    return {"curseur": curseur, "publications": visibles}


@routeur.get("/cours-virtuels")
def cours_depuis(utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    return lister_cours(utilisateur=utilisateur, db=db)


@routeur.post("/etats")
def appliquer_etats(donnees: EtatsIn, utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    """Envoie au serveur les accusés (livraison, lecture) mis en file pendant le hors-ligne (RG17, RG22)."""
    cibles = _cibles(db, utilisateur)
    instant = maintenant()
    traites = ignores = 0
    for etat in donnees.etats:
        pub = db.get(Publication, etat.publication_id)
        if pub is None or (pub.cible_type, pub.cible_id) not in cibles:
            ignores += 1
            continue
        reception = _reception(db, pub, utilisateur)
        horodatage = min(_aware(etat.horodatage), instant)  # jamais de date future
        if reception.date_livraison is None:
            reception.date_livraison = horodatage
        if etat.etat == "LIVRE" and reception.statut == "ENVOYE":
            reception.statut = "LIVRE"
        if etat.etat == "LU":
            reception.statut = "LU"
            reception.date_lecture = reception.date_lecture or horodatage
        traites += 1
    db.commit()
    return {"traites": traites, "ignores": ignores}
