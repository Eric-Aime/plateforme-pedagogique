import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app import stockage
from app.config import parametres
from app.database import get_db
from app.dependances import utilisateur_courant
from app.modeles import PhotoProfil

routeur = APIRouter(prefix="/profil", tags=["profil"])
EXTENSIONS = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png"}
DOSSIER = Path(parametres.dossier_fichiers) / "photos"


def _est_image_reelle(contenu: bytes) -> bool:
    """Vérifie le contenu réel du fichier, pas seulement son extension."""
    return contenu.startswith(b"\xff\xd8\xff") or contenu.startswith(b"\x89PNG")


@routeur.post("/photo", status_code=201)
def televerser_photo(fichier: UploadFile = File(...), utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    extension = Path(fichier.filename or "").suffix.lstrip(".").lower()
    if extension not in EXTENSIONS:
        raise HTTPException(415, "Photo acceptée : JPG ou PNG.")
    limite = parametres.taille_max_photo_mo * 1024 * 1024
    contenu = fichier.file.read(limite + 1)
    if len(contenu) > limite:
        raise HTTPException(413, f"Photo trop lourde : {parametres.taille_max_photo_mo} Mo maximum.")
    if not _est_image_reelle(contenu):
        raise HTTPException(415, "Le fichier n'est pas une image JPG ou PNG valide.")

    DOSSIER.mkdir(parents=True, exist_ok=True)
    for ancienne in DOSSIER.glob(f"{utilisateur.id}.*"):
        ancienne.unlink(missing_ok=True)
    chemin = DOSSIER / f"{utilisateur.id}.{extension}"
    stockage.enregistrer(db, chemin, contenu)

    photo = db.get(PhotoProfil, utilisateur.id)
    if photo is None:
        db.add(PhotoProfil(utilisateur_id=utilisateur.id, chemin=str(chemin), type_mime=EXTENSIONS[extension]))
    else:
        photo.chemin = str(chemin)
        photo.type_mime = EXTENSIONS[extension]
    db.commit()
    return {"message": "Photo enregistrée."}


@routeur.get("/photo/{utilisateur_id}")
def lire_photo(utilisateur_id: uuid.UUID, utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    """Réservé aux utilisateurs connectés de l'établissement (RG32 proposée)."""
    photo = db.get(PhotoProfil, utilisateur_id)
    if photo is None or not Path(photo.chemin).exists():
        raise HTTPException(404, "Aucune photo.")
    stockage.restaurer(db, photo.chemin)
    return FileResponse(photo.chemin, media_type=photo.type_mime)


@routeur.delete("/photo")
def supprimer_photo(utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    photo = db.get(PhotoProfil, utilisateur.id)
    if photo is not None:
        Path(photo.chemin).unlink(missing_ok=True)
        db.delete(photo)
        db.commit()
    return {"message": "Photo supprimée."}
