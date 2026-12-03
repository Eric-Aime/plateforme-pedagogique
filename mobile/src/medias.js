import * as FileSystem from 'expo-file-system'
import * as ImagePicker from 'expo-image-picker'
import { API_URL } from './config'
import { jetonFrais } from './api'

// Ouvre la galerie du téléphone et renvoie l'image choisie (ou null si annulé)
export async function choisirImage() {
  const autorisation = await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!autorisation.granted) throw new Error("Autorisez l'accès aux photos pour choisir une image.")
  const resultat = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
  if (resultat.canceled) return null
  return resultat.assets[0]
}

// Télécharge une image protégée sur le téléphone et renvoie son chemin local (ou null)
export async function telechargerImage(chemin, nomLocal, reutiliser = false) {
  const destination = `${FileSystem.cacheDirectory}${nomLocal}`
  if (reutiliser) {
    const existante = await FileSystem.getInfoAsync(destination)
    if (existante.exists) return destination
  }
  const jeton = await jetonFrais()
  const reponse = await FileSystem.downloadAsync(`${API_URL}${chemin}`, destination, {
    headers: { Authorization: `Bearer ${jeton}` },
  })
  if (reponse.status !== 200) {
    await FileSystem.deleteAsync(destination, { idempotent: true })
    return null
  }
  return reponse.uri
}

// Le serveur n'accepte que JPG et PNG (RG11)
function nomAvecExtension(image, base) {
  const extension = (image.uri.split('.').pop() || '').toLowerCase()
  return `${base}.${extension === 'png' ? 'png' : 'jpg'}`
}

async function envoyer(chemin, image, base) {
  const jeton = await jetonFrais()
  const formulaire = new FormData()
  formulaire.append('fichier', {
    uri: image.uri,
    name: nomAvecExtension(image, base),
    type: image.mimeType || 'image/jpeg',
  })
  const reponse = await fetch(`${API_URL}${chemin}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${jeton}` },
    body: formulaire,
  })
  if (!reponse.ok) {
    const corps = await reponse.json().catch(() => ({}))
    throw new Error(corps.detail || `Envoi impossible (${reponse.status}).`)
  }
  return reponse.json()
}

export function envoyerPhotoProfil(image) {
  return envoyer('/profil/photo', image, 'photo')
}

export function envoyerFichierAnnonce(publicationId, image) {
  return envoyer(`/publications/${publicationId}/fichiers`, image, 'annonce')
}
