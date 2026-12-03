import * as SecureStore from 'expo-secure-store'
import { API_URL } from './config'

const CLE = 'plateforme.rafraichissement'
// Ces routes ne doivent jamais déclencher un renouvellement automatique
const SANS_RENOUVELLEMENT = ['/auth/connexion', '/auth/rafraichir', '/auth/deconnexion']
let jetonAcces = null
let renouvellement = null
let surExpiration = () => {}

export class ErreurApi extends Error {
  constructor(message, statut) {
    super(message)
    this.statut = statut
  }
}

export function quandSessionExpire(fonction) {
  surExpiration = fonction
}

export async function memoriser(jetons) {
  jetonAcces = jetons.jeton_acces
  await SecureStore.setItemAsync(CLE, jetons.jeton_rafraichissement)
}

export async function effacer() {
  jetonAcces = null
  await SecureStore.deleteItemAsync(CLE)
}

export function jetonRafraichissementMemorise() {
  return SecureStore.getItemAsync(CLE)
}

// Le jeton de rafraîchissement ne sert qu'une fois (RG03) : les appels simultanés attendent le même renouvellement
async function renouveler() {
  if (!renouvellement) {
    renouvellement = (async () => {
      const jeton = await SecureStore.getItemAsync(CLE)
      if (!jeton) throw new ErreurApi('Session expirée. Reconnectez-vous.', 401)
      const reponse = await fetch(`${API_URL}/auth/rafraichir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jeton_rafraichissement: jeton }),
      })
      if (!reponse.ok) {
        await effacer()
        surExpiration()
        throw new ErreurApi('Session expirée. Reconnectez-vous.', 401)
      }
      await memoriser(await reponse.json())
    })().finally(() => {
      renouvellement = null
    })
  }
  return renouvellement
}

// Renvoie un jeton d'accès valide (utile pour les téléchargements de fichiers)
export async function jetonFrais() {
  if (!jetonAcces) await renouveler()
  return jetonAcces
}

export async function requete(chemin, { methode = 'GET', corps, reessayer = true } = {}) {
  const estFormulaire = typeof FormData !== 'undefined' && corps instanceof FormData
  const entetes = {
    ...(corps !== undefined && !estFormulaire ? { 'Content-Type': 'application/json' } : {}),
    ...(jetonAcces ? { Authorization: `Bearer ${jetonAcces}` } : {}),
  }
  let reponse
  try {
    reponse = await fetch(API_URL + chemin, {
      method: methode,
      headers: entetes,
      body: corps === undefined ? undefined : estFormulaire ? corps : JSON.stringify(corps),
    })
  } catch {
    throw new ErreurApi(`Serveur injoignable (${API_URL}). Vérifiez l'IP dans src/config.js, le Wi-Fi et le pare-feu.`, 0)
  }
  if (reponse.status === 401 && reessayer && !SANS_RENOUVELLEMENT.includes(chemin)) {
    await renouveler()
    return requete(chemin, { methode, corps, reessayer: false })
  }
  if (!reponse.ok) {
    const donnees = await reponse.json().catch(() => ({}))
    const detail = donnees.detail
    const message = Array.isArray(detail)
      ? detail.map((d) => d.msg).join(' ')
      : typeof detail === 'string' ? detail : 'Une erreur est survenue. Réessayez.'
    throw new ErreurApi(message, reponse.status)
  }
  return reponse.status === 204 ? null : reponse.json()
}
