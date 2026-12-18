import { useEffect, useState } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import { Carte, Erreur, T, formatDate } from './composants'
import { requete } from './api'
import { couleurs as c } from './theme'

// Devoir : l'étudiant rend son fichier ; l'enseignant voit la liste des remises.
// Le bloc choisit la vue selon le compte connecté (la liste des remises est refusée aux étudiants).
export default function RemiseDevoir({ publicationId, dateLimite }) {
  const [vue, setVue] = useState('chargement') // chargement | enseignant | etudiant | aucune
  const [liste, setListe] = useState([])
  const [maRemise, setMaRemise] = useState(null)
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')
  const [occupe, setOccupe] = useState(false)
  const depassee = Boolean(dateLimite) && new Date(dateLimite) < new Date()

  useEffect(() => {
    let actif = true
    requete(`/publications/${publicationId}/remises`)
      .then((l) => {
        if (actif) {
          setListe(l)
          setVue('enseignant')
        }
      })
      .catch(() =>
        requete(`/publications/${publicationId}/remise/mienne`)
          .then((r) => {
            if (actif) {
              setMaRemise(r)
              setVue('etudiant')
            }
          })
          .catch(() => {
            if (actif) setVue('aucune')
          }),
      )
    return () => {
      actif = false
    }
  }, [publicationId])

  async function rendre() {
    setErreur('')
    setMessage('')
    setOccupe(true)
    try {
      const resultat = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true, type: '*/*' })
      if (resultat.canceled) return
      const fichier = resultat.assets[0]
      const formulaire = new FormData()
      formulaire.append('fichier', { uri: fichier.uri, name: fichier.name, type: fichier.mimeType || 'application/octet-stream' })
      const reponse = await requete(`/publications/${publicationId}/remise`, { methode: 'POST', corps: formulaire })
      setMaRemise(reponse)
      setMessage('Devoir rendu.')
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  if (vue === 'chargement' || vue === 'aucune') return null

  if (vue === 'enseignant') {
    return (
      <Carte>
        <T style={estilos.titre}>Remises ({liste.length})</T>
        {liste.length === 0 ? <T style={estilos.discret}>Aucune remise pour l'instant.</T> : null}
        {liste.map((r) => (
          <T key={r.id} style={estilos.ligne}>
            {r.etudiant}
            {r.numero ? ` · ${r.numero}` : ''} · {formatDate(r.date_depot)}
          </T>
        ))}
      </Carte>
    )
  }

  return (
    <Carte>
      <T style={estilos.titre}>Mon devoir</T>
      {maRemise ? (
        <T style={estilos.texte}>Rendu le {formatDate(maRemise.date_depot)} : {maRemise.nom}</T>
      ) : (
        <T style={estilos.discret}>Pas encore rendu.</T>
      )}
      <Erreur texte={erreur} />
      {message ? <T style={{ color: c.okTexte }}>{message}</T> : null}
      {depassee ? (
        <T style={estilos.discret}>La date limite de remise est dépassée.</T>
      ) : (
        <Pressable onPress={rendre} disabled={occupe} style={[estilos.bouton, occupe ? { opacity: 0.6 } : null]}>
          <T style={estilos.boutonTexte}>{maRemise ? 'Remplacer mon devoir' : 'Rendre mon devoir'}</T>
        </Pressable>
      )}
    </Carte>
  )
}

const estilos = StyleSheet.create({
  titre: { fontWeight: '700', fontSize: 16, color: c.encre, marginBottom: 6 },
  texte: { fontSize: 14, color: c.encre, marginBottom: 6 },
  ligne: { fontSize: 13, color: c.encre, marginBottom: 4 },
  discret: { fontSize: 13, color: '#64748B', marginBottom: 6 },
  bouton: { backgroundColor: c.teal, paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  boutonTexte: { color: '#FFFFFF', fontWeight: '700' },
})
