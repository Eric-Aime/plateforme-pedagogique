# Application mobile (React Native, Expo)

Application Android de la plateforme, connectée au même backend que le site web.

## Préparation (Windows)
1. Installez **Node.js 20 ou plus** et l'application **Expo Go** sur votre téléphone (Google Play).
2. Dans ce dossier : `npm install`, puis `npx expo install --fix` (aligne automatiquement les versions).

## Connexion au backend
Le téléphone doit joindre votre ordinateur :
1. Trouvez l'adresse IPv4 de votre PC avec `ipconfig` (par exemple `192.168.1.10`).
2. Mettez-la dans `src/config.js` : `API_URL = 'http://192.168.1.10:8000'`.
3. Lancez le backend en l'ouvrant à votre réseau :
   `uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload`
4. Si Windows Defender bloque l'accès, autorisez Python sur les réseaux privés.
5. Téléphone et PC doivent être sur le **même Wi-Fi**.

## Lancer l'application
1. `npx expo start`
2. Scannez le QR code avec Expo Go.

Pour un émulateur Android, utilisez `http://10.0.2.2:8000`.

## Ce qui fonctionne
- Connexion, inscription par code, mot de passe oublié.
- Synchronisation hors ligne : publications et cours sont gardés sur le téléphone.
- Accusés de lecture faits hors connexion, envoyés au retour du réseau (RG17, RG22).
- Téléchargement des fichiers avec vérification de l'empreinte SHA-256 (RG21).
- Cours virtuels : rejoindre la salle, présence enregistrée (RG26, RG27).
- Mon groupe (délégué), profil, appareils, déconnexion avec effacement du cache.
- Publication pour l'enseignant : brouillon, fichiers, publication.

## À savoir
- Le trafic HTTP est autorisé pour le développement uniquement : en production, passez en HTTPS.
- La vérification d'empreinte charge le fichier en mémoire : à éviter pour les très grosses vidéos.
- Pas de caméra requise : la salle fonctionne avec le micro.
export const API_URL = 'http://192.168.43.185:8000'
// Adresse du backend, vue depuis le téléphone.
// Émulateur Android : http://10.0.2.2:8000
// Téléphone réel : l'adresse IPv4 de votre ordinateur (commande ipconfig), par exemple http://192.168.1.10:8000
// À REMPLACER par l'IPv4 de votre PC (commande ipconfig, carte Wi-Fi)
export const API_URL = 'http://192.168.43.185:8000'
