import uuid

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import parametres
from app.database import get_db
from app.modeles import Utilisateur

bearer = HTTPBearer(auto_error=False)


def utilisateur_courant(
    identifiants: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> Utilisateur:
    if identifiants is None:
        raise HTTPException(401, "Connexion requise.")
    try:
        charge = jwt.decode(identifiants.credentials, parametres.jwt_secret, algorithms=[parametres.jwt_algorithm])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Session expirée. Reconnectez-vous.")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Session invalide.")
    utilisateur = db.get(Utilisateur, uuid.UUID(charge["sub"]))
    if utilisateur is None or not utilisateur.est_actif:
        raise HTTPException(401, "Session invalide.")
    return utilisateur


def exiger_roles(*roles: str):
    def verifier(utilisateur: Utilisateur = Depends(utilisateur_courant)) -> Utilisateur:
        if utilisateur.role not in roles:
            raise HTTPException(403, "Accès refusé pour votre rôle (RG28).")
        return utilisateur
    return verifier
