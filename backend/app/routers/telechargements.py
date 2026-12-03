import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.config import parametres
from app.dependances import exiger_roles

routeur = APIRouter(prefix="/telechargements", tags=["telechargements"])
DOSSIER = Path(parametres.dossier_fichiers) / "applications"
APK = DOSSIER / "plateforme.apk"
INFOS = DOSSIER / "plateforme.json"


def _infos() -> dict:
    if not INFOS.exists():
        raise HTTPException(404, "Aucune version de l'application n'est disponible.")
    return json.loads(INFOS.read_text(encoding="utf-8"))


@routeur.get("/application-android")
def infos_application():
    """Version, taille et empreinte SHA-256 : publiques, pour que la page de connexion les affiche."""
    return _infos()


@routeur.get("/application-android/fichier")
def telecharger_application():
    infos = _infos()
    return FileResponse(
        APK,
        filename=f"plateforme-{infos['version']}.apk",
        media_type="application/vnd.android.package-archive",
        headers={"X-Empreinte-SHA256": infos["sha256"]},  # l'utilisateur vérifie l'empreinte (RG21)
    )


@routeur.post("/application-android", status_code=201)
def publier_application(
    version: str = Form(...),
    fichier: UploadFile = File(...),
    acteur=Depends(exiger_roles("ADMIN")),
):
    if not fichier.filename or not fichier.filename.lower().endswith(".apk"):
        raise HTTPException(415, "Le fichier doit être un APK.")
    if not version.strip():
        raise HTTPException(422, "La version est obligatoire.")
    DOSSIER.mkdir(parents=True, exist_ok=True)
    temporaire = DOSSIER / "plateforme.apk.tmp"
    empreinte = hashlib.sha256()
    taille = 0
    with open(temporaire, "wb") as sortie:
        while bloc := fichier.file.read(1024 * 1024):
            taille += len(bloc)
            empreinte.update(bloc)
            sortie.write(bloc)
    temporaire.replace(APK)  # remplacement atomique : pas de fichier à moitié écrit
    infos = {
        "version": version.strip(),
        "taille_octets": taille,
        "sha256": empreinte.hexdigest(),
        "publie_le": datetime.now(timezone.utc).isoformat(),
    }
    INFOS.write_text(json.dumps(infos, ensure_ascii=False, indent=2), encoding="utf-8")
    return infos
