import logging
import smtplib
import ssl
from datetime import datetime
from email.message import EmailMessage
from pathlib import Path

import requests
from fastapi import HTTPException

from app.config import parametres

journal = logging.getLogger("courriels")


def envoyer(destinataire: str, sujet: str, corps: str) -> None:
    """Envoie un courriel : par Brevo (API HTTP) si configuré, sinon par SMTP, sinon dans un dossier (développement)."""
    if parametres.brevo_api_key:
        try:
            reponse = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={"api-key": parametres.brevo_api_key, "accept": "application/json"},
                json={
                    "sender": {"name": "Plateforme pédagogique", "email": parametres.brevo_expediteur},
                    "to": [{"email": destinataire}],
                    "subject": sujet,
                    "textContent": corps,
                },
                timeout=15,
            )
            reponse.raise_for_status()
        except requests.RequestException as erreur:
            journal.error("Envoi Brevo impossible vers %s : %s", destinataire, erreur)
            raise HTTPException(503, "Le courriel n'a pas pu être envoyé. Réessayez dans quelques minutes.")
        return

    if not parametres.smtp_hote:
        dossier = Path(parametres.dossier_fichiers) / "courriels-dev"
        dossier.mkdir(parents=True, exist_ok=True)
        nom = f"{datetime.now():%Y%m%d-%H%M%S-%f}-{destinataire}.txt"
        (dossier / nom).write_text(f"À : {destinataire}\nSujet : {sujet}\n\n{corps}\n", encoding="utf-8")
        return

    message = EmailMessage()
    message["From"] = parametres.smtp_expediteur
    message["To"] = destinataire
    message["Subject"] = sujet
    message.set_content(corps)
    with smtplib.SMTP(parametres.smtp_hote, parametres.smtp_port, timeout=15) as serveur:
        serveur.starttls(context=ssl.create_default_context())
        if parametres.smtp_utilisateur:
            serveur.login(parametres.smtp_utilisateur, parametres.smtp_mot_de_passe)
        serveur.send_message(message)
