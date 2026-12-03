import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import * as DocumentPicker from 'expo-document-picker'
import { useAuth } from '../AuthContext'
import { requete } from '../api'
import { Bouton, Carte, Champ, Erreur, Puce, Segment, Succes, T } from '../composants'
import { couleurs as c } from '../theme'

const types = { Cours: 'COURS', Vidéo: 'VIDEO', Devoir: 'DEVOIR', Document: 'DOCUMENT' }

export default function Publier() {
  const { session } = useAuth()
  const [type, setType] = useState('Cours')
  const [titre, setTitre] = useState('')
  const [description, setDescription] = useState('')
  const [matiereId, setMatiereId] = useState(session.matieres[0]?.id ?? '')
  const [limite, setLimite] = useState('')
  const [cibleId, setCibleId] = useState('')
  const [fichiers, setFichiers] = useState([])
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [occupe, setOccupe] = useState(false)

  // Les cibles proposées ici sont les promotions (cibles par promotion)
  const cibles = session.cibles.promotions

  async function choisirFichiers() {
    const resultat = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*' })
    if (!resultat.canceled) setFichiers(resultat.assets)
  }

  async function publier() {
    setErreur('')
    setSucces('')
    setOccupe(true)
    let publication = null
    try {
      publication = await requete('/publications', {
        methode: 'POST',
        corps: {
          type: types[type],
          titre,
          description: description || null,
          matiere_id: matiereId,
          date_limite: type === 'Devoir' && limite ? new Date(limite).toISOString() : null,
          cible_type: 'PROMOTION',
          cible_id: cibleId,
          publier: false,
        },
      })
      for (const fichier of fichiers) {
        const formulaire = new FormData()
        formulaire.append('fichier', { uri: fichier.uri, name: fichier.name, type: fichier.mimeType || 'application/octet-stream' })
        await requete(`/publications/${publication.id}/fichiers`, { methode: 'POST', corps: formulaire })
      }
      await requete(`/publications/${publication.id}/publier`, { methode: 'POST' })
      setSucces(`« ${titre} » est publiée.`)
      setTitre('')
      setDescription('')
      setFichiers([])
    } catch (e) {
      setErreur(publication ? `Brouillon enregistré, mais : ${e.message}` : e.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <ScrollView style={{ backgroundColor: c.sable }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <Carte>
        <Segment options={Object.keys(types)} valeur={type} onChange={setType} />
        <Champ label="Titre" value={titre} onChangeText={setTitre} />
        <Champ label="Description" value={description} onChangeText={setDescription} multiline />
        <T style={estilos.label}>Matière</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {session.matieres.map((m) => <Puce key={m.id} texte={m.nom} actif={matiereId === m.id} onPress={() => setMatiereId(m.id)} />)}
        </ScrollView>
        {type === 'Devoir' && <Champ label="Date limite (AAAA-MM-JJTHH:MM)" value={limite} onChangeText={setLimite} placeholder="2026-11-21T23:59" />}
        <T style={estilos.label}>Cible</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {cibles.map((x) => <Puce key={x.id} texte={x.label} actif={cibleId === x.id} onPress={() => setCibleId(x.id)} />)}
        </ScrollView>
        <Bouton titre="Choisir des fichiers" variante="secondaire" onPress={choisirFichiers} />
        {fichiers.map((f) => <T key={f.uri} style={estilos.discret}>{f.name}</T>)}
      </Carte>
      <Erreur texte={erreur} />
      <Succes texte={succes} />
      <Bouton titre={occupe ? 'Publication…' : 'Publier'} onPress={publier} desactive={occupe || !titre || !cibleId} />
      <T style={[estilos.discret, { textAlign: 'center', marginTop: 10 }]}>Publication, réceptions et notifications en une seule opération.</T>
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  label: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: c.encre },
  discret: { fontSize: 13, color: c.discret },
})
