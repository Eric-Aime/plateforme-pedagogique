import { useEffect, useState } from 'react'
import { Image, StyleSheet } from 'react-native'
import { telechargerImage } from './medias'

// Aperçu d'une image jointe : téléchargée une fois sur le téléphone (lisible ensuite hors ligne)
export default function ApercuImage({ publicationId, fichier }) {
  const [uri, setUri] = useState(null)

  useEffect(() => {
    let actif = true
    telechargerImage(`/publications/${publicationId}/fichiers/${fichier.id}`, `apercu-${fichier.id}.jpg`, true)
      .then((chemin) => { if (actif) setUri(chemin) })
      .catch(() => {})
    return () => { actif = false }
  }, [publicationId, fichier.id])

  if (!uri) return null
  return <Image source={{ uri }} style={styles.image} resizeMode="cover" accessibilityLabel={fichier.nom} />
}

const styles = StyleSheet.create({
  image: { width: '100%', height: 220, borderRadius: 10, marginBottom: 10, backgroundColor: '#E5E7EB' },
})
