import * as FileSystem from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import * as Network from 'expo-network'
import { sha256 } from 'js-sha256'
import { toByteArray } from 'base64-js'
import { API_URL } from './config'
import { jetonFrais } from './api'
import { CLES, lire } from './stockage'
import {
  enregistrerFichierLocal, enregistrerProgression, fichierLocalUri, lireProgression, supprimerProgression,
} from './base'

const DOSSIER = FileSystem.documentDirectory + 'fichiers/'
// Multiple de 3 : la concaténation des morceaux encodés en base64 donne exactement le fichier
const TAILLE_MORCEAU = 3 * 1024 * 1024
// Au-delà, le fichier est téléchargé d'un seul bloc (vidéos) : voir DEPLOIEMENT / remarques du document
const TAILLE_MAX_MORCEAUX = 20 * 1024 * 1024
// Téléchargement automatique : seulement les fichiers de taille raisonnable
export const TAILLE_MAX_TELECHARGEMENT_AUTO = TAILLE_MAX_MORCEAUX
const TENTATIVES = 4

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const numeroMorceau = (i) => String(i).padStart(6, '0')

async function verifierWifi() {
  if (await lire(CLES.wifiSeul, true)) {
    const reseau = await Network.getNetworkStateAsync()
    if (reseau.type !== Network.NetworkStateType.WIFI) {
      throw new Error('Connectez-vous au Wi-Fi, ou autorisez les données mobiles dans Profil > Téléchargements.')
    }
  }
}

// Télécharge un morceau par plage d'octets (en-tête Range), avec plusieurs tentatives
async function telechargerMorceau(url, entetes, debut, fin, destination) {
  let derniereErreur = null
  for (let essai = 1; essai <= TENTATIVES; essai++) {
    try {
      const reponse = await FileSystem.downloadAsync(url, destination, {
        headers: { ...entetes, Range: `bytes=${debut}-${fin}` },
      })
      if (reponse.status !== 206) throw new Error('Le serveur ne prend pas en charge la reprise.')
      return
    } catch (e) {
      derniereErreur = e
      await FileSystem.deleteAsync(destination, { idempotent: true })
      await pause(1000 * essai * essai)
    }
  }
  throw derniereErreur
}

// Gros fichier : un seul bloc, avec plusieurs tentatives ; la taille reçue doit correspondre
async function telechargerEnUnBloc(url, entetes, fichier, destination) {
  let derniereErreur = null
  for (let essai = 1; essai <= TENTATIVES; essai++) {
    try {
      const reponse = await FileSystem.downloadAsync(url, destination, { headers: entetes })
      if (reponse.status !== 200) throw new Error('Téléchargement impossible.')
      const info = await FileSystem.getInfoAsync(destination)
      if (!info.exists || info.size !== fichier.taille_octets) throw new Error('Fichier incomplet : nouvel essai.')
      await enregistrerFichierLocal(fichier.id, destination)
      return destination
    } catch (e) {
      derniereErreur = e
      await FileSystem.deleteAsync(destination, { idempotent: true })
      await pause(1000 * essai * essai)
    }
  }
  throw derniereErreur
}

// Fichier par morceaux : chaque morceau est gardé sur disque, la reprise repart du dernier morceau complet
async function telechargerParMorceaux(url, entetes, fichier, destination) {
  const taille = fichier.taille_octets
  const total = Math.ceil(taille / TAILLE_MORCEAU)
  const dossier = `${DOSSIER}${fichier.id}.morceaux/`
  await FileSystem.makeDirectoryAsync(dossier, { intermediates: true }).catch(() => {})

  const progression = await lireProgression(fichier.id)
  let deja = progression && progression.total_morceaux === total ? progression.morceaux_faits : 0
  // Sécurité : la trace de progression n'est crue que si les morceaux déjà reçus existent vraiment sur le téléphone
  for (let i = 0; i < deja; i++) {
    const morceau = await FileSystem.getInfoAsync(`${dossier}${numeroMorceau(i)}`)
    if (!morceau.exists) {
      deja = 0
      break
    }
  }
  if (deja === 0) {
    await FileSystem.deleteAsync(dossier, { idempotent: true })
    await FileSystem.makeDirectoryAsync(dossier, { intermediates: true }).catch(() => {})
  }
  for (let i = deja; i < total; i++) {
    const debut = i * TAILLE_MORCEAU
    const fin = Math.min(debut + TAILLE_MORCEAU, taille) - 1
    await telechargerMorceau(url, entetes, debut, fin, `${dossier}${numeroMorceau(i)}`)
    await enregistrerProgression(fichier.id, {
      morceaux_faits: i + 1, total_morceaux: total, taille, empreinte: fichier.empreinte_sha256,
    })
  }

  // Vérification de l'empreinte, morceau par morceau : le fichier entier n'est jamais chargé d'un coup
  const empreinteCalculee = sha256.create()
  for (let i = 0; i < total; i++) {
    const base64 = await FileSystem.readAsStringAsync(`${dossier}${numeroMorceau(i)}`, { encoding: FileSystem.EncodingType.Base64 })
    empreinteCalculee.update(toByteArray(base64))
  }
  if (fichier.empreinte_sha256 && empreinteCalculee.hex() !== fichier.empreinte_sha256) {
    await FileSystem.deleteAsync(dossier, { idempotent: true })
    await supprimerProgression(fichier.id)
    throw new Error('Empreinte différente : fichier rejeté.')
  }

  // Assemblage : la concaténation des morceaux encodés en base64 donne le fichier exact
  let contenu = ''
  for (let i = 0; i < total; i++) {
    contenu += await FileSystem.readAsStringAsync(`${dossier}${numeroMorceau(i)}`, { encoding: FileSystem.EncodingType.Base64 })
  }
  await FileSystem.writeAsStringAsync(destination, contenu, { encoding: FileSystem.EncodingType.Base64 })
  await FileSystem.deleteAsync(dossier, { idempotent: true })
  await supprimerProgression(fichier.id)
  await enregistrerFichierLocal(fichier.id, destination)
  return destination
}

// Télécharge un fichier hors ligne, reprenable, vérifié par son empreinte SHA-256 (RG19, RG21, UC10)
export async function telechargerFichier(publicationId, fichier) {
  const dejaLa = await fichierLocal(fichier.id)
  if (dejaLa) return dejaLa
  await verifierWifi()
  const jeton = await jetonFrais()
  const url = `${API_URL}/publications/${publicationId}/fichiers/${fichier.id}`
  const entetes = { Authorization: `Bearer ${jeton}` }
  await FileSystem.makeDirectoryAsync(DOSSIER, { intermediates: true }).catch(() => {})
  const destination = `${DOSSIER}${fichier.id}-${fichier.nom}`
  if (!fichier.taille_octets || fichier.taille_octets > TAILLE_MAX_MORCEAUX) {
    return telechargerEnUnBloc(url, entetes, fichier, destination)
  }
  return telechargerParMorceaux(url, entetes, fichier, destination)
}

// Renvoie le chemin local si le fichier est déjà téléchargé et présent sur le téléphone
export async function fichierLocal(fichierId) {
  const uri = await fichierLocalUri(fichierId)
  if (!uri) return null
  const info = await FileSystem.getInfoAsync(uri)
  return info.exists ? uri : null
}

export async function ouvrirFichier(uri) {
  await Sharing.shareAsync(uri)
}
