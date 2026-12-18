import hashlib
import hmac
from datetime import timedelta
from urllib.parse import urlencode

import jwt

from app.config import parametres
from app.modeles import maintenant

DUREE_AVATAR = timedelta(hours=2)


def _signature(utilisateur_id, exp: int) -> str:
    message = f"avatar:{utilisateur_id}:{exp}".encode()
    return hmac.new(parametres.jwt_secret.encode(), message, hashlib.sha256).hexdigest()


def url_avatar_signe(utilisateur_id) -> str:
    """Lien temporaire vers la photo de profil, lisible par les autres participants de la salle (sans jeton)."""
    exp = int((maintenant() + DUREE_AVATAR).timestamp())
    requete = urlencode({"exp": exp, "sig": _signature(utilisateur_id, exp)})
    return f"{parametres.url_publique}/auth/avatar/{utilisateur_id}?{requete}"


def avatar_valide(utilisateur_id, exp: int, sig: str) -> bool:
    if exp < int(maintenant().timestamp()):
        return False
    return hmac.compare_digest(sig, _signature(utilisateur_id, exp))


def jeton_jitsi(nom_salle: str, nom_affiche: str, moderateur: bool, avatar: str | None = None) -> str | None:
    """Jeton signé pour Jitsi. Sur un serveur Jitsi protégé (JITSI_SECRET), il ouvre la salle et fournit la photo.
    Le serveur public meet.jit.si n'accepte pas ces jetons : les participants n'y voient que les initiales."""
    if not parametres.jitsi_secret:
        return None
    instant = maintenant()
    utilisateur = {"name": nom_affiche, "moderator": "true" if moderateur else "false"}
    if avatar:
        utilisateur["avatar"] = avatar
    charge = {
        "aud": "jitsi",
        "iss": parametres.jitsi_app_id,
        "sub": parametres.jitsi_domaine,
        "room": nom_salle,
        "nbf": instant,
        "exp": instant + timedelta(hours=2),
        "context": {"user": utilisateur},
    }
    return jwt.encode(charge, parametres.jitsi_secret, algorithm="HS256")
