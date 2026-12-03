# Mise en ligne de la plateforme

Ce document prépare la publication du projet. Il liste ce qui est prêt, ce qui reste à décider
et ce qu'il faut faire avant d'ouvrir l'application au public.

---

## 1. Publier le code sur GitHub (sans risque)

Publier le code ne met pas l'application en ligne : c'est une copie du code, consultable par le jury.

**Prérequis** : installez Git pour Windows (`git-scm.com`), puis fermez et rouvrez l'invite de commandes.

Dans le dossier racine `Projet Soutenance` :

```bat
git config --global user.name "Votre nom"
git config --global user.email "votre-adresse-github@exemple.com"
git init
git add .
git status
```

Avant de valider, vérifiez que **rien de sensible n'apparaît** :

```bat
git ls-files | findstr /i ".env stockage apk"
```

Seul `backend\.env.exemple` peut apparaître. Si `backend\.env` apparaît, arrêtez-vous et dites-le-moi.

Puis :

```bat
git commit -m "Plateforme pédagogique : version initiale"
git branch -M main
git remote add origin https://github.com/VOTRE-COMPTE/plateforme-pedagogique.git
git push -u origin main
```

Créez d'abord le dépôt vide sur `github.com` (bouton **New**, sans README ni .gitignore).
Au premier `push`, une fenêtre vous demande de vous connecter à GitHub : c'est normal.

**Public ou privé ?** Un dépôt public est visible de tous, y compris du jury. Un dépôt privé
se partage avec des personnes précises. Les deux sont possibles ; le choix vous appartient.

---

## 2. Choisir l'hébergement

Trois décisions sont nécessaires avant la mise en ligne publique.

| Décision | Options | Remarque |
|---|---|---|
| **Nom de domaine** | Un domaine acheté (par exemple `.mg`, `.com`) | Indispensable pour le HTTPS et pour l'APK |
| **Serveur** | Un serveur privé virtuel (VPS), géré par vous | Le plus simple à contrôler ; il faut le maintenir |
| **Hébergement géré** | Un service qui exécute l'application pour vous | Moins de maintenance ; les fichiers envoyés doivent être sur un stockage persistant |

**Conseil** : pour la soutenance, gardez une démonstration locale enregistrée en vidéo.
Une mise en ligne qui tombe le jour de la présentation coûte plus cher qu'une vidéo.

---

## 3. Ce qu'il faut changer avant la mise en ligne

**Configuration (`backend/.env`, sur le serveur uniquement)**
- `JWT_SECRET` : une chaîne longue et aléatoire, différente de celle de votre PC.
- `DATABASE_URL` : la base PostgreSQL du serveur, avec un mot de passe fort.
- `URL_PUBLIQUE` : l'adresse HTTPS publique, par exemple `https://votre-domaine.mg/api`.
- `DOSSIER_FICHIERS` : un dossier sur un disque qui n'est pas effacé à chaque mise à jour.
- Les paramètres `SMTP_*` restent identiques (Gmail avec mot de passe d'application).

**Comptes de démonstration**
- Les comptes `admin@`, `scolarite@`, `enseignant@`, `etudiant@` ont le mot de passe `demo`.
- Avant la mise en ligne, changez le mot de passe de l'administrateur, ou supprimez les comptes de démonstration.

**Application Android**
- Dans `mobile\src\config.js`, remplacez l'adresse de test par l'adresse publique :
  `export const API_URL = 'https://votre-domaine.mg/api'`
- Reconstruisez l'APK avec EAS, puis renvoyez-le sur le serveur. L'ancien APK pointe vers votre PC.

**Site web**
- Le site se construit avec `npm run build` dans `frontend-web` ; le dossier `dist` est servi par le serveur.

**Visioconférence**
- Pour l'instant, le serveur public `meet.jit.si` reste utilisé. Les photos n'apparaissent pas dans la salle
  tant qu'un serveur Jitsi privé n'est pas installé.

---

## 4. Ce que le serveur doit faire (hébergement sur VPS)

1. Installer Python, PostgreSQL et nginx.
2. Copier le backend, créer son environnement virtuel et son fichier `.env`.
3. Lancer l'API comme service (elle redémarre seule après un incident), par exemple avec `systemd`,
   sur `127.0.0.1:8000`.
4. Servir le site web `dist` et transférer les appels `/api` vers l'API. Exemple de configuration nginx :

   ```nginx
   server {
       server_name votre-domaine.mg;
       root /var/www/plateforme/web;
       location / {
           try_files $uri /index.html;
       }
       location /api/ {
           proxy_pass http://127.0.0.1:8000/;
           proxy_set_header Host $host;
           proxy_set_header X-Forwarded-Proto $scheme;
           client_max_body_size 200M;
       }
   }
   ```

   Le `client_max_body_size` est nécessaire pour envoyer l'APK et les publications volumineuses.
5. Activer le HTTPS avec un certificat gratuit (Let's Encrypt, outil `certbot`).
6. Sauvegarder chaque jour la base PostgreSQL et le dossier `stockage` : sans sauvegarde,
   une panne efface tout.

---

## 5. Décisions à prendre

- Avez-vous un nom de domaine ? Si oui, lequel ?
- Quel hébergement choisissez-vous : VPS ou service géré ?
- Le dépôt GitHub est-il public ou privé ?
- Qui sera l'administrateur réel de la plateforme, et à quelle adresse ?
- Quand ouvre-t-on la plateforme à tous les étudiants ?

Une fois ces réponses données, je peux préparer les fichiers de déploiement (configuration nginx, service
systemd, script de sauvegarde) et les tester avec vous étape par étape.
