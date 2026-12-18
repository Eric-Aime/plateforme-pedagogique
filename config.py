from pydantic_settings import BaseSettings, SettingsConfigDict


class Parametres(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    duree_jeton_acces_minutes: int = 15           # RG03
    duree_jeton_rafraichissement_jours: int = 7   # RG03
    echecs_avant_blocage: int = 5                 # RG04
    duree_blocage_minutes: int = 15               # RG04
    dossier_fichiers: str = "stockage"
    taille_max_document_mo: int = 20              # RG11
    taille_max_video_mo: int = 500                # RG11
    taille_max_photo_mo: int = 2                  # photo de profil (taille maximale)

    # Inscription et vérification par courriel
    duree_code_minutes: int = 10
    delai_renvoi_secondes: int = 60
    tentatives_code_max: int = 5

    # Visioconférence (Jitsi). Avec jitsi_secret vide, aucun jeton n'est émis (serveur public de test)
    jitsi_domaine: str = "meet.jit.si"
    jitsi_app_id: str = "plateforme-pedagogique"
    jitsi_secret: str = ""
    # Adresse joignable par tous les participants (photos affichées dans la salle). Ex. : http://192.168.1.20:8000
    url_publique: str = "http://localhost:8000"
    # Notifications push : chemin du fichier de compte de service Firebase (vide = notifications désactivées)
    firebase_credentials: str = ""

    # Envoi des courriels : si smtp_hote est vide, les courriels sont écrits dans un dossier (développement)
    smtp_hote: str = ""
    smtp_port: int = 587
    smtp_utilisateur: str = ""
    smtp_mot_de_passe: str = ""
    smtp_expediteur: str = "Plateforme pédagogique <no-reply@etablissement.mg>"
    # Envoi par API HTTP (Brevo) : prioritaire si renseigné. Les hébergeurs gratuits bloquent souvent le SMTP
    brevo_api_key: str = ""
    brevo_expediteur: str = ""


parametres = Parametres()
