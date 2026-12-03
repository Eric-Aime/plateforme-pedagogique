import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependances import utilisateur_courant
from app.modeles import Appareil, JetonRafraichissement, maintenant
from app.routers.auth import _revoquer_appareil

routeur = APIRouter(prefix="/appareils", tags=["appareils"])


@routeur.get("")
def mes_appareils(utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    instant = maintenant()
    appareils = db.scalars(
        select(Appareil).where(Appareil.utilisateur_id == utilisateur.id).order_by(Appareil.date_enregistrement.desc())
    ).all()
    resultat = []
    for appareil in appareils:
        session_active = db.scalar(select(JetonRafraichissement.id).where(
            JetonRafraichissement.appareil_id == appareil.id,
            JetonRafraichissement.est_revoque.is_(False),
            JetonRafraichissement.date_expiration > instant,
        )) is not None
        resultat.append({
            "id": str(appareil.id),
            "plateforme": appareil.plateforme,
            "libelle": appareil.libelle,
            "enregistre_le": appareil.date_enregistrement.isoformat(),
            "session_active": session_active,
        })
    return resultat


@routeur.post("/{appareil_id}/revoquer")
def revoquer(appareil_id: uuid.UUID, utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    appareil = db.get(Appareil, appareil_id)
    if appareil is None or appareil.utilisateur_id != utilisateur.id:
        raise HTTPException(404, "Appareil introuvable.")
    _revoquer_appareil(db, appareil.id)
    db.commit()
    return {"message": "Session fermée sur cet appareil."}
