import hashlib
import hmac
import re
import secrets
from datetime import timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.config import parametres
from app.modeles import maintenant

ph = PasswordHasher()
# Vérification factice quand le compte n'existe pas : le temps de réponse reste le même
HASH_LEURRE = ph.hash("mot-de-passe-leurre")


def hacher(mot_de_passe: str) -> str:
    return ph.hash(mot_de_passe)


def verifier(hash_enregistre: str, mot_de_passe: str) -> bool:
    try:
        return ph.verify(hash_enregistre, mot_de_passe)
    except VerifyMismatchError:
        return False


def robustesse_valide(mot_de_passe: str) -> bool:
    """Au moins 10 caractères, dont une lettre et un chiffre."""
    return len(mot_de_passe) >= 10 and re.search(r"[A-Za-z]", mot_de_passe) is not None and re.search(r"\d", mot_de_passe) is not None


def empreinte(jeton: str) -> str:
    return hashlib.sha256(jeton.encode()).hexdigest()


def generer_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def empreinte_code(email: str, code: str) -> str:
    # HMAC avec le secret serveur : le code ne peut pas être vérifié hors du serveur
    return hmac.new(parametres.jwt_secret.encode(), f"{email}:{code}".encode(), hashlib.sha256).hexdigest()


def jeton_acces(utilisateur_id, role: str, duree_minutes: int) -> str:
    instant = maintenant()
    charge = {
        "sub": str(utilisateur_id),
        "role": role,
        "iat": instant,
        "exp": instant + timedelta(minutes=duree_minutes),
    }
    return jwt.encode(charge, parametres.jwt_secret, algorithm=parametres.jwt_algorithm)


def nouveau_jeton_rafraichissement() -> tuple[str, str]:
    jeton = secrets.token_urlsafe(32)
    return jeton, empreinte(jeton)
