# Mise en ligne gratuite de la plateforme : guide complet

Ce guide est fait pour être suivi dans l'ordre, sans carte bancaire, avec l'interface web de GitHub (pas de GitHub Desktop).

## Ce que vous allez obtenir

| Partie | Hébergeur | Adresse finale |
|---|---|---|
| Site web | Vercel | `https://plateforme-pedagogique-XXXX.vercel.app` |
| API et base de données | Render | `https://plateforme-api-XXXX.onrender.com` |
| Courriels de vérification | Brevo | envoyés depuis votre adresse validée |
| Notifications push | votre PC (worker) | même base que l'API |
| Application Android | APK | pointe vers l'API Render |

Le dépôt GitHub `plateforme-pedagogique` contiendra le code. Les secrets (`.env`, clés Firebase, mots de passe) n'y iront jamais : ils restent sur votre PC ou dans les réglages de Render.

---

## Partie 1 : préparer le dossier à envoyer

1. Dans `C:\Users\Valy\Desktop`, créez un dossier vide nommé `depot-plateforme`.
2. Extrayez les quatre archives dans ce dossier, une par une. Pour chacune : clic droit sur le fichier `.zip`, **Extraire tout**, puis **Parcourir** et choisissez `depot-plateforme`. Ne créez pas de nouveau dossier.
   - `plateforme-racine.zip`
   - `plateforme-backend.zip`
   - `plateforme-frontend-web.zip`
   - `plateforme-mobile.zip`
3. Vous devez obtenir exactement cette structure :

```
depot-plateforme
├── .gitignore
├── render.yaml
├── GUIDE-DEPLOIEMENT-GRATUIT.md
├── README.md
├── DEPLOIEMENT.md
├── backend
├── frontend-web
└── mobile
```

### Vérification de sécurité (obligatoire)

Dans PowerShell :

```powershell
cd C:\Users\Valy\Desktop\depot-plateforme
Get-ChildItem -Recurse -Force | Where-Object { $_.Name -match '^\.env$|firebase|google-services|^stockage$|^node_modules$|^\.venv$|__pycache__' } | Select-Object FullName
```

La commande ne doit rien afficher. Si elle affiche un fichier, supprimez-le du dossier `depot-plateforme` (pas de votre dossier de travail) avant l'envoi.

---

## Partie 2 : envoyer le code sur GitHub (interface web)

GitHub accepte environ 100 fichiers par envoi. Nous envoyons donc en quatre fois.

1. Ouvrez votre dépôt : `https://github.com/VOTRE-PSEUDO/plateforme-pedagogique`.
2. Cliquez sur **Add file**, puis **Upload files**. Si le dépôt est vide, le lien « uploading an existing file » suffit.

**Envoi 1 : les fichiers à la racine**
- Sélectionnez dans `depot-plateforme` : `.gitignore`, `render.yaml`, `GUIDE-DEPLOIEMENT-GRATUIT.md`, `README.md`, `DEPLOIEMENT.md`.
- Glissez-les dans la zone de dépôt.
- Message de validation : `Fichiers racine`. Cliquez sur **Commit changes** (commit directement sur `main`).

**Envoi 2 : le backend**
- **Add file**, **Upload files**, glissez le dossier `backend` entier.
- Message : `Backend`. **Commit changes**.

**Envoi 3 : le site web**
- Glissez le dossier `frontend-web` entier.
- Message : `Site web`. **Commit changes**.

**Envoi 4 : l'application mobile**
- Glissez le dossier `mobile` entier.
- Message : `Application mobile`. **Commit changes**.

Si GitHub affiche « too many files », divisez le dossier concerné en deux envois (par exemple d'abord le sous-dossier `app`, puis le reste du backend).

À la fin, la page du dépôt doit afficher `backend`, `frontend-web`, `mobile`, `render.yaml` et `.gitignore`.

---

## Partie 3 : créer le compte d'envoi des courriels (Brevo)

Sans cette étape, personne ne reçoit de code de vérification.

1. Allez sur `brevo.com`, cliquez sur **Sign up**, et créez un compte avec votre adresse habituelle. Aucune carte n'est demandée.
2. Confirmez votre adresse grâce au courriel reçu.
3. Créez une clé API : menu de votre compte, puis **SMTP & API** (ou **Paramètres**, puis **Clés API**), puis **Générer une nouvelle clé**. Copiez-la immédiatement : elle commence par `xkeysib-`. Gardez-la de côté, sans jamais la mettre sur GitHub.
4. Validez l'adresse d'expédition : **Paramètres**, puis **Expéditeurs et domaines**, puis **Ajouter un expéditeur**. Indiquez un nom (« Plateforme pédagogique ») et votre adresse. Cliquez sur le lien de confirmation reçu par courriel.

---

## Partie 4 : créer l'API et la base (Render)

1. Allez sur `render.com`, cliquez sur **Get Started**, puis **Sign up with GitHub**. Aucune carte n'est demandée pour le plan gratuit.
2. Autorisez Render à lire le dépôt `plateforme-pedagogique`.
3. Sur le tableau de bord, cliquez sur **New +**, puis **Blueprint**.
4. Choisissez le dépôt `plateforme-pedagogique`, puis **Connect**. Render lit `render.yaml` et propose deux éléments : la base `plateforme-db` et le service web `plateforme-api`, tous deux en plan **Free**.
5. Renseignez les trois variables demandées :
   - `BREVO_API_KEY` : la clé copiée à la partie 3 ;
   - `BREVO_EXPEDITEUR` : l'adresse validée à la partie 3 ;
   - `URL_PUBLIQUE` : laissez vide pour l'instant.
   La variable `JWT_SECRET` est créée automatiquement par Render.
6. Cliquez sur **Apply**. Attendez le statut **Live** (5 à 10 minutes). En cas d'erreur, ouvrez l'onglet **Logs** du service et envoyez-moi le message.
7. En haut de la page du service `plateforme-api`, copiez l'adresse qui se termine par `.onrender.com`. Notez-la : elle sera utilisée aux parties 5, 7 et 9.
8. Dans le service, ouvrez **Environment**, renseignez `URL_PUBLIQUE` avec cette adresse, puis **Save changes**. Le service redémarre tout seul.
9. Testez : ouvrez `https://VOTRE-API.onrender.com/docs` dans votre navigateur. La page de documentation de l'API doit s'afficher.

---

## Partie 5 : relier le site à l'API (GitHub, interface web)

1. Dans le dépôt, ouvrez le dossier `frontend-web`, puis le fichier `vercel.json`.
2. Cliquez sur l'icône en forme de crayon (**Edit this file**).
3. Remplacez `plateforme-api.onrender.com` par votre adresse Render, **avec** `https://` et **sans** barre oblique finale. La ligne doit ressembler à ceci :

```json
{ "source": "/api/:path*", "destination": "https://plateforme-api-XXXX.onrender.com/:path*" },
```

4. Cliquez sur **Commit changes**, puis **Commit directly to main**.

Si votre adresse Render est exactement `plateforme-api.onrender.com`, ce fichier n'a pas besoin de changer.

---

## Partie 6 : mettre le site en ligne (Vercel)

1. Allez sur `vercel.com`, cliquez sur **Sign Up**, puis **Continue with GitHub**. Autorisez l'accès.
2. Cliquez sur **Add New…**, puis **Project**. Cherchez `plateforme-pedagogique` et cliquez sur **Import**. Si le dépôt n'apparaît pas, cliquez sur **Adjust GitHub App Permissions** et donnez l'accès à ce dépôt.
3. Dans la configuration du projet :
   - **Root Directory** : cliquez sur **Edit**, puis choisissez `frontend-web` ;
   - le **Framework Preset** doit afficher **Vite** (automatique) ;
   - les commandes `npm run build` et le dossier `dist` sont automatiques.
4. Cliquez sur **Deploy**. Attendez une à deux minutes, puis **Continue to Dashboard** et **Visit** : votre site s'ouvre à l'adresse `https://....vercel.app`.
5. Vérifiez que la page de connexion s'affiche.

---

## Partie 7 : créer les comptes de démonstration

Ces comptes (`etudiant@`, `enseignant@`, `scolarite@`, `admin@etablissement.mg`, mot de passe `demo`) doivent exister dans la base en ligne.

1. Sur Render, ouvrez la base `plateforme-db`, puis **Connections**, et copiez **External Database URL**.
2. Dans PowerShell, dans le dossier `backend` de votre PC, le venv activé :

```powershell
cd "C:\Users\Valy\Desktop\Projet Soutenance\backend"
.\.venv\Scripts\Activate.ps1
$env:DATABASE_URL = "COLLEZ_ICI_L_URL_EXTERNE"
python -c "from app.database import Base, moteur; import app.modeles; Base.metadata.create_all(bind=moteur); print('tables créées')"
python -m app.seed
```

La variable `DATABASE_URL` ne vaut que pour cette fenêtre PowerShell. Votre fichier `.env` local n'est pas modifié.

---

## Partie 8 : lancer le worker des notifications (sur votre PC)

Dans une fenêtre PowerShell séparée, dans `backend`, le venv activé :

```powershell
$env:DATABASE_URL = "COLLEZ_ICI_L_URL_EXTERNE"
python -m app.worker
```

Vous devez voir `Worker démarré pour le projet Firebase plateforme-pedagogique-49a7b`. Gardez la fenêtre ouverte pendant la démonstration.

---

## Partie 9 : mettre à jour l'application Android

1. Sur votre PC, ouvrez `mobile\src\config.js` et remplacez l'adresse par celle de Render, sans barre oblique finale :

```js
export const API_URL = 'https://plateforme-api-XXXX.onrender.com'
```

2. Vérifiez que `mobile\google-services.json` est bien présent : il reste sur votre PC et n'est pas envoyé sur GitHub.
3. Déplacez le dossier `node_modules` hors de `mobile` pour réduire l'envoi vers EAS :

```powershell
cd "C:\Users\Valy\Desktop\Projet Soutenance\mobile"
Move-Item node_modules ..\node_modules_sauvegarde
```

4. Lancez la compilation :

```powershell
$env:EAS_NO_VCS = "1"
npx eas-cli build -p android --profile preview
```

5. Ouvrez le lien affiché à la fin, puis installez l'APK sur le téléphone.
6. Remettez `node_modules` en place une fois la compilation terminée :

```powershell
Move-Item ..\node_modules_sauvegarde node_modules
```

Si la compilation échoue avec `ECONNRESET`, la connexion vers Expo est en cause : relancez la commande plus tard, sur un réseau stable.

---

## Partie 10 : vérifier que chaque personne reçoit son code

Une inscription envoie le code à l'adresse saisie, pas seulement à la vôtre. Pour le vérifier :

1. Sur le site, créez un compte avec votre première adresse. Vérifiez la réception du code.
2. Créez un deuxième compte avec une autre adresse (une adresse d'un ami, ou une seconde boîte mail). Vérifiez la réception du code.
3. Si la première adresse reçoit le code et pas la seconde, ouvrez Brevo, puis l'historique des **emails transactionnels** (envois, statut). Le statut de chaque envoi indique s'il a été livré, mis en attente ou refusé. Envoyez-moi le statut exact si vous le voyez.
4. Si rien n'arrive, ouvrez Render, puis le service `plateforme-api`, puis **Logs**. Une erreur `Envoi Brevo impossible` indique le problème. Si le site affiche « Le courriel n'a pas pu être envoyé », c'est aussi un signe de configuration à vérifier : clé ou adresse expéditeur.

Point important : sur votre PC, sans clé Brevo ni SMTP, les codes ne partent pas vers les boîtes mail. Ils sont écrits dans le dossier `backend\stockage\courriels-dev`. Si vous avez testé les inscriptions en local, c'est sans doute pour cela que seul votre code était visible.

---

## Partie 11 : liste de vérification avant la démonstration

- [ ] Le site s'ouvre et la connexion `etudiant@etablissement.mg` / `demo` fonctionne.
- [ ] Une inscription avec deux adresses différentes reçoit bien le code.
- [ ] Profil, puis « Changer le mot de passe » : le code arrive, le nouveau mot de passe est accepté, puis la connexion fonctionne.
- [ ] Un enseignant publie un support ; l'étudiant le voit, et son accusé de lecture apparaît.
- [ ] La scolarité publie une annonce pour toutes les promotions ; la notification arrive sur le téléphone (worker lancé).
- [ ] L'APK se connecte à l'API Render, sans être sur le même Wi-Fi que le PC.

---

## Partie 12 : le jour de la démonstration

- **Réveiller l'API** : Render la met en veille après 15 minutes sans visite. Ouvrez `https://VOTRE-API.onrender.com/docs` deux minutes avant. La première connexion peut prendre une minute.
- **Lancer le worker** sur le PC (partie 8).
- **Téléverser les supports de démonstration** juste avant : le stockage gratuit de Render est effacé à chaque redémarrage de l'API. Les comptes et les publications restent dans la base.
- **Date limite de la base gratuite** : Render supprime la base gratuite après 30 jours. Si la démonstration est plus tard, refaites la partie 7 le jour même.
- **Réseau** : le téléphone doit avoir une connexion internet (données mobiles ou Wi-Fi). Le PC n'a besoin que d'internet pour le worker.

---

## Partie 13 : dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| Render affiche « Build failed » | Erreur d'installation des bibliothèques | Ouvrir **Logs** et envoyer le message |
| Le site affiche une erreur sur la connexion | Adresse de l'API fausse dans `vercel.json` | Refaire la partie 5 |
| « Serveur injoignable » sur le téléphone ou le site | L'API est en veille | Ouvrir `/docs`, attendre une minute |
| Aucun code de vérification | Clé Brevo absente, expéditeur non validé | Partie 10 |
| `python -m app.seed` ne se connecte pas | URL de base incorrecte | Recopier **External Database URL** |
| Notification non reçue | Worker arrêté, ou autorisation refusée sur le téléphone | Lancer le worker ; autoriser les notifications dans les paramètres du téléphone |

---

## Partie 14 : ce qu'il faut présenter dans le mémoire

- L'hébergement est gratuit et limité : mise en veille, stockage des fichiers temporaire, base supprimée après 30 jours. Ce n'est pas une infrastructure de production.
- Le déploiement en ligne utilise des plateformes managées (Render, Vercel) au lieu de Docker Compose et Nginx prévus dans la conception. C'est un choix de gratuité et de simplicité. La conception Docker Compose reste la cible pour un serveur dédié.
- Le worker des notifications tourne sur un ordinateur personnel, et non sur un service permanent.
- Les conditions des offres gratuites changent. Vérifiez-les sur les sites de Render, Vercel et Brevo avant votre démonstration.
