"""Notifications push (RG23) : file d'envoi alimentée par les publications et les cours planifiés.
L'envoi réel est fait par le worker séparé (app/worker.py), avec réessais."""
import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modeles import Appareil, Inscription, NotificationEnvoi, Utilisateur, maintenant


def _destinataires(cible_type: str, cible_id, annee: str):
    if cible_type == "TOUS":
        return select(Utilisateur.id).where(Utilisateur.role == "ETUDIANT", Utilisateur.est_actif.is_(True))
    return select(Inscription.utilisateur_id).where(
        Inscription.promotion_id == cible_id, Inscription.annee_academique == annee
    )


def _mettre_en_file(db: Session, cible_type: str, cible_id, annee: str, titre: str, corps: str, donnees: dict) -> None:
    jetons = db.scalars(
        select(Appareil.token_push).where(
            Appareil.utilisateur_id.in_(_destinataires(cible_type, cible_id, annee)),
            Appareil.token_push.is_not(None),
        ).distinct()
    ).all()
    for jeton in jetons:
        db.add(NotificationEnvoi(
            token=jeton, titre=titre[:200], corps=corps[:300], donnees=json.dumps(donnees),
            statut="EN_ATTENTE", tentatives=0, prochaine_tentative=maintenant(),
        ))


def mettre_en_file_publication(db: Session, pub, annee: str) -> None:
    corps = "Une annonce est disponible." if pub.type == "ANNONCE" else "Une nouvelle publication est disponible."
    _mettre_en_file(db, pub.cible_type, pub.cible_id, annee, pub.titre, corps, {"type": "publication", "id": str(pub.id)})


def mettre_en_file_cours(db: Session, cible_type: str, cible_id, annee: str, titre: str) -> None:
    _mettre_en_file(db, cible_type, cible_id, annee, "Cours virtuel planifié", titre, {"type": "cours"})
