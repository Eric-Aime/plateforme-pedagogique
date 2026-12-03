# Plateforme pédagogique

Plateforme de diffusion des cours, devoirs et annonces d'un établissement, avec cours virtuels
(visioconférence), consultation hors ligne et application Android.

Projet de mémoire de master.

## Structure

| Dossier | Contenu | Technologies |
|---|---|---|
| `backend/` | API, base de données, tests | Python, FastAPI, PostgreSQL |
| `frontend-web/` | Site web | React, Vite |
| `mobile/` | Application Android | React Native, Expo |

## Démarrage

Le guide pas à pas se trouve dans [GUIDE-DEMARRAGE.md](GUIDE-DEMARRAGE.md).
La mise en ligne est décrite dans [DEPLOIEMENT.md](DEPLOIEMENT.md).

## Sécurité

- Le fichier `.env` contient des secrets : il n'est jamais publié (voir `.gitignore`).
- Les comptes de démonstration (`demo`) doivent être supprimés ou modifiés avant toute mise en ligne.
