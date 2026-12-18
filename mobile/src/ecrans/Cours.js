import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { WebView } from 'react-native-webview'
import { useFocusEffect } from '@react-navigation/native'
import { useAuth } from '../AuthContext'
import { requete } from '../api'
import { Badge, Bouton, Carte, Erreur, Puce, T, Titre, formatDate } from '../composants'
import { CLES, lire } from '../stockage'
import { synchroniser } from '../sync'
import { lireCours } from '../base'
import { couleurs as c } from '../theme'

const etiquettes = {
  PLANIFIEE: ['Planifiée', 'plan'],
  EN_COURS: ['En cours', 'ok'],
  TERMINEE: ['Terminée', 'neutre'],
  ANNULEE: ['Annulée', 'urg'],
}
const codes = { Tous: null, 'En cours': 'EN_COURS', 'À venir': 'PLANIFIEE', 'Terminés': 'TERMINEE', 'Annulés': 'ANNULEE' }

export default function Cours({ navigation }) {
  const { session } = useAuth()
  const [cours, setCours] = useState([])
  const [filtre, setFiltre] = useState('Tous')
  const [occupe, setOccupe] = useState(false)
  const [message, setMessage] = useState('')
  const enseignant = session.role === 'ENSEIGNANT'

  const charger = useCallback(async () => setCours(await lireCours()), [])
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

  async function action(chemin) {
    setMessage('')
    try {
      await requete(chemin, { methode: 'POST' })
      await actualiser()
    } catch (e) {
      setMessage(e.message)
    }
  }

  const liste = codes[filtre] ? cours.filter((x) => x.statut === codes[filtre]) : cours

  return (
    <View style={{ flex: 1, backgroundColor: c.sable }}>
      <Titre sous="Une salle n'est ouverte qu'une fois démarrée par l'enseignant." />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}>
        {Object.keys(codes).map((nom) => <Puce key={nom} texte={nom} actif={filtre === nom} onPress={() => setFiltre(nom)} />)}
      </ScrollView>
      <View style={{ paddingHorizontal: 16 }}><Erreur texte={message} /></View>
      <FlatList
        data={liste}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={occupe} onRefresh={actualiser} />}
        ListEmptyComponent={<T style={{ textAlign: 'center', color: c.discret, marginTop: 32 }}>Aucun cours. Tirez pour synchroniser.</T>}
        renderItem={({ item }) => (
          <Carte>
            <Badge texte={etiquettes[item.statut][0]} ton={etiquettes[item.statut][1]} />
            <T style={estilos.titre}>{item.titre}</T>
            <T style={estilos.discret}>{formatDate(item.debut_prevu)}</T>
            {!enseignant && item.statut === 'EN_COURS' && <Bouton titre="Rejoindre la salle" onPress={() => navigation.navigate('Salle', { id: item.id })} />}
            {!enseignant && item.statut === 'PLANIFIEE' && (
              <>
                <Bouton titre="Rejoindre la salle" variante="secondaire" desactive />
                <T style={estilos.discret}>Disponible au démarrage de la salle.</T>
              </>
            )}
            {enseignant && item.statut === 'PLANIFIEE' && <Bouton titre="Démarrer la salle" onPress={() => action(`/cours-virtuels/${item.id}/demarrer`)} />}
            {enseignant && item.statut === 'EN_COURS' && <Bouton titre="Entrer dans la salle" variante="secondaire" onPress={() => navigation.navigate('Salle', { id: item.id })} />}
            {enseignant && item.statut === 'EN_COURS' && <Bouton titre="Terminer le cours" variante="danger" onPress={() => action(`/cours-virtuels/${item.id}/terminer`)} />}
          </Carte>
        )}
        ListFooterComponent={<T style={estilos.discret}>La visioconférence nécessite une connexion.</T>}
      />
    </View>
  )
}

export function Salle({ route }) {
  const { id } = route.params
  const [salle, setSalle] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    let actif = true
    requete(`/cours-virtuels/${id}/rejoindre`, { methode: 'POST' })
      .then((donnees) => { if (actif) setSalle(donnees) })
      .catch((e) => { if (actif) setErreur(e.message) })
    return () => {
      actif = false
      requete(`/cours-virtuels/${id}/quitter`, { methode: 'POST' }).catch(() => {})
    }
  }, [id])

  if (erreur) return <T style={{ padding: 16, color: c.rouge }}>{erreur}</T>
  if (!salle) return <ActivityIndicator color="#0F766E" style={{ marginTop: 32 }} color={c.teal} size="large" />

  const adresse = salle.jeton ? `${salle.url}?jwt=${salle.jeton}` : salle.url
  return (
    <WebView
      source={{ uri: adresse }}
      javaScriptEnabled
      domStorageEnabled
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      style={{ flex: 1 }}
      startInLoadingState
    />
  )
}

const estilos = StyleSheet.create({
  titre: { fontFamily: 'Inter_600SemiBold', fontSize: 16, color: c.encre },
  discret: { fontSize: 13, color: c.discret },
})
