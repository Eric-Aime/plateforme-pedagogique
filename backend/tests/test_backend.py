import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app import securite
from app.database import SessionLocal
from app.modeles import Affectation, Inscription, Matiere, Parcours, Promotion, Utilisateur, maintenant
from app.routers.publications import _annee_courante

MDP = "MotDePasse123"


def _utilisateur(db, email, role, nom="Test", prenom="Pat"):
    compte = Utilisateur(email=email, nom=nom, prenom=prenom, role=role,
                         mot_de_passe_hash=securite.hacher(MDP), est_actif=True)
    db.add(compte)
    db.flush()
    return compte.id


def _connexion(client, email, mdp=MDP):
    reponse = client.post("/auth/connexion", json={"email": email, "mot_de_passe": mdp})
    assert reponse.status_code == 200, reponse.text
    return {"Authorization": f"Bearer {reponse.json()['jeton_acces']}"}


def _structure(db):
    annee = _annee_courante()
    parcours = Parcours(code=f"P-{uuid.uuid4().hex[:8]}", nom="Informatique test")
    db.add(parcours)
    db.flush()
    promo = Promotion(parcours_id=parcours.id, niveau="M2", annee_academique=annee)
    promo_l3 = Promotion(parcours_id=parcours.id, niveau="L3", annee_academique=annee)
    db.add_all([promo, promo_l3])
    db.flush()
    matiere = Matiere(promotion_id=promo.id, code="ALG", nom="Algorithmique")
    db.add(matiere)
    db.flush()
    return {"annee": annee, "parcours": parcours.id, "code": parcours.code, "promo": promo.id, "promo_l3": promo_l3.id, "matiere": matiere.id}


def _acteurs(db, s, suffixe):
    """Un enseignant affecté à la matière et un étudiant inscrit dans la promotion M2."""
    ens, etu = f"ens{suffixe}@etablissement.mg", f"etu{suffixe}@etablissement.mg"
    enseignant = _utilisateur(db, ens, "ENSEIGNANT", prenom="A.")
    etudiant = _utilisateur(db, etu, "ETUDIANT")
    db.add(Affectation(utilisateur_id=enseignant, matiere_id=s["matiere"], annee_academique=s["annee"]))
    db.add(Inscription(utilisateur_id=etudiant, promotion_id=s["promo"], annee_academique=s["annee"]))
    db.commit()
    return ens, etu


def _pub(s, **surcharge):
    corps = {"type": "COURS", "titre": "Cours", "matiere_id": str(s["matiere"]),
             "cible_type": "PROMOTION", "cible_id": str(s["promo"]), "publier": True}
    corps.update(surcharge)
    return corps


def _courriel_dev(email):
    dossier = Path(os.environ["DOSSIER_FICHIERS"]) / "courriels-dev"
    fichiers = sorted(dossier.glob(f"*-{email}.txt"))
    assert fichiers, "aucun courriel reçu"
    return fichiers[-1].read_text(encoding="utf-8")


def _code_recu(email):
    return re.search(r"est : (\d{6})", _courriel_dev(email)).group(1)


# ---------- Authentification ----------

def test_connexion_bloquee_apres_cinq_echecs(client):
    with SessionLocal() as db:
        _utilisateur(db, "verrou@etablissement.mg", "ETUDIANT")
        db.commit()
    for _ in range(5):
        assert client.post("/auth/connexion", json={"email": "verrou@etablissement.mg", "mot_de_passe": "mauvais-mdp-1"}).status_code == 401
    assert client.post("/auth/connexion", json={"email": "verrou@etablissement.mg", "mot_de_passe": MDP}).status_code == 423


def test_rotation_du_jeton_et_reutilisation_revoque_la_session(client):
    with SessionLocal() as db:
        _utilisateur(db, "rotation@etablissement.mg", "ETUDIANT")
        db.commit()
    premier = client.post("/auth/connexion", json={"email": "rotation@etablissement.mg", "mot_de_passe": MDP}).json()["jeton_rafraichissement"]
    reponse = client.post("/auth/rafraichir", json={"jeton_rafraichissement": premier})
    assert reponse.status_code == 200
    nouveau = reponse.json()["jeton_rafraichissement"]
    assert client.post("/auth/rafraichir", json={"jeton_rafraichissement": premier}).status_code == 401
    assert client.post("/auth/rafraichir", json={"jeton_rafraichissement": nouveau}).status_code == 401


def test_mot_de_passe_oublie_ferme_les_sessions(client):
    email = "oubli@etablissement.mg"
    with SessionLocal() as db:
        _utilisateur(db, email, "ETUDIANT")
        db.commit()
    refresh = client.post("/auth/connexion", json={"email": email, "mot_de_passe": MDP}).json()["jeton_rafraichissement"]
    assert client.post("/auth/mot-de-passe/oublie", json={"email": email}).status_code == 202
    code = _code_recu(email)
    reponse = client.post("/auth/mot-de-passe/reinitialiser", json={"email": email, "code": code, "nouveau_mot_de_passe": "NouveauMot2024"})
    assert reponse.status_code == 200
    assert client.post("/auth/rafraichir", json={"jeton_rafraichissement": refresh}).status_code == 401
    assert client.post("/auth/connexion", json={"email": email, "mot_de_passe": MDP}).status_code == 401
    assert client.post("/auth/connexion", json={"email": email, "mot_de_passe": "NouveauMot2024"}).status_code == 200


# ---------- Structure et publications ----------

def test_rattachement_a_une_promotion_par_la_scolarite(client):
    with SessionLocal() as db:
        s = _structure(db)
        etu = _utilisateur(db, "rattache@etablissement.mg", "ETUDIANT")
        _utilisateur(db, "scolarite-rat@etablissement.mg", "SCOLARITE")
        db.commit()
    h = _connexion(client, "scolarite-rat@etablissement.mg")
    corps = {"utilisateur_id": str(etu), "promotion_id": str(s["promo"]), "numero_inscription": f"NI{uuid.uuid4().hex[:8]}"}
    assert client.post("/administration/inscriptions", json=corps, headers=h).status_code == 201
    profil = client.get("/auth/moi", headers=_connexion(client, "rattache@etablissement.mg")).json()
    assert profil["promotion"]["id"] == str(s["promo"])


def test_etudiant_ne_voit_que_sa_promotion(client):
    with SessionLocal() as db:
        s = _structure(db)
        ens, etu = _acteurs(db, s, "a")
    h_ens, h_etu = _connexion(client, ens), _connexion(client, etu)
    assert client.post("/publications", json=_pub(s, titre="Pour L3", cible_id=str(s["promo_l3"])), headers=h_ens).status_code == 201
    assert client.post("/publications", json=_pub(s, titre="Pour M2"), headers=h_ens).status_code == 201
    assert [p["titre"] for p in client.get("/publications", headers=h_etu).json()] == ["Pour M2"]


def test_devoir_sans_date_limite_refuse(client):
    with SessionLocal() as db:
        s = _structure(db)
        ens, _ = _acteurs(db, s, "b")
    assert client.post("/publications", json=_pub(s, type="DEVOIR", titre="TP"), headers=_connexion(client, ens)).status_code == 422


def test_matiere_non_affectee_refusee(client):
    with SessionLocal() as db:
        s = _structure(db)
        _utilisateur(db, "sans-affectation@etablissement.mg", "ENSEIGNANT")
        db.commit()
    assert client.post("/publications", json=_pub(s), headers=_connexion(client, "sans-affectation@etablissement.mg")).status_code == 403


def test_modification_versionnee_et_retrait_definitif(client):
    with SessionLocal() as db:
        s = _structure(db)
        ens, _ = _acteurs(db, s, "c")
    h = _connexion(client, ens)
    pid = client.post("/publications", json=_pub(s), headers=h).json()["id"]
    assert client.patch(f"/publications/{pid}", json={"titre": "Nouveau titre"}, headers=h).json()["version"] == 2
    assert client.post(f"/publications/{pid}/retirer", headers=h).json()["statut"] == "RETIRE"
    assert client.patch(f"/publications/{pid}", json={"titre": "Trop tard"}, headers=h).status_code == 409


def test_synchronisation_et_accuse_de_lecture(client):
    with SessionLocal() as db:
        s = _structure(db)
        ens, etu = _acteurs(db, s, "d")
    h_ens, h_etu = _connexion(client, ens), _connexion(client, etu)
    pid = client.post("/publications", json=_pub(s, titre="Synchro"), headers=h_ens).json()["id"]
    sync = client.get("/sync/publications?depuis=0", headers=h_etu).json()
    assert sync["curseur"] > 0
    assert any(p["id"] == pid for p in sync["publications"])
    accuse = {"etats": [{"publication_id": pid, "etat": "LU", "horodatage": datetime.now(timezone.utc).isoformat()}]}
    assert client.post("/sync/etats", json=accuse, headers=h_etu).json()["traites"] == 1
    assert client.get(f"/publications/{pid}", headers=h_etu).json()["statut_reception"] == "LU"


# ---------- Cours virtuels ----------

def test_salle_inaccessible_avant_demarrage_et_presences(client):
    with SessionLocal() as db:
        s = _structure(db)
        ens, etu = _acteurs(db, s, "e")
    h_ens, h_etu = _connexion(client, ens), _connexion(client, etu)
    debut = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    cours = client.post("/cours-virtuels", json={
        "titre": "Révision", "matiere_id": str(s["matiere"]), "debut": debut,
        "cible_type": "PROMOTION", "cible_id": str(s["promo"]), "notifier": False,
    }, headers=h_ens)
    assert cours.status_code == 201
    cid = cours.json()["id"]
    assert client.post(f"/cours-virtuels/{cid}/rejoindre", headers=h_etu).status_code == 409  # RG26
    assert "nom_salle" not in client.get(f"/cours-virtuels/{cid}", headers=h_etu).json()  # RG25
    assert client.post(f"/cours-virtuels/{cid}/demarrer", headers=h_ens).status_code == 200
    assert "url" in client.post(f"/cours-virtuels/{cid}/rejoindre", headers=h_etu).json()
    assert client.get(f"/cours-virtuels/{cid}/presences", headers=h_ens).json()["total_presents"] == 1  # RG27
    assert client.post(f"/cours-virtuels/{cid}/terminer", headers=h_ens).status_code == 200
    presence = client.get(f"/cours-virtuels/{cid}/presences", headers=h_ens).json()["presences"][0]
    assert presence["sortie_le"] is not None


def test_annonce_pour_toutes_les_promotions(client):
    with SessionLocal() as db:
        s = _structure(db)
        ens, etu = _acteurs(db, s, "f")
        _utilisateur(db, "scol-toutes@etablissement.mg", "SCOLARITE")
        db.commit()
    zero = "00000000-0000-0000-0000-000000000000"
    corps = {"type": "ANNONCE", "titre": "Rentree", "cible_type": "TOUS", "cible_id": zero, "publier": True}
    assert client.post("/publications", json=corps, headers=_connexion(client, "scol-toutes@etablissement.mg")).status_code == 201
    assert "Rentree" in [p["titre"] for p in client.get("/publications", headers=_connexion(client, etu)).json()]
    # Un enseignant ne peut pas cibler toutes les promotions
    assert client.post("/publications", json={**corps, "type": "COURS", "matiere_id": str(s["matiere"])}, headers=_connexion(client, ens)).status_code == 422


def test_un_seul_appareil_par_navigateur(client):
    with SessionLocal() as db:
        _utilisateur(db, "appareil-unique@etablissement.mg", "ETUDIANT")
        db.commit()
    for _ in range(3):
        _connexion(client, "appareil-unique@etablissement.mg")
    appareils = client.get("/appareils", headers=_connexion(client, "appareil-unique@etablissement.mg")).json()
    assert len(appareils) == 1


def test_recherche_pagination_export_et_compteurs(client):
    with SessionLocal() as db:
        _structure(db)
        _utilisateur(db, "scol-recherche@etablissement.mg", "SCOLARITE")
        db.commit()
    h = _connexion(client, "scol-recherche@etablissement.mg")
    reponse = client.get("/administration/comptes/recherche?role=ETUDIANT&taille=2&page=1", headers=h).json()
    assert "total" in reponse and len(reponse["elements"]) <= 2
    assert client.get("/administration/comptes/compteurs", headers=h).status_code == 200
    export = client.get("/administration/comptes/export?role=ETUDIANT", headers=h)
    assert export.status_code == 200 and "Nom;" in export.text


def test_historique_des_connexions_archive(client):
    with SessionLocal() as db:
        _utilisateur(db, "archive@etablissement.mg", "ETUDIANT")
        db.commit()
    _connexion(client, "archive@etablissement.mg")
    _connexion(client, "archive@etablissement.mg")
    reponse = client.get("/auth/historique-connexions", headers=_connexion(client, "archive@etablissement.mg")).json()
    assert reponse["total"] >= 2


def test_modification_profil_et_changement_de_courriel(client):
    with SessionLocal() as db:
        _utilisateur(db, "profil-modif@etablissement.mg", "ETUDIANT")
        db.commit()
    h = _connexion(client, "profil-modif@etablissement.mg")
    assert client.patch("/auth/moi", json={"nom": "Corrige"}, headers=h).status_code == 200
    nouveau = "nouveau-profil@etablissement.mg"
    assert client.post("/auth/moi/courriel/demander", json={"email": nouveau}, headers=h).status_code == 202
    assert client.post("/auth/moi/courriel/confirmer", json={"email": nouveau, "code": _code_recu(nouveau)}, headers=h).status_code == 200
    assert client.get("/auth/moi", headers=h).json()["email"] == nouveau
    assert client.post("/auth/connexion", json={"email": nouveau, "mot_de_passe": MDP}).status_code == 200


def test_scolarite_modifie_un_compte(client):
    with SessionLocal() as db:
        _utilisateur(db, "scol-edit@etablissement.mg", "SCOLARITE")
        cible = _utilisateur(db, "cible-edit@etablissement.mg", "ENSEIGNANT", nom="Ancien")
        admin = _utilisateur(db, "adm-edit@etablissement.mg", "ADMIN")
        db.commit()
    h = _connexion(client, "scol-edit@etablissement.mg")
    assert client.patch(f"/administration/comptes/{cible}", json={"nom": "Nouveau", "email": "cible-edit-2@etablissement.mg"}, headers=h).status_code == 200
    assert client.post("/auth/connexion", json={"email": "cible-edit-2@etablissement.mg", "mot_de_passe": MDP}).status_code == 200
    assert client.patch(f"/administration/comptes/{admin}", json={"nom": "Interdit"}, headers=h).status_code == 403


def _corps_inscription(s, email):
    return {"email": email, "nom": "Nouveau", "prenom": "Eleve", "mot_de_passe": MDP,
            "promotion_id": str(s["promo"]), "numero_inscription": f"NI{uuid.uuid4().hex[:8]}"}


def test_inscription_par_code_puis_connexion(client):
    with SessionLocal() as db:
        s = _structure(db)
        db.commit()
    email = f"nouveau-{uuid.uuid4().hex[:6]}@etablissement.mg"
    corps = _corps_inscription(s, email)
    assert client.post("/auth/inscription", json=corps).status_code == 202
    assert client.post("/auth/inscription", json=corps).status_code == 429
    assert client.post("/auth/inscription/verifier", json={"email": email, "code": _code_recu(email)}).status_code == 201
    assert client.post("/auth/connexion", json={"email": email, "mot_de_passe": MDP}).status_code == 200


def test_code_faux_limite_a_cinq_tentatives(client):
    with SessionLocal() as db:
        s = _structure(db)
        db.commit()
    email = f"tentatives-{uuid.uuid4().hex[:6]}@etablissement.mg"
    client.post("/auth/inscription", json=_corps_inscription(s, email))
    vrai = _code_recu(email)
    faux = "000000" if vrai != "000000" else "111111"
    for _ in range(5):
        assert client.post("/auth/inscription/verifier", json={"email": email, "code": faux}).status_code == 400
    assert client.post("/auth/inscription/verifier", json={"email": email, "code": vrai}).status_code == 400


def test_promotions_publiques_et_inscription_rattachee(client):
    with SessionLocal() as db:
        s = _structure(db)
        db.commit()
    assert str(s["promo"]) in [p["id"] for p in client.get("/auth/promotions").json()]
    email = f"rattache-{uuid.uuid4().hex[:6]}@etablissement.mg"
    assert client.post("/auth/inscription", json=_corps_inscription(s, email)).status_code == 202
    assert client.post("/auth/inscription/verifier", json={"email": email, "code": _code_recu(email)}).status_code == 201
    profil = client.get("/auth/moi", headers=_connexion(client, email)).json()
    assert profil["promotion"]["id"] == str(s["promo"])


def test_tout_courriel_bien_forme_est_accepte(client):
    with SessionLocal() as db:
        s = _structure(db)
        db.commit()
    corps = _corps_inscription(s, f"ouvert-{uuid.uuid4().hex[:6]}@gmail.com")
    assert client.post("/auth/inscription", json=corps).status_code == 202
    assert client.post("/auth/inscription", json={**corps, "email": "pas-un-courriel"}).status_code == 422

