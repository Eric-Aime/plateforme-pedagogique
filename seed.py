from app import securite
from app.database import Base, SessionLocal, moteur
from app.modeles import Affectation, Inscription, Matiere, Parcours, Promotion, Utilisateur

Base.metadata.create_all(bind=moteur)
db = SessionLocal()

if db.query(Parcours).first() is not None:
    print("Les données de démonstration existent déjà.")
    db.close()
    raise SystemExit(0)

ANNEE = "2026-2027"
mdp = securite.hacher("demo")  # développement uniquement


def compte(email, nom, prenom, role):
    existant = db.query(Utilisateur).filter(Utilisateur.email == email).first()
    if existant is not None:
        return existant
    utilisateur = Utilisateur(email=email, nom=nom, prenom=prenom, role=role, mot_de_passe_hash=mdp)
    db.add(utilisateur)
    db.flush()
    return utilisateur


parcours = Parcours(code="INFO", nom="Informatique")
db.add(parcours)
db.flush()
promo_m2 = Promotion(parcours_id=parcours.id, niveau="M2", annee_academique=ANNEE)
promo_l3 = Promotion(parcours_id=parcours.id, niveau="L3", annee_academique=ANNEE)
db.add_all([promo_m2, promo_l3])
db.flush()
alg = Matiere(promotion_id=promo_m2.id, code="ALG-M2-01", nom="Algorithmique avancée")
aa = Matiere(promotion_id=promo_m2.id, code="AA-M2-02", nom="Apprentissage automatique")
db.add_all([alg, aa])
db.flush()

enseignant = compte("enseignant@etablissement.mg", "Randria", "A.", "ENSEIGNANT")
db.add_all([
    Affectation(utilisateur_id=enseignant.id, matiere_id=alg.id, annee_academique=ANNEE),
    Affectation(utilisateur_id=enseignant.id, matiere_id=aa.id, annee_academique=ANNEE),
])
etudiant = compte("etudiant@etablissement.mg", "Rakoto", "Hery", "ETUDIANT")
db.add(Inscription(utilisateur_id=etudiant.id, promotion_id=promo_m2.id, annee_academique=ANNEE))
for i in (2, 3):
    camarade = compte(f"etudiant{i}@etablissement.mg", f"Etudiant{i}", "Démo", "ETUDIANT")
    db.add(Inscription(utilisateur_id=camarade.id, promotion_id=promo_m2.id, annee_academique=ANNEE))
compte("scolarite@etablissement.mg", "Ravelo", "M.", "SCOLARITE")
compte("admin@etablissement.mg", "Administrateur", "Plateforme", "ADMIN")
db.commit()

print("Données de démonstration créées (mot de passe : demo).")
print(f"Parcours : {parcours.id}")
print(f"Promotion M2 : {promo_m2.id}")
print(f"Matière ALG : {alg.id}")
db.close()
