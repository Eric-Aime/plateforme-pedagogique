import { useEffect, useState } from 'react'
import { obtenirFichier, requete } from '../api.js'
import * as bd from './bd.js'

// Vrai quand le navigateur est en ligne (bandeau « hors connexion »)
export function useEnLigne() {
  const [enLigne, setEnLigne] = useState(navigator.onLine)
  useEffect(() => {
    const surEnLigne = () => setEnLigne(true)
    const surHorsLigne = () => setEnLigne(false)
    window.addEventListener('online', surEnLigne)
    window.addEventListener('offline', surHorsLigne)
    return () => {
      window.removeEventListener('online', surEnLigne)
      window.removeEventListener('offline', surHorsLigne)
    }
  }, [])
  return enLigne
}

// Accusé de lecture ou de livraison : enregistré localement, envoyé au retour du réseau
export async function enregistrerEtat(publicationId, etat) {
  const horodatage = new Date().toISOString()
  if (etat === 'LU') {
    const publication = await bd.lire('publications', publicationId)
    if (!publication || publication.statut_reception === 'LU') return
    await bd.ecrire('publications', { ...publication, statut_reception: 'LU' })
  }
  await bd.ecrire('accuses', { publication_id: publicationId, etat, horodatage })
}

// Envoie la file d'accusés. Chaque accusé n'est retiré localement qu'après la réponse du serveur.
async function envoyerAccuses() {
  const accuses = await bd.lireTout('accuses')
  if (accuses.length === 0) return
  await requete('/sync/etats', {
    method: 'POST',
    body: JSON.stringify({
      etats: accuses.map((a) => ({ publication_id: a.publication_id, etat: a.etat, horodatage: a.horodatage })),
    }),
  })
  await bd.supprimerAccuses(accuses.map((a) => a.id))
}

// Synchronisation : accusés, changements depuis le curseur, cours virtuels
export async function synchroniser() {
  await envoyerAccuses()
  const curseur = await bd.lireMeta('curseur', 0)
  const reponse = await requete(`/sync/publications?depuis=${curseur}`)
  const nouvelles = await bd.appliquerPublications(reponse.publications, reponse.curseur)
  for (const id of nouvelles) {
    await bd.ecrire('accuses', { publication_id: id, etat: 'LIVRE', horodatage: new Date().toISOString() })
  }
  await envoyerAccuses().catch(() => {})  // si le réseau tombe ici, les accusés restent en file
  await bd.enregistrerCours(await requete('/sync/cours-virtuels'))
  await bd.ecrireMeta('derniere', new Date().toISOString())
}

// Les pages lisent toujours la base locale ; le réseau ne sert qu'à la mettre à jour
async function publicationsTriees() {
  const publications = await bd.lireTout('publications')
  return publications.sort((a, b) => (b.date_publication || '').localeCompare(a.date_publication || ''))
}

export async function chargerPublications() {
  await synchroniser().catch(() => {})
  return publicationsTriees()
}

export async function chargerCours() {
  await synchroniser().catch(() => {})
  return bd.lireTout('cours')
}

export async function chargerDonneesEtudiant() {
  await synchroniser().catch(() => {})
  return { publications: await publicationsTriees(), cours: await bd.lireTout('cours') }
}

function enregistrerSurDisque(blob, nom) {
  const url = URL.createObjectURL(blob)
  const lien = document.createElement('a')
  lien.href = url
  lien.download = nom
  lien.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

// Télécharge un fichier (empreinte vérifiée), le garde pour la lecture hors ligne et l'enregistre
export async function telechargerPourHorsLigne(publicationId, fichier) {
  const contenu = await obtenirFichier(`/publications/${publicationId}/fichiers/${fichier.id}`)
  const blob = new Blob([contenu])
  await bd.ecrire('fichiers', {
    id: fichier.id, publication_id: publicationId, nom: fichier.nom, enregistre_le: new Date().toISOString(), blob,
  })
  enregistrerSurDisque(blob, fichier.nom)
}

export async function fichierHorsLigneDisponible(fichierId) {
  return Boolean(await bd.lire('fichiers', fichierId))
}

// Ouvre un fichier gardé hors ligne ; si la fenêtre est bloquée, il est enregistré
export async function ouvrirFichierHorsLigne(fichierId) {
  const enregistre = await bd.lire('fichiers', fichierId)
  if (!enregistre) return
  const url = URL.createObjectURL(enregistre.blob)
  const fenetre = window.open(url, '_blank')
  if (!fenetre) enregistrerSurDisque(enregistre.blob, enregistre.nom)
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
