import * as Network from 'expo-network'
import { requete } from './api'
import { fichierLocal, telechargerFichier, TAILLE_MAX_TELECHARGEMENT_AUTO } from './fichiers'
import {
  ajouterAccuse, appliquerPublications, enregistrerCours, ecrireMeta, lireAccusesEnAttente,
  lireMeta, lirePublications, marquerLue, supprimerAccuses,
} from './base'

// Accusé de lecture ou de livraison : enregistré localement, envoyé au prochain retour du réseau (RG17, RG22)
export async function enregistrerEtat(publicationId, etat) {
  if (etat === 'LU') await marquerLue(publicationId)
  else await ajouterAccuse(publicationId, etat)
}

// Envoie la file d'accusés. Chaque accusé n'est supprimé localement qu'après la réponse du serveur.
async function envoyerAccuses() {
  const accuses = await lireAccusesEnAttente()
  if (accuses.length === 0) return
  await requete('/sync/etats', {
    methode: 'POST',
    corps: {
      etats: accuses.map((a) => ({ publication_id: a.publication_id, etat: a.etat, horodatage: a.horodatage })),
    },
  })
  await supprimerAccuses(accuses.map((a) => a.id))
}

// Synchronisation complète (UC11, RG20) : accusés, changements depuis le curseur, cours virtuels
export async function synchroniser() {
  // 1. Les accusés en attente partent d'abord. Hors connexion, la synchronisation s'arrête ici.
  await envoyerAccuses()

  // 2. Les changements sont appliqués dans une seule transaction : le curseur n'avance qu'après
  const curseur = await lireMeta('curseur', 0)
  const reponse = await requete(`/sync/publications?depuis=${curseur}`)
  const nouvelles = await appliquerPublications(reponse.publications, reponse.curseur)

  // 3. Chaque publication reçue pour la première fois produit un accusé de livraison (RG17)
  for (const id of nouvelles) await ajouterAccuse(id, 'LIVRE')
  await envoyerAccuses().catch(() => {})  // si le réseau tombe ici, les accusés restent en file

  // 4. Cours virtuels et date de dernière synchronisation
  await enregistrerCours(await requete('/sync/cours-virtuels'))
  await ecrireMeta('derniere', new Date().toISOString())

  // 5. Téléchargement automatique des nouveaux fichiers, en Wi-Fi uniquement (RG19), sans bloquer l'écran
  telechargerEnAttente().catch(() => {})
}

export async function telechargerEnAttente() {
  const reseau = await Network.getNetworkStateAsync()
  if (reseau.type !== Network.NetworkStateType.WIFI) return
  for (const p of await lirePublications()) {
    for (const f of p.fichiers || []) {
      if (f.taille_octets > TAILLE_MAX_TELECHARGEMENT_AUTO) continue
      if (await fichierLocal(f.id)) continue
      await telechargerFichier(p.id, f).catch(() => {})  // nouvel essai à la prochaine synchronisation
    }
  }
}
