from sqlalchemy.orm import Session

from app.config import parametres
from app.modeles import Reglage

# Valeurs par défaut, remplacées par celles enregistrées par l'administrateur
DEFAUTS = {
    "taille_max_document_mo": parametres.taille_max_document_mo,  # RG11
    "taille_max_video_mo": parametres.taille_max_video_mo,        # RG11
    "duree_jeton_acces_minutes": parametres.duree_jeton_acces_minutes,                    # RG03
    "duree_jeton_rafraichissement_jours": parametres.duree_jeton_rafraichissement_jours,  # RG03
    "conservation_publications_ans": 5,
    "conservation_notifications_jours": 90,
    "conservation_journaux_jours": 180,
}

# Réglages textuels
TEXTES = {
    "types_fichiers": "pdf,docx,pptx,mp4,jpg,png",  # RG11
}


def lire_entier(db: Session, cle: str) -> int:
    reglage = db.get(Reglage, cle)
    return int(reglage.valeur) if reglage is not None else DEFAUTS[cle]


def lire_texte(db: Session, cle: str) -> str:
    reglage = db.get(Reglage, cle)
    return reglage.valeur if reglage is not None else TEXTES[cle]


def extensions_autorisees(db: Session) -> set:
    return {e.strip() for e in lire_texte(db, "types_fichiers").split(",") if e.strip()}


def tous(db: Session) -> dict:
    valeurs = {cle: lire_entier(db, cle) for cle in DEFAUTS}
    valeurs.update({cle: lire_texte(db, cle) for cle in TEXTES})
    return valeurs
