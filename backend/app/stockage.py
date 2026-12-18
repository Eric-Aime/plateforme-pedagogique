"""Stockage durable des fichiers : chaque fichier est gardé en base, et restauré sur le disque si besoin."""
from pathlib import Path

from sqlalchemy.orm import Session

from app.modeles import StockageFichier


def enregistrer(db: Session, chemin: Path, contenu: bytes) -> None:
    """Écrit le fichier sur le disque et en garde une copie en base."""
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_bytes(contenu)
    cle = str(chemin)
    enregistrement = db.get(StockageFichier, cle)
    if enregistrement is None:
        db.add(StockageFichier(cle=cle, contenu=contenu))
    else:
        enregistrement.contenu = contenu


def copier_en_base(db: Session, chemin: Path) -> None:
    """Garde en base une copie d'un fichier déjà écrit sur le disque."""
    contenu = chemin.read_bytes()
    cle = str(chemin)
    enregistrement = db.get(StockageFichier, cle)
    if enregistrement is None:
        db.add(StockageFichier(cle=cle, contenu=contenu))
    else:
        enregistrement.contenu = contenu


def restaurer(db: Session, chemin: str) -> None:
    """Remet le fichier sur le disque s'il a été effacé par un redémarrage du serveur."""
    fichier = Path(chemin)
    if fichier.exists():
        return
    enregistrement = db.get(StockageFichier, str(fichier))
    if enregistrement is not None:
        fichier.parent.mkdir(parents=True, exist_ok=True)
        fichier.write_bytes(enregistrement.contenu)
