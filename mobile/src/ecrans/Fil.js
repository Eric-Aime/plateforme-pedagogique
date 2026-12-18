import { useCallback, useEffect, useState } from 'react'
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { Badge, Bouton, Carte, Erreur, Point, Puce, T, formatDate } from '../composants'
import { fichierLocal, ouvrirFichier, telechargerFichier } from '../fichiers'
import ApercuImage from '../ApercuImage'
import RemiseDevoir from '../RemiseDevoir'
import { CLES, lire } from '../stockage'
import { enregistrerEtat, synchroniser } from '../sync'
import { lirePublication, lirePublications } from '../base'
import { couleurs as c } from '../theme'

const typeLibelle = { COURS: 'Cours PDF', DEVOIR: 'Devoir', VIDEO: 'Vidéo', DOCUMENT: 'Document', ANNONCE: 'Annonce urgente' }
const typeTon = { COURS: 'neutre', DEVOIR: 'dev', VIDEO: 'plan', DOCUMENT: 'neutre', ANNONCE: 'urg' }
const filtres = {
  Tous: () => true,
  'Non lues': (p) => p.statut_reception !== 'LU',
  Cours: (p) => p.type === 'COURS',
  Devoirs: (p) => p.type === 'DEVOIR',
  Annonces: (p) => p.type === 'ANNONCE',
}

export default function Fil({ navigation }) {
  const [pubs, setPubs] = useState([])
  const [filtre, setFiltre] = useState('Tous')
  const [occupe, setOccupe] = useState(false)
  const [message, setMessage] = useState('')

  const charger = useCallback(async () => setPubs(await lirePublications()), [])
  useFocusEffect(useCallback(() => { charger() }, [charger]))

  async function actualiser() {
    setOccupe(true)
    setMessage('')
    try {
      await synchroniser()
    } catch {
      setMessage('Hors connexion : affichage des données déjà reçues.')
    } finally {
      await charger()
      setOccupe(false)
    }
  }

  const liste = pubs
    .filter(filtres[filtre])
    .sort((a, b) => new Date(b.date_publication) - new Date(a.date_publication))

  return (
    <View style={{ flex: 1, backgroundColor: c.sable }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}>
        {Object.keys(filtres).map((nom) => (
          <Puce key={nom} texte={nom} actif={filtre === nom} onPress={() => setFiltre(nom)} />
        ))}
      </ScrollView>
      <View style={{ paddingHorizontal: 16 }}><Erreur texte={message} /></View>
      <FlatList
        data={liste}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={occupe} onRefresh={actualiser} />}
        ListEmptyComponent={<T style={{ textAlign: 'center', color: c.discret, marginTop: 32 }}>Aucune publication. Tirez pour synchroniser.</T>}
        renderItem={({ item }) => (
          <Carte style={{ padding: 12 }}>
            <Pressable onPress={() => navigation.navigate('DetailPublication', { id: item.id })} accessibilityRole="button">
              <View style={estilos.ligne}>
                <Badge texte={typeLibelle[item.type]} ton={typeTon[item.type]} />
                {item.statut_reception !== 'LU' ? <Point /> : null}
              </View>
              <T style={estilos.titre}>{item.titre}</T>
              <T style={estilos.discret}>{formatDate(item.date_publication)}</T>
              {item.type === 'DEVOIR' && item.date_limite ? <T style={estilos.discret}>Date limite : {formatDate(item.date_limite)}</T> : null}
            </Pressable>
          </Carte>
        )}
      />
    </View>
  )
}

export function DetailPublication({ route }) {
  const { id } = route.params
  const [pub, setPub] = useState(null)
  const [locaux, setLocaux] = useState({})
  const [occupe, setOccupe] = useState('')
  const [erreur, setErreur] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    (async () => {
      const p = await lirePublication(id)
      setPub(p)
      if (p && p.statut_reception !== 'LU') {
        await enregistrerEtat(id, 'LU')  // accusé de lecture, même hors connexion
        setPub({ ...p, statut_reception: 'LU' })
      }
      const etats = {}
      for (const f of p ? p.fichiers : []) etats[f.id] = await fichierLocal(f.id)
      setLocaux(etats)
    })()
  }, [id])

  async function telecharger(fichier) {
    setErreur('')
    setOccupe(fichier.id)
    try {
      const uri = await telechargerFichier(pub.id, fichier)
      setLocaux((l) => ({ ...l, [fichier.id]: uri }))
      setMessage(`« ${fichier.nom} » est disponible hors ligne.`)
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe('')
    }
  }

  if (!pub) {
    return <T style={{ padding: 16, color: c.discret }}>Publication introuvable. Synchronisez d'abord depuis la page Publications.</T>
  }

  if (pub.type === 'ANNONCE') {
    return (
      <ScrollView style={{ backgroundColor: c.sable }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        <Carte>
          <Badge texte="Annonce officielle" ton="neutre" />
          <T style={estilos.titreGrand}>{pub.titre}</T>
          <T style={estilos.discret}>Publiée le {formatDate(pub.date_publication)}</T>
          {pub.description ? <T style={estilos.texte}>{pub.description}</T> : null}
        </Carte>
        {pub.fichiers.map((f) => <ApercuImage key={f.id} publicationId={pub.id} fichier={f} />)}
        <T style={estilos.discret}>{pub.statut_reception === 'LU' ? 'Lue.' : 'Non lue.'}</T>
      </ScrollView>
    )
  }

  return (
    <ScrollView style={{ backgroundColor: c.sable }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <Carte>
        <Badge texte={typeLibelle[pub.type]} ton={typeTon[pub.type]} />
        <T style={estilos.titreGrand}>{pub.titre}</T>
        <T style={estilos.discret}>Publiée le {formatDate(pub.date_publication)}{pub.version > 1 ? ` · version ${pub.version}` : ''}</T>
        {pub.date_limite ? <T style={estilos.gras}>Date limite : {formatDate(pub.date_limite)}</T> : null}
        {pub.description ? <T style={estilos.texte}>{pub.description}</T> : null}
      </Carte>
      {pub.type === 'DEVOIR' ? <RemiseDevoir publicationId={pub.id} dateLimite={pub.date_limite} /> : null}
      <Erreur texte={erreur} />
      {message ? <T style={{ color: c.okTexte, marginBottom: 8 }}>{message}</T> : null}
      {pub.fichiers.map((f) => (
        <Carte key={f.id}>
          {/\.(jpg|png)$/i.test(f.nom) ? <ApercuImage publicationId={pub.id} fichier={f} /> : null}
          <T style={estilos.gras}>{f.nom}</T>
          <T style={estilos.discret}>{(f.taille_octets / 1048576).toFixed(1)} Mo · empreinte vérifiée</T>
          {locaux[f.id] ? (
            <>
              <Badge texte="Hors ligne · vérifié" ton="ok" />
              <Bouton titre="Ouvrir" variante="secondaire" onPress={() => ouvrirFichier(locaux[f.id])} />
            </>
          ) : (
            <Bouton titre={occupe === f.id ? 'Téléchargement…' : 'Télécharger'} onPress={() => telecharger(f)} desactive={Boolean(occupe)} />
          )}
        </Carte>
      ))}
      <T style={estilos.discret}>{pub.statut_reception === 'LU' ? "Lu. L'accusé de lecture est envoyé dès le retour du réseau." : 'Non lu.'}</T>
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  titre: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: c.encre, marginBottom: 2 },
  titreGrand: { fontFamily: 'Inter_700Bold', fontSize: 19, color: c.encre },
  texte: { fontSize: 15, color: c.texte, lineHeight: 22 },
  gras: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: c.encre },
  discret: { fontSize: 13, color: c.discret, marginTop: 2 },
})
