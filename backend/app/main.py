from fastapi import FastAPI

from app import modeles  # noqa: F401  (enregistre les tables)
from app.database import Base, moteur
from app.routers import administration, appareils, auth, cours_virtuels, diffusion, publications, synchronisation, telechargements, profil

Base.metadata.create_all(bind=moteur)  # développement ; Alembic prendra le relais en production

app = FastAPI(title="Plateforme de diffusion pédagogique", version="1.0.0")
app.include_router(auth.routeur)
app.include_router(publications.routeur)
app.include_router(cours_virtuels.routeur)
app.include_router(diffusion.routeur)
app.include_router(administration.routeur)
app.include_router(synchronisation.routeur)
app.include_router(telechargements.routeur)
app.include_router(appareils.routeur)
app.include_router(profil.routeur)


@app.get("/sante")
def sante():
    return {"statut": "ok", "version": app.version}
