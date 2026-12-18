import hmac
import re
import uuid
from datetime import timedelta
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import courriels, securite, visio
from app import stockage
from app.config import parametres
from app.database import get_db
from app.dependances import utilisateur_courant
from app.modeles import (
    Affectation, Appareil, Inscription, JetonRafraichissement, JournalConnexion, Matiere, Parcours, PhotoProfil, Promotion,
    Utilisateur, VerificationCourriel, maintenant,
)
from app.routers.publications import _annee_courante
from app.reglages import lire_entier

routeur = APIRouter(prefix="/auth", tags=["authentification"])

MESSAGE_GENERIQUE = "Adresse ou mot de passe incorrect."
SESSION_EXPIREE = "Session expirée. Reconnectez-vous."
COMPTE_DESACTIVE = "Compte désactivé. Contactez la scolarité."
CODE_INVALIDE = "Code incorrect ou expiré."
CODE_ENVOYE = "Si cette adresse est valide, un code de vérification vient de lui être envoyé."


class ConnexionIn(BaseModel):
    email: str
    mot_de_passe: str
    plateforme: Literal["ANDROID", "WEB"] = "WEB"
    libelle: str | None = None


class InscriptionIn(BaseModel):
    email: str
    nom: str = Field(min_length=1, max_length=100)
    prenom: str = Field(min_length=1, max_length=100)
    mot_de_passe: str
    promotion_id: uuid.UUID
    numero_inscription: str = Field(min_length=3, max_length=20)




class EmailIn(BaseModel):
    email: str


class CodeIn(BaseModel):
    email: str
    code: str = Field(pattern=r"^\d{6}$")


class ReinitialiserIn(CodeIn):
    nouveau_mot_de_passe: str


class RafraichirIn(BaseModel):
    jeton_rafraichissement: str


class DeconnexionIn(BaseModel):
    jeton_rafraichissement: str


class JetonsOut(BaseModel):
    jeton_acces: str
    jeton_rafraichissement: str
    expire_dans_secondes: int


# ---------- Outils internes ----------

def _normaliser(email: str) -> str:
    return email.strip().lower()


def _valider_courriel(email: str) -> None:
    """Tout courriel bien formé est accepté : l'inscription est ouverte à tous."""
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise HTTPException(422, "Adresse électronique invalide.")


def _valider_mot_de_passe(mot_de_passe: str) -> None:
    if not securite.robustesse_valide(mot_de_passe):
        raise HTTPException(422, "Le mot de passe doit contenir au moins 10 caractères, dont une lettre et un chiffre.")


def _corps_code(code: str, action: str) -> str:
    return (
        f"Bonjour,\n\nVotre code de vérification pour {action} est : {code}\n\n"
        f"Il expire dans {parametres.duree_code_minutes} minutes. Ne le communiquez à personne.\n\n"
        "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message."
    )


def _attente_restante(db: Session, email: str, type_: str) -> int:
    """Secondes à attendre avant un nouveau code (protection contre l'envoi en masse)."""
    dernier = db.scalar(
        select(VerificationCourriel)
        .where(VerificationCourriel.email == email, VerificationCourriel.type == type_)
        .order_by(VerificationCourriel.cree_le.desc())
    )
    if dernier is None:
        return 0
    ecoule = (maintenant() - dernier.cree_le).total_seconds()
    return max(0, int(parametres.delai_renvoi_secondes - ecoule))


def _nouveau_code(db: Session, email: str, type_: str, **champs) -> str:
    # Les codes précédents de même type sont invalidés
    db.query(VerificationCourriel).filter(
        VerificationCourriel.email == email,
        VerificationCourriel.type == type_,
        VerificationCourriel.consomme.is_(False),
    ).update({"consomme": True}, synchronize_session=False)
    code = securite.generer_code()
    db.add(VerificationCourriel(
        email=email,
        type=type_,
        code_hash=securite.empreinte_code(email, code),
        expire_le=maintenant() + timedelta(minutes=parametres.duree_code_minutes),
        **champs,
    ))
    return code


def _code_valide(db: Session, email: str, type_: str, code: str) -> VerificationCourriel:
    actif = db.scalar(
        select(VerificationCourriel)
        .where(VerificationCourriel.email == email, VerificationCourriel.type == type_, VerificationCourriel.consomme.is_(False))
        .order_by(VerificationCourriel.cree_le.desc())
    )
    if actif is None or actif.expire_le <= maintenant() or actif.tentatives >= parametres.tentatives_code_max:
        raise HTTPException(400, CODE_INVALIDE)
    if not hmac.compare_digest(actif.code_hash, securite.empreinte_code(email, code)):
        actif.tentatives += 1
        db.commit()
        raise HTTPException(400, CODE_INVALIDE)
    return actif


def _revoquer_appareil(db: Session, appareil_id) -> None:
    db.query(JetonRafraichissement).filter(JetonRafraichissement.appareil_id == appareil_id).update(
        {"est_revoque": True}, synchronize_session=False
    )


def _revoquer_sessions(db: Session, utilisateur_id) -> None:
    appareils = db.scalars(select(Appareil.id).where(Appareil.utilisateur_id == utilisateur_id)).all()
    if appareils:
        db.query(JetonRafraichissement).filter(JetonRafraichissement.appareil_id.in_(appareils)).update(
            {"est_revoque": True}, synchronize_session=False
        )


def _nouvelle_session(db: Session, appareil: Appareil, utilisateur: Utilisateur) -> JetonsOut:
    jeton, empreinte = securite.nouveau_jeton_rafraichissement()
    db.add(JetonRafraichissement(
        appareil_id=appareil.id,
        empreinte_jeton=empreinte,
        date_expiration=maintenant() + timedelta(days=lire_entier(db, "duree_jeton_rafraichissement_jours")),
    ))
    return JetonsOut(
        jeton_acces=securite.jeton_acces(utilisateur.id, utilisateur.role, lire_entier(db, "duree_jeton_acces_minutes")),
        jeton_rafraichissement=jeton,
        expire_dans_secondes=lire_entier(db, "duree_jeton_acces_minutes") * 60,
    )


# ---------- Connexion et session ----------

@routeur.post("/connexion", response_model=JetonsOut)
def connexion(donnees: ConnexionIn, db: Session = Depends(get_db)):
    utilisateur = db.scalar(select(Utilisateur).where(Utilisateur.email == _normaliser(donnees.email)))
    if utilisateur is None:
        securite.verifier(securite.HASH_LEURRE, donnees.mot_de_passe)
        raise HTTPException(401, MESSAGE_GENERIQUE)

    instant = maintenant()
    if utilisateur.verrouille_jusqua and utilisateur.verrouille_jusqua > instant:
        raise HTTPException(423, "Compte temporairement bloqué. Réessayez plus tard.")
    if not utilisateur.est_actif:
        raise HTTPException(403, COMPTE_DESACTIVE)

    if not securite.verifier(utilisateur.mot_de_passe_hash, donnees.mot_de_passe):
        utilisateur.tentatives_echec += 1
        if utilisateur.tentatives_echec >= parametres.echecs_avant_blocage:  # RG04
            utilisateur.verrouille_jusqua = instant + timedelta(minutes=parametres.duree_blocage_minutes)
            utilisateur.tentatives_echec = 0
        db.commit()
        raise HTTPException(401, MESSAGE_GENERIQUE)

    utilisateur.tentatives_echec = 0
    utilisateur.verrouille_jusqua = None
    utilisateur.derniere_connexion = instant
    # Un même navigateur ou téléphone garde une seule ligne d'appareil, et non une par connexion
    appareil = db.scalar(select(Appareil).where(
        Appareil.utilisateur_id == utilisateur.id,
        Appareil.plateforme == donnees.plateforme,
        Appareil.libelle == donnees.libelle,
    ))
    if appareil is None:
        appareil = Appareil(utilisateur_id=utilisateur.id, plateforme=donnees.plateforme, libelle=donnees.libelle)
        db.add(appareil)
    appareil.date_enregistrement = instant  # dernière connexion
    db.add(JournalConnexion(utilisateur_id=utilisateur.id, plateforme=donnees.plateforme, libelle=donnees.libelle, date=instant))
    # Conservation des journaux : on efface les connexions plus anciennes que la durée fixée par l'administrateur
    db.query(JournalConnexion).filter(
        JournalConnexion.date < instant - timedelta(days=lire_entier(db, "conservation_journaux_jours"))
    ).delete(synchronize_session=False)
    db.flush()
    db.query(JetonRafraichissement).filter(
        JetonRafraichissement.appareil_id == appareil.id, JetonRafraichissement.date_expiration < instant
    ).delete(synchronize_session=False)  # jetons expirés : inutiles
    sortie = _nouvelle_session(db, appareil, utilisateur)
    db.commit()
    return sortie


@routeur.post("/rafraichir", response_model=JetonsOut)
def rafraichir(donnees: RafraichirIn, db: Session = Depends(get_db)):
    ancien = db.scalar(select(JetonRafraichissement).where(
        JetonRafraichissement.empreinte_jeton == securite.empreinte(donnees.jeton_rafraichissement)
    ))
    if ancien is None or ancien.date_expiration <= maintenant():
        raise HTTPException(401, SESSION_EXPIREE)
    if ancien.est_revoque:
        # Jeton déjà remplacé réutilisé : toute la session de l'appareil est fermée (RG03)
        _revoquer_appareil(db, ancien.appareil_id)
        db.commit()
        raise HTTPException(401, SESSION_EXPIREE)

    appareil = db.get(Appareil, ancien.appareil_id)
    utilisateur = db.get(Utilisateur, appareil.utilisateur_id)
    if not utilisateur.est_actif:
        raise HTTPException(403, COMPTE_DESACTIVE)
    ancien.est_revoque = True  # rotation : chaque jeton ne sert qu'une fois
    sortie = _nouvelle_session(db, appareil, utilisateur)
    db.commit()
    return sortie


@routeur.post("/deconnexion")
def deconnexion(donnees: DeconnexionIn, db: Session = Depends(get_db)):
    jeton = db.scalar(select(JetonRafraichissement).where(
        JetonRafraichissement.empreinte_jeton == securite.empreinte(donnees.jeton_rafraichissement)
    ))
    if jeton is not None:
        _revoquer_appareil(db, jeton.appareil_id)
        db.commit()
    return {"message": "Vous êtes déconnecté."}


# ---------- Inscription avec code à 6 chiffres ----------

@routeur.post("/inscription", status_code=202)
def inscription(donnees: InscriptionIn, db: Session = Depends(get_db)):
    email = _normaliser(donnees.email)
    _valider_courriel(email)
    _valider_mot_de_passe(donnees.mot_de_passe)
    if db.get(Promotion, donnees.promotion_id) is None:
        raise HTTPException(422, "Promotion inconnue : choisissez votre promotion.")
    if db.scalar(select(Utilisateur.id).where(Utilisateur.matricule == donnees.numero_inscription.strip())) is not None:
        raise HTTPException(409, "Ce numéro d'inscription est déjà utilisé.")

    if db.scalar(select(Utilisateur.id).where(Utilisateur.email == email)) is not None:
        # Réponse identique à un envoi normal : on ne révèle pas qui a un compte
        courriels.envoyer(
            email,
            "Vous avez déjà un compte",
            "Une inscription a été demandée avec cette adresse, mais un compte existe déjà.\n\n"
            "Si vous avez oublié votre mot de passe, utilisez « Mot de passe oublié ».",
        )
        return {"message": CODE_ENVOYE}

    attente = _attente_restante(db, email, "INSCRIPTION")
    if attente > 0:
        raise HTTPException(429, f"Patientez {attente} secondes avant de demander un nouveau code.")
    code = _nouveau_code(
        db, email, "INSCRIPTION",
        nom=donnees.nom.strip(),
        prenom=donnees.prenom.strip(),
        mot_de_passe_hash=securite.hacher(donnees.mot_de_passe),
        promotion_id=donnees.promotion_id,
        numero_inscription=donnees.numero_inscription.strip(),
    )
    db.commit()
    courriels.envoyer(email, "Votre code de vérification", _corps_code(code, "créer votre compte"))
    return {"message": CODE_ENVOYE, "expire_dans_minutes": parametres.duree_code_minutes}


@routeur.post("/inscription/renvoyer", status_code=202)
def renvoyer_code_inscription(donnees: EmailIn, db: Session = Depends(get_db)):
    email = _normaliser(donnees.email)
    dernier = db.scalar(
        select(VerificationCourriel)
        .where(VerificationCourriel.email == email, VerificationCourriel.type == "INSCRIPTION")
        .order_by(VerificationCourriel.cree_le.desc())
    )
    if dernier is not None and not dernier.consomme and _attente_restante(db, email, "INSCRIPTION") == 0:
        code = _nouveau_code(
            db, email, "INSCRIPTION",
            nom=dernier.nom, prenom=dernier.prenom, mot_de_passe_hash=dernier.mot_de_passe_hash,
        )
        db.commit()
        courriels.envoyer(email, "Votre nouveau code de vérification", _corps_code(code, "créer votre compte"))
    return {"message": CODE_ENVOYE}


@routeur.post("/inscription/verifier", status_code=201)
def verifier_inscription(donnees: CodeIn, db: Session = Depends(get_db)):
    email = _normaliser(donnees.email)
    actif = _code_valide(db, email, "INSCRIPTION", donnees.code)
    if db.scalar(select(Utilisateur.id).where(Utilisateur.email == email)) is not None:
        raise HTTPException(409, "Un compte existe déjà avec cette adresse.")
    if db.scalar(select(Utilisateur.id).where(Utilisateur.matricule == actif.numero_inscription)) is not None:
        raise HTTPException(409, "Ce numéro d'inscription est déjà utilisé.")
    etudiant = Utilisateur(
        email=email, nom=actif.nom, prenom=actif.prenom, role="ETUDIANT",
        mot_de_passe_hash=actif.mot_de_passe_hash, est_actif=True, matricule=actif.numero_inscription,
    )
    db.add(etudiant)
    db.flush()
    # Rattachement immédiat à la promotion choisie : la scolarité ne saisit plus les étudiants un par un
    db.add(Inscription(utilisateur_id=etudiant.id, promotion_id=actif.promotion_id, annee_academique=_annee_courante()))
    actif.consomme = True
    db.commit()
    return {"message": "Compte activé. Vous pouvez maintenant vous connecter."}


@routeur.get("/promotions")
def promotions_ouvertes(db: Session = Depends(get_db)):
    """Promotions de l'année courante pour le formulaire d'inscription (aucune donnée personnelle)."""
    annee = _annee_courante()
    resultat = []
    for promotion in db.scalars(select(Promotion).where(Promotion.annee_academique == annee).order_by(Promotion.niveau)).all():
        parcours = db.get(Parcours, promotion.parcours_id)
        resultat.append({"id": str(promotion.id), "label": f"{parcours.nom} · {promotion.niveau}"})
    return resultat


# ---------- Mot de passe oublié ----------

@routeur.post("/mot-de-passe/oublie", status_code=202)
def mot_de_passe_oublie(donnees: EmailIn, db: Session = Depends(get_db)):
    email = _normaliser(donnees.email)
    utilisateur = db.scalar(select(Utilisateur).where(Utilisateur.email == email))
    if utilisateur is not None and utilisateur.est_actif and _attente_restante(db, email, "REINITIALISATION") == 0:
        code = _nouveau_code(db, email, "REINITIALISATION", utilisateur_id=utilisateur.id)
        db.commit()
        courriels.envoyer(email, "Réinitialisation de votre mot de passe", _corps_code(code, "réinitialiser votre mot de passe"))
    return {"message": CODE_ENVOYE}


@routeur.post("/mot-de-passe/reinitialiser")
def reinitialiser_mot_de_passe(donnees: ReinitialiserIn, db: Session = Depends(get_db)):
    email = _normaliser(donnees.email)
    _valider_mot_de_passe(donnees.nouveau_mot_de_passe)
    actif = _code_valide(db, email, "REINITIALISATION", donnees.code)
    utilisateur = db.get(Utilisateur, actif.utilisateur_id)
    if utilisateur is None:
        raise HTTPException(400, CODE_INVALIDE)
    utilisateur.mot_de_passe_hash = securite.hacher(donnees.nouveau_mot_de_passe)
    utilisateur.tentatives_echec = 0
    utilisateur.verrouille_jusqua = None
    actif.consomme = True
    _revoquer_sessions(db, utilisateur.id)  # toutes les sessions existantes sont fermées
    db.commit()
    courriels.envoyer(
        email,
        "Votre mot de passe a été modifié",
        "Votre mot de passe vient d'être modifié. Si vous n'êtes pas à l'origine de ce changement, contactez la scolarité immédiatement.",
    )
    return {"message": "Mot de passe mis à jour. Reconnectez-vous."}


@routeur.get("/moi")
def moi(utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    """Profil connecté : rôle, promotion, et pour l'enseignant ses matières et ses promotions."""
    annee = _annee_courante()
    inscription = db.scalar(select(Inscription).where(
        Inscription.utilisateur_id == utilisateur.id, Inscription.annee_academique == annee
    ))
    promotion = db.get(Promotion, inscription.promotion_id) if inscription else None
    profil = {
        "id": str(utilisateur.id),
        "nom": utilisateur.nom,
        "prenom": utilisateur.prenom,
        "email": utilisateur.email,
        "role": utilisateur.role,
        "matricule": utilisateur.matricule,
        "promotion": None if promotion is None else {
            "id": str(promotion.id), "niveau": promotion.niveau, "annee_academique": promotion.annee_academique,
            "parcours": db.get(Parcours, promotion.parcours_id).nom,
        },
        "matieres": [],
        "cibles": {"promotions": []},
    }
    if utilisateur.role == "ENSEIGNANT":
        for affectation in db.scalars(select(Affectation).where(
            Affectation.utilisateur_id == utilisateur.id, Affectation.annee_academique == annee
        )).all():
            matiere = db.get(Matiere, affectation.matiere_id)
            profil["matieres"].append({"id": str(matiere.id), "nom": matiere.nom, "code": matiere.code})
            promo = db.get(Promotion, matiere.promotion_id)
            if promo is not None and all(p["id"] != str(promo.id) for p in profil["cibles"]["promotions"]):
                parcours = db.get(Parcours, promo.parcours_id)
                profil["cibles"]["promotions"].append({
                    "id": str(promo.id),
                    "label": f"{parcours.nom} · {promo.niveau} · {promo.annee_academique}",
                })
    return profil


@routeur.get("/historique-connexions")
def historique_connexions(page: int = 1, taille: int = 20, utilisateur=Depends(utilisateur_courant), db: Session = Depends(get_db)):
    """Archive de toutes les connexions de l'utilisateur : rien n'est perdu, même après déconnexion."""
    page, taille = max(1, page), min(max(1, taille), 100)
    base = select(JournalConnexion).where(JournalConnexion.utilisateur_id == utilisateur.id)
    total = db.scalar(select(func.count()).select_from(base.subquery()))
    entrees = db.scalars(base.order_by(JournalConnexion.date.desc()).offset((page - 1) * taille).limit(taille)).all()
    return {
        "total": total,
        "page": page,
        "taille": taille,
        "elements": [{"plateforme": e.plateforme, "libelle": e.libelle, "date": e.date.isoformat()} for e in entrees],
    }


@routeur.get("/avatar/{utilisateur_id}")
def avatar_public(utilisateur_id: uuid.UUID, exp: int, sig: str, db: Session = Depends(get_db)):
    """Photo de profil pour la salle de cours : lien signé et temporaire, lisible par les autres participants."""
    if not visio.avatar_valide(utilisateur_id, exp, sig):
        raise HTTPException(404, "Photo introuvable.")
    photo = db.get(PhotoProfil, utilisateur_id)
    if photo is None or not Path(photo.chemin).exists():
        raise HTTPException(404, "Photo introuvable.")
    stockage.restaurer(db, photo.chemin)
    return FileResponse(photo.chemin, media_type=photo.type_mime)


class ProfilIn(BaseModel):
    nom: str | None = Field(default=None, min_length=1, max_length=100)
    prenom: str | None = Field(default=None, min_length=1, max_length=100)
    matricule: str | None = Field(default=None, min_length=3, max_length=20)
    promotion_id: uuid.UUID | None = None  # étudiant uniquement : promotion de l'année courante


@routeur.patch("/moi")
def modifier_profil(donnees: ProfilIn, utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    """Corrections faites par la personne elle-même : nom, prénom, numéro d'inscription.
    Le changement d'adresse électronique passe par un code envoyé à la nouvelle adresse."""
    if donnees.matricule:
        numero = donnees.matricule.strip()
        if db.scalar(select(Utilisateur.id).where(Utilisateur.matricule == numero, Utilisateur.id != utilisateur.id)) is not None:
            raise HTTPException(409, "Ce numéro d'inscription est déjà utilisé.")
        utilisateur.matricule = numero
    if donnees.nom:
        utilisateur.nom = donnees.nom.strip()
    if donnees.prenom:
        utilisateur.prenom = donnees.prenom.strip()
    if donnees.promotion_id is not None and utilisateur.role == "ETUDIANT":
        if db.get(Promotion, donnees.promotion_id) is None:
            raise HTTPException(422, "Promotion inconnue.")
        annee = _annee_courante()
        inscription = db.scalar(select(Inscription).where(
            Inscription.utilisateur_id == utilisateur.id, Inscription.annee_academique == annee
        ))
        if inscription is None:
            db.add(Inscription(utilisateur_id=utilisateur.id, promotion_id=donnees.promotion_id, annee_academique=annee))
        else:
            inscription.promotion_id = donnees.promotion_id
    db.commit()
    return {"message": "Profil mis à jour."}


@routeur.post("/moi/courriel/demander", status_code=202)
def demander_changement_courriel(donnees: EmailIn, utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    email = _normaliser(donnees.email)
    _valider_courriel(email)
    if email == utilisateur.email:
        raise HTTPException(422, "C'est déjà votre adresse électronique.")
    if db.scalar(select(Utilisateur.id).where(Utilisateur.email == email, Utilisateur.id != utilisateur.id)) is not None:
        raise HTTPException(409, "Cette adresse est déjà utilisée.")
    attente = _attente_restante(db, email, "CHANGEMENT_COURRIEL")
    if attente > 0:
        raise HTTPException(429, f"Patientez {attente} secondes avant de demander un nouveau code.")
    code = _nouveau_code(db, email, "CHANGEMENT_COURRIEL", utilisateur_id=utilisateur.id)
    db.commit()
    courriels.envoyer(email, "Confirmez votre nouvelle adresse", _corps_code(code, "confirmer votre nouvelle adresse électronique"))
    return {"message": CODE_ENVOYE, "expire_dans_minutes": parametres.duree_code_minutes}


@routeur.post("/moi/courriel/confirmer")
def confirmer_changement_courriel(donnees: CodeIn, utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    email = _normaliser(donnees.email)
    actif = _code_valide(db, email, "CHANGEMENT_COURRIEL", donnees.code)
    if actif.utilisateur_id != utilisateur.id:
        raise HTTPException(403, "Ce code ne vous est pas destiné.")
    if db.scalar(select(Utilisateur.id).where(Utilisateur.email == email, Utilisateur.id != utilisateur.id)) is not None:
        raise HTTPException(409, "Cette adresse est déjà utilisée.")
    utilisateur.email = email
    actif.consomme = True
    db.commit()
    return {"message": "Adresse électronique mise à jour."}


class PushIn(BaseModel):
    plateforme: str = Field(pattern=r"^(ANDROID|WEB)$")
    libelle: str | None = Field(default=None, max_length=100)
    token: str = Field(min_length=20, max_length=300)


@routeur.post("/appareils/push")
def enregistrer_jeton_push(donnees: PushIn, utilisateur: Utilisateur = Depends(utilisateur_courant), db: Session = Depends(get_db)):
    """Enregistre le jeton FCM de l'appareil pour les notifications push (RG23).
    Un même jeton n'est attribué qu'à un seul compte : celui qui se connecte en dernier."""
    appareil = db.scalar(select(Appareil).where(
        Appareil.utilisateur_id == utilisateur.id,
        Appareil.plateforme == donnees.plateforme,
        Appareil.libelle == donnees.libelle,
    ))
    if appareil is None:
        appareil = Appareil(utilisateur_id=utilisateur.id, plateforme=donnees.plateforme, libelle=donnees.libelle)
        db.add(appareil)
        db.flush()
    db.query(Appareil).filter(Appareil.token_push == donnees.token, Appareil.id != appareil.id).update(
        {"token_push": None}, synchronize_session=False
    )
    appareil.token_push = donnees.token
    db.commit()
    return {"message": "Jeton enregistré."}

