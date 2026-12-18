# Frontend web (React)

Application web de la plateforme de diffusion pédagogique, branchée sur le backend FastAPI.

## Lancer le projet (Windows, PowerShell)
1. Démarrez d'abord le backend sur http://localhost:8000 (voir le README du backend).
2. Dans ce dossier : `npm install`, puis `npm run dev`.
3. Ouvrez http://localhost:5173.

Toutes les requêtes passent par `/api`, relayé vers le backend par Vite. Aucune configuration CORS n'est nécessaire.

## Parcours
- **Inscription** : adresse de l'établissement, puis code à 6 chiffres reçu par courriel.
- **Mot de passe oublié** : code à 6 chiffres, puis nouveau mot de passe.
- Les rôles (étudiant, enseignant, scolarité, administrateur) voient chacun leur menu.

## Points à vérifier au premier test
- Les courriels sont écrits dans `stockage/courriels-dev` du backend tant que le SMTP n'est pas configuré.
- La priorité et la date d'expiration des annonces ne sont pas encore enregistrées par le backend.
- Le nom de l'auteur d'une publication n'est pas encore renvoyé : les fiches enseignants n'affichent que les publications.
- La photo de profil n'est pas encore stockée : les initiales s'affichent.
