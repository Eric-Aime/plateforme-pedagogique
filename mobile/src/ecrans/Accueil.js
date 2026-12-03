import { useCallback, useState } from 'react'
import { Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useAuth } from '../AuthContext'
import { Badge, Bouton, Carte, Erreur, Point, T, formatDate } from '../composants'
import { CLES, lire } from '../stockage'
import { synchroniser } from '../sync'
import { lireCours, lireMeta, lirePublications } from '../base'
import AccueilProfessionnel from './AccueilProfessionnel'
import { couleurs as c, polices } from '../theme'

function heure(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function Accueil({ navigation }) {
  const { session } = useAuth()
  const [donnees, setDonnees] = useState({ pubs: [], cours: [], derniere: null })
  const [occupe, setOccupe] = useState(false)
  const [message, setMessage] = useState('')

  const charger = useCallback(async () => {
    setDonnees({
      pubs: await lirePublications(),
      cours: await lireCours(),
      derniere: await lireMeta('derniere', null),
    })
  }, [])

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

  if (session.role !== 'ETUDIANT') return <AccueilProfessionnel role={session.role} navigation={navigation} />

  const maintenant = Date.now()
  const devoir = donnees.pubs
    .filter((p) => p.type === 'DEVOIR' && p.date_limite && new Date(p.date_limite) > maintenant)
    .sort((a, b) => new Date(a.date_limite) - new Date(b.date_limite))[0]
  const coursProchain = donnees.cours
    .filter((x) => x.statut === 'EN_COURS' || x.statut === 'PLANIFIEE')
    .sort((a, b) => new Date(a.debut_prevu) - new Date(b.debut_prevu))[0]
  const annonce = donnees.pubs.find((p) => p.type === 'ANNONCE' && p.statut_reception !== 'LU')
  const enseignant = session.role === 'ENSEIGNANT'

  return (
    <View style={{ flex: 1, backgroundColor: c.sable }}>
      <View style={estilos.bandeau}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <T style={estilos.titre}>On va tous réussir.</T>
          <T style={estilos.texteBandeau}>Vos cours et devoirs arrivent jusqu'à vous, même avec une connexion faible.</T>
        </View>
        <Image source={require('../../assets/photo-accueil.png')} style={estilos.photo} resizeMode="contain" accessibilityLabel="Illustration" />
      </View>
      <ScrollView
        refreshControl={<RefreshControl refreshing={occupe} onRefresh={actualiser} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
      >
        <View style={estilos.ligneSync}>
          <Badge texte={donnees.derniere ? `Synchro ${heure(donnees.derniere)}` : 'Pas encore synchronisé'} ton="sync" />
        </View>
        <T style={estilos.section}>Aujourd'hui</T>
        {enseignant ? (
          <Carte>
            <Badge texte="Enseignant" ton="plan" />
            <T>{donnees.pubs.length} publication(s)</T>
            <T style={estilos.discret}>{donnees.cours.filter((x) => x.statut === 'PLANIFIEE').length} cours planifié(s)</T>
          </Carte>
        ) : (
          <>
            <Carte>
              <Badge texte="Devoir" ton="dev" />
              {devoir ? (
                <>
                  <T style={estilos.titreCarte}>{devoir.titre}</T>
                  <T style={estilos.discret}>Date limite : {formatDate(devoir.date_limite)}</T>
                </>
              ) : <T style={estilos.discret}>Aucun devoir à rendre.</T>}
            </Carte>
            <Carte>
              <Badge texte="Cours virtuel" ton="plan" />
              {coursProchain ? (
                <>
                  <T style={estilos.titreCarte}>{coursProchain.titre}</T>
                  <T style={estilos.discret}>{formatDate(coursProchain.debut_prevu)} · {coursProchain.statut === 'EN_COURS' ? 'en cours' : 'planifié'}</T>
                </>
              ) : <T style={estilos.discret}>Aucun cours prévu.</T>}
            </Carte>
            <Carte>
              <View style={estilos.ligne}>
                <Badge texte="Annonce urgente" ton="urg" />
                {annonce ? <Point /> : null}
              </View>
              <T style={estilos.discret}>{annonce ? annonce.titre : 'Aucune annonce non lue.'}</T>
            </Carte>
          </>
        )}
        <Erreur texte={message} />
        <Bouton titre={occupe ? 'Synchronisation…' : 'Synchroniser maintenant'} variante="secondaire" onPress={actualiser} desactive={occupe} />
      </ScrollView>
    </View>
  )
}

const estilos = StyleSheet.create({
  bandeau: { flexDirection: 'row', alignItems: 'flex-end', backgroundColor: c.blanc, borderBottomWidth: 1, borderBottomColor: c.bordure, paddingTop: 18, paddingHorizontal: 16, height: 230, overflow: 'hidden' },
  titre: { fontFamily: polices.bold, fontSize: 26, lineHeight: 29, color: c.encre, marginBottom: 8 },
  texteBandeau: { fontSize: 13, lineHeight: 19, color: c.texte, maxWidth: 200 },
  photo: { height: 200, width: 63 },
  ligneSync: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 4 },
  section: { fontFamily: polices.semi, fontSize: 15, color: c.discret, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  titreCarte: { fontFamily: polices.semi, fontSize: 15, color: c.encre },
  discret: { fontSize: 13, color: c.discret },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
})
