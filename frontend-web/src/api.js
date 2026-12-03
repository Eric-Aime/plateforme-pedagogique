import { useEffect, useState } from 'react'
import { viderBase } from './hors-ligne/bd.js'

// Toutes les requêtes passent par /api, relayé vers le backend par Vite
const RACINE = '/api'
const CLE_REFRESH = 'plateforme.rafraichissement'
let jetonAcces = null
let rafraichissementEnCours = null

export class ErreurApi extends Error {
  constructor(message, statut) {
    super(message)
    this.statut = statut
  }
}

function messageDepuis(detail, statut) {
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join(' ')
  if (typeof detail === 'string') return detail
  if (statut === 429) return 'Trop de demandes. Réessayez dans un instant.'
  return 'Une erreur est survenue. Réessayez.'
}

export function jetonRafraichissementMemorise() {
  return localStorage.getItem(CLE_REFRESH)
}

export function memoriserSession(jetons) {
  jetonAcces = jetons.jeton_acces
  localStorage.setItem(CLE_REFRESH, jetons.jeton_rafraichissement)
}

export function effacerSession() {
  jetonAcces = null
  localStorage.removeItem(CLE_REFRESH)
  viderBase().catch(() => {})  // données personnelles retirées du navigateur
}

// Renouvelle la session. Le jeton de rafraîchissement ne sert qu'une fois :
// les appels simultanés attendent le même renouvellement.
async function rafraichir() {
  if (!rafraichissementEnCours) {
    rafraichissementEnCours = (async () => {
      const jeton = localStorage.getItem(CLE_REFRESH)
      const reponse = jeton
        ? await fetch(`${RACINE}/auth/rafraichir`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jeton_rafraichissement: jeton }),
          })
        : null
      if (!reponse || !reponse.ok) {
        effacerSession()
        window.dispatchEvent(new Event('session-expiree'))
        throw new ErreurApi('Session expirée. Reconnectez-vous.', 401)
      }
      memoriserSession(await reponse.json())
    })().finally(() => {
      rafraichissementEnCours = null
    })
  }
  return rafraichissementEnCours
}

export async function requete(chemin, options = {}, reessayer = true) {
  const entetes = {
    ...(options.body !== undefined && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(jetonAcces ? { Authorization: `Bearer ${jetonAcces}` } : {}),
    ...options.headers,
  }
  const reponse = await fetch(RACINE + chemin, { ...options, headers: entetes })
  if (reponse.status === 401 && reessayer && !chemin.startsWith('/auth/') && localStorage.getItem(CLE_REFRESH)) {
    await rafraichir()
    return requete(chemin, options, false)
  }
  if (!reponse.ok) {
    const corps = await reponse.json().catch(() => ({}))
    throw new ErreurApi(messageDepuis(corps.detail, reponse.status), reponse.status)
  }
  return reponse.status === 204 ? null : reponse.json()
}

// Récupère un fichier protégé et vérifie son empreinte SHA-256
export async function obtenirFichier(chemin) {
  const reponse = await fetch(RACINE + chemin, {
    headers: jetonAcces ? { Authorization: `Bearer ${jetonAcces}` } : {},
  })
  if (!reponse.ok) throw new ErreurApi('Téléchargement impossible.', reponse.status)
  const contenu = await reponse.arrayBuffer()
  const attendue = reponse.headers.get('X-Empreinte-SHA256')
  if (attendue) {
    const octets = await crypto.subtle.digest('SHA-256', contenu)
    const calculee = Array.from(new Uint8Array(octets), (o) => o.toString(16).padStart(2, '0')).join('')
    if (calculee !== attendue) throw new ErreurApi('Empreinte différente : fichier rejeté.', 422)
  }
  return contenu
}

export async function telecharger(chemin, nomFichier) {
  const contenu = await obtenirFichier(chemin)
  const url = URL.createObjectURL(new Blob([contenu]))
  const lien = document.createElement('a')
  lien.href = url
  lien.download = nomFichier
  lien.click()
  URL.revokeObjectURL(url)
}

export function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
}

// Charge des données au montage et à chaque changement de dépendances
export function useDonnees(chargeur, dependances = []) {
  const [etat, setEtat] = useState({ donnees: null, chargement: true, erreur: '' })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let actif = true
    setEtat((e) => ({ ...e, chargement: true, erreur: '' }))
    chargeur()
      .then((donnees) => {
        if (actif) setEtat({ donnees, chargement: false, erreur: '' })
      })
      .catch((err) => {
        if (actif) setEtat({ donnees: null, chargement: false, erreur: err.message })
      })
    return () => {
      actif = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...dependances])

  return { ...etat, recharger: () => setVersion((v) => v + 1) }
}

// Charge une image protégée (photo de profil) avec le jeton, et renvoie une URL locale
export async function obtenirUrlBlob(chemin) {
  const reponse = await fetch(RACINE + chemin, {
    headers: jetonAcces ? { Authorization: `Bearer ${jetonAcces}` } : {},
  })
  if (!reponse.ok) return null
  return URL.createObjectURL(await reponse.blob())
}
