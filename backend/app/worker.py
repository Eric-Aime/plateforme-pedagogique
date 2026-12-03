"""Worker d'envoi des notifications push (RG23) : processus séparé de l'API, avec réessais.
Lancement : python -m app.worker   (nécessite FIREBASE_CREDENTIALS dans .env)"""
import json
import logging
import time
from datetime import timedelta

import requests
from google.auth.transport.requests import Request as RequeteGoogle
from google.oauth2 import service_account
from sqlalchemy import select

from app.config import parametres
from app.database import SessionLocal
from app.modeles import Appareil, NotificationEnvoi, maintenant

PORTEE = ["https://www.googleapis.com/auth/firebase.messaging"]
TENTATIVES_MAX = 6
TAILLE_LOT = 100

journal = logging.getLogger("worker")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


class Envoi:
    def __init__(self) -> None:
        self.identifiants = service_account.Credentials.from_service_account_file(
            parametres.firebase_credentials, scopes=PORTEE
        )
        self.session = requests.Session()
        self.url = f"https://fcm.googleapis.com/v1/projects/{self.identifiants.project_id}/messages:send"

    def jeton(self) -> str:
        if not self.identifiants.valid:
            self.identifiants.refresh(RequeteGoogle())
        return self.identifiants.token


def envoyer_un(envoi: Envoi, notif: NotificationEnvoi) -> str:
    """Renvoie OK, INVALIDE (jeton à retirer), ECHEC (inutile de réessayer) ou REESSAYER."""
    donnees = json.loads(notif.donnees or "{}")
    corps = {"message": {
        "token": notif.token,
        "notification": {"title": notif.titre, "body": notif.corps},
        "data": {cle: str(valeur) for cle, valeur in donnees.items()},
    }}
    try:
        reponse = envoi.session.post(
            envoi.url, json=corps, headers={"Authorization": f"Bearer {envoi.jeton()}"}, timeout=15
        )
    except requests.RequestException as erreur:
        notif.erreur = str(erreur)[:300]
        return "REESSAYER"
    if reponse.status_code == 200:
        return "OK"
    notif.erreur = reponse.text[:300]
    if reponse.status_code == 404 or "UNREGISTERED" in reponse.text:
        return "INVALIDE"
    if reponse.status_code == 400:
        return "ECHEC"
    return "REESSAYER"  # 429 ou erreur du serveur Google : nouvel essai plus tard


def traiter_lot(envoi: Envoi) -> int:
    with SessionLocal() as db:
        lot = db.scalars(
            select(NotificationEnvoi)
            .where(NotificationEnvoi.statut == "EN_ATTENTE", NotificationEnvoi.prochaine_tentative <= maintenant())
            .order_by(NotificationEnvoi.prochaine_tentative)
            .limit(TAILLE_LOT)
        ).all()
        for notif in lot:
            resultat = envoyer_un(envoi, notif)
            journal.info("Notification « %s » : %s", notif.titre, resultat)
            notif.tentatives += 1
            if resultat == "OK":
                notif.statut = "ENVOYEE"
            elif resultat == "INVALIDE":
                notif.statut = "ECHEC"
                db.query(Appareil).filter(Appareil.token_push == notif.token).update(
                    {"token_push": None}, synchronize_session=False
                )
            elif resultat == "ECHEC" or notif.tentatives >= TENTATIVES_MAX:
                notif.statut = "ECHEC"
            else:
                notif.prochaine_tentative = maintenant() + timedelta(minutes=2 ** notif.tentatives)
        db.commit()
        return len(lot)


def main() -> None:
    if not parametres.firebase_credentials:
        journal.warning("Notifications désactivées : renseignez FIREBASE_CREDENTIALS dans le fichier .env")
        return
    envoi = Envoi()
    journal.info("Worker démarré pour le projet Firebase %s", envoi.identifiants.project_id)
    while True:
        try:
            traites = traiter_lot(envoi)
        except Exception:
            journal.exception("Erreur pendant le traitement d'un lot : nouvel essai")
            traites = 0
        time.sleep(3 if traites else 20)


if __name__ == "__main__":
    main()
