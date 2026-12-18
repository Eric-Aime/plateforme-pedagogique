export const libellesRole = { ETUDIANT: 'Étudiant', ENSEIGNANT: 'Enseignant', SCOLARITE: 'Scolarité', ADMIN: 'Administrateur' }

export const navigationParRole = {
  ETUDIANT: [['/', 'Accueil'], ['/publications', 'Publications'], ['/cours-virtuels', 'Cours virtuels'], ['/profil', 'Profil']],
  ENSEIGNANT: [['/', 'Accueil'], ['/mes-publications', 'Mes publications'], ['/publier', 'Publier'], ['/diffusion', 'Diffusion'], ['/planifier', 'Planifier'], ['/cours-virtuels', 'Cours virtuels'], ['/profil', 'Profil']],
  SCOLARITE: [['/', 'Accueil'], ['/annonces', 'Annonces'], ['/comptes', 'Comptes'], ['/structure', 'Structure'], ['/profil', 'Profil']],
  ADMIN: [['/', 'Accueil'], ['/annonces', 'Annonces'], ['/comptes', 'Comptes'], ['/structure', 'Structure'], ['/parametres', 'Paramètres'], ['/profil', 'Profil']],
}
