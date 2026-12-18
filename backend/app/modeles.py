import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    BigInteger, Boolean, DateTime, ForeignKey, Integer, LargeBinary, Sequence, SmallInteger, String, Text, UniqueConstraint, Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base

# Numéros de synchronisation croissants
seq_sync = Sequence("seq_sync", metadata=Base.metadata)


def maintenant() -> datetime:
    return datetime.now(timezone.utc)


class Utilisateur(Base):
    __tablename__ = "utilisateurs"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    matricule: Mapped[str | None] = mapped_column(String(20), unique=True)
    nom: Mapped[str] = mapped_column(String(100))
    prenom: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(150), unique=True, index=True)
    mot_de_passe_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20))  # ETUDIANT, ENSEIGNANT, SCOLARITE, ADMIN
    est_actif: Mapped[bool] = mapped_column(Boolean, default=True)
    tentatives_echec: Mapped[int] = mapped_column(SmallInteger, default=0)
    verrouille_jusqua: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    date_creation: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    derniere_connexion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Appareil(Base):
    __tablename__ = "appareils"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    utilisateur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), index=True)
    plateforme: Mapped[str] = mapped_column(String(10))  # ANDROID, WEB
    libelle: Mapped[str | None] = mapped_column(String(100))
    date_enregistrement: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    token_push: Mapped[str | None] = mapped_column(String(300))  # jeton FCM de l'appareil (RG23)


class JetonRafraichissement(Base):
    __tablename__ = "jetons_rafraichissement"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    appareil_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("appareils.id"), index=True)
    empreinte_jeton: Mapped[str] = mapped_column(String(64), unique=True)
    date_expiration: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    est_revoque: Mapped[bool] = mapped_column(Boolean, default=False)


class Parcours(Base):
    """Filière : Informatique, Management, Multimédia…"""

    __tablename__ = "parcours"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(30), unique=True)
    nom: Mapped[str] = mapped_column(String(150))


class Promotion(Base):
    """Un parcours, à un niveau (L1 à M2), pour une année académique."""

    __tablename__ = "promotions"
    __table_args__ = (UniqueConstraint("parcours_id", "niveau", "annee_academique"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    parcours_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("parcours.id"), index=True)
    niveau: Mapped[str] = mapped_column(String(3))  # L1, L2, L3, M1, M2
    annee_academique: Mapped[str] = mapped_column(String(9))


class Matiere(Base):
    __tablename__ = "matieres"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    promotion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("promotions.id"), index=True)
    code: Mapped[str] = mapped_column(String(30))
    nom: Mapped[str] = mapped_column(String(150))


class Affectation(Base):
    __tablename__ = "affectations"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    utilisateur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), index=True)
    matiere_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("matieres.id"), index=True)
    annee_academique: Mapped[str] = mapped_column(String(9))  # RG08


class Inscription(Base):
    """Un étudiant est inscrit dans une promotion pour une année (RG06)."""

    __tablename__ = "inscriptions"
    __table_args__ = (UniqueConstraint("utilisateur_id", "annee_academique"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    utilisateur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), index=True)
    promotion_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("promotions.id"), index=True)
    annee_academique: Mapped[str] = mapped_column(String(9))


class Publication(Base):
    __tablename__ = "publications"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    auteur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), index=True)
    matiere_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("matieres.id"))
    type: Mapped[str] = mapped_column(String(20))  # COURS, DEVOIR, VIDEO, DOCUMENT, ANNONCE
    titre: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text)
    statut: Mapped[str] = mapped_column(String(20), default="BROUILLON")  # BROUILLON, PUBLIE, RETIRE
    version: Mapped[int] = mapped_column(Integer, default=1)  # RG14
    cible_type: Mapped[str] = mapped_column(String(10))  # PROMOTION
    cible_id: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    date_limite: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # RG10
    date_creation: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    date_publication: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    numero_sync: Mapped[int | None] = mapped_column(BigInteger)


class FichierPublication(Base):
    __tablename__ = "fichiers_publication"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    publication_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("publications.id"), index=True)
    nom: Mapped[str] = mapped_column(String(255))
    taille_octets: Mapped[int] = mapped_column(BigInteger)
    empreinte_sha256: Mapped[str] = mapped_column(String(64))  # RG21
    chemin: Mapped[str] = mapped_column(String(500))


class Reception(Base):
    __tablename__ = "receptions"
    __table_args__ = (UniqueConstraint("publication_id", "utilisateur_id"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    publication_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("publications.id"), index=True)
    utilisateur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), index=True)
    statut: Mapped[str] = mapped_column(String(10), default="ENVOYE")  # ENVOYE, LIVRE, LU (RG18)
    date_livraison: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    date_lecture: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Reglage(Base):
    __tablename__ = "reglages"

    cle: Mapped[str] = mapped_column(String(60), primary_key=True)
    valeur: Mapped[str] = mapped_column(String(100))
    modifie_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)


class VerificationCourriel(Base):
    """Code à 6 chiffres envoyé par courriel : inscription ou réinitialisation du mot de passe."""

    __tablename__ = "verifications_courriel"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(150), index=True)
    type: Mapped[str] = mapped_column(String(20))  # INSCRIPTION, REINITIALISATION
    code_hash: Mapped[str] = mapped_column(String(64))
    expire_le: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    tentatives: Mapped[int] = mapped_column(SmallInteger, default=0)
    consomme: Mapped[bool] = mapped_column(Boolean, default=False)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    nom: Mapped[str | None] = mapped_column(String(100))
    prenom: Mapped[str | None] = mapped_column(String(100))
    mot_de_passe_hash: Mapped[str | None] = mapped_column(String(255))
    utilisateur_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("utilisateurs.id"))
    promotion_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("promotions.id"))  # inscription libre
    numero_inscription: Mapped[str | None] = mapped_column(String(30))


class CoursVirtuel(Base):
    __tablename__ = "cours_virtuels"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    enseignant_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), index=True)
    matiere_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("matieres.id"), index=True)
    titre: Mapped[str] = mapped_column(String(200))
    nom_salle: Mapped[str] = mapped_column(String(100), unique=True)  # RG25
    cible_type: Mapped[str] = mapped_column(String(10))  # PROMOTION
    cible_id: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    debut_prevu: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    fin_prevue: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    statut: Mapped[str] = mapped_column(String(15), default="PLANIFIEE")  # PLANIFIEE, EN_COURS, TERMINEE, ANNULEE
    debut_reel: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    fin_reel: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PresenceCours(Base):
    __tablename__ = "presences_cours"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    cours_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("cours_virtuels.id"), index=True)
    utilisateur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), index=True)
    entree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)  # RG27
    sortie_le: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PhotoProfil(Base):
    __tablename__ = "photos_profil"

    utilisateur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), primary_key=True)
    chemin: Mapped[str] = mapped_column(String(500))
    type_mime: Mapped[str] = mapped_column(String(30))


class JournalConnexion(Base):
    """Archive de chaque connexion : l'historique reste disponible même après déconnexion."""

    __tablename__ = "journal_connexions"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    utilisateur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), index=True)
    plateforme: Mapped[str] = mapped_column(String(10))
    libelle: Mapped[str | None] = mapped_column(String(100))
    date: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant, index=True)


class NotificationEnvoi(Base):
    """File d'envoi des notifications push (outbox) : une ligne par appareil et par notification (RG23)."""

    __tablename__ = "notifications_envoi"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    token: Mapped[str] = mapped_column(String(300), index=True)
    titre: Mapped[str] = mapped_column(String(200))
    corps: Mapped[str] = mapped_column(String(300))
    donnees: Mapped[str | None] = mapped_column(Text)  # JSON : type et identifiant de la publication ou du cours
    statut: Mapped[str] = mapped_column(String(15), default="EN_ATTENTE", index=True)  # EN_ATTENTE, ENVOYEE, ECHEC
    tentatives: Mapped[int] = mapped_column(SmallInteger, default=0)
    prochaine_tentative: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant, index=True)
    cree_le: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)
    erreur: Mapped[str | None] = mapped_column(String(300))


class StockageFichier(Base):
    """Copie durable des fichiers téléversés : le disque du serveur gratuit est effacé à chaque redémarrage."""

    __tablename__ = "stockage_fichiers"

    cle: Mapped[str] = mapped_column(String(500), primary_key=True)  # chemin du fichier sur le disque
    contenu: Mapped[bytes] = mapped_column(LargeBinary)


class Remise(Base):
    """Devoir rendu par un étudiant : une seule remise active par devoir et par étudiant."""

    __tablename__ = "remises"
    __table_args__ = (UniqueConstraint("publication_id", "utilisateur_id"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    publication_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("publications.id"), index=True)
    utilisateur_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("utilisateurs.id"), index=True)
    nom: Mapped[str] = mapped_column(String(255))
    taille_octets: Mapped[int] = mapped_column(BigInteger)
    empreinte_sha256: Mapped[str] = mapped_column(String(64))
    chemin: Mapped[str] = mapped_column(String(500))
    date_depot: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=maintenant)

