import ModifierProfil from './ModifierProfil'
import { useCallback, useState } from 'react'
import { Alert, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useAuth } from '../AuthContext'
import { requete } from '../api'
import { Badge, Bouton, Erreur, Succes, T, formatDate } from '../composants'
import { choisirImage, envoyerPhotoProfil, telechargerImage } from '../medias'
import { CLES, ecrire, lire } from '../stockage'
import { synchroniser } from '../sync'
import { couleurs as c, polices } from '../theme'

const libellesRole = { ETUDIANT: 'Étudiant', ENSEIGNANT: 'Enseignant', SCOLARITE: 'Scolarité', ADMIN: 'Administrateur' }

// Ligne de liste comme dans la maquette : libellé, sous-titre, chevron
function Ligne({ titre, sous, onPress, danger }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={estilos.ligne}>
      <View style={{ flex: 1 }}>
        <T style={[estilos.ligneTitre, danger && { color: c.rouge }]}>{titre}</T>
        {sous ? <T style={estilos.ligneSous}>{sous}</T> : null}
      </View>
      {!danger ? <T style={estilos.chevron}>›</T> : null}
    </Pressable>
  )
}

export default function Profil() {
  const { session, deconnecter } = useAuth()
  const [appareils, setAppareils] = useState([])
  const [historique, setHistorique] = useState([])
  const [source, setSource] = useState(null)
  const [wifiSeul, setWifiSeul] = useState(true)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const initiales = `${session.prenom?.[0] ?? ''}${session.nom?.[0] ?? ''}`.toUpperCase()
  const actifs = appareils.filter((a) => a.session_active)

  // La photo est téléchargée sur le téléphone à chaque retour sur l'écran : une photo changée sur le web apparaît
  const chargerPhoto = useCallback(() => {
    telechargerImage(`/profil/photo/${session.id}`, `photo-profil-${session.id}-${Date.now()}.jpg`)
      .then((uri) => setSource(uri ? { uri } : null))
      .catch(() => setSource(null))
  }, [session.id])

  useFocusEffect(useCallback(() => {
    requete('/appareils').then(setAppareils).catch(() => {})
    requete('/auth/historique-connexions?page=1&taille=10').then((r) => setHistorique(r.elements)).catch(() => {})
    lire(CLES.wifiSeul, true).then(setWifiSeul)
    chargerPhoto()
  }, [chargerPhoto]))

  async function changerPhoto() {
    setErreur('')
    setSucces('')
    try {
      const image = await choisirImage()
      if (!image) return
      await envoyerPhotoProfil(image)
      setSucces('Photo mise à jour.')
      chargerPhoto()
    } catch (e) {
      setErreur(e.message)
    }
  }

  function reglerTelechargements() {
    Alert.alert('Téléchargements', 'Quand télécharger les fichiers des publications ?', [
      { text: 'Wi-Fi uniquement', onPress: () => choisirWifi(true) },
      { text: 'Wi-Fi et données mobiles', onPress: () => choisirWifi(false) },
      { text: 'Annuler', style: 'cancel' },
    ])
  }

  async function choisirWifi(valeur) {
    await ecrire(CLES.wifiSeul, valeur)
    setWifiSeul(valeur)
    setSucces(valeur ? 'Téléchargements : Wi-Fi uniquement.' : 'Téléchargements : Wi-Fi et données mobiles.')
  }

  async function sync() {
    setErreur('')
    setSucces('')
    try {
      await synchroniser()
      setSucces('Synchronisation terminée.')
    } catch (e) {
      setErreur(e.message)
    }
  }

  async function revoquer(id) {
    setErreur('')
    try {
      await requete(`/appareils/${id}/revoquer`, { methode: 'POST' })
      setAppareils(await requete('/appareils'))
    } catch (e) {
      setErreur(e.message)
    }
  }

  return (
    <ScrollView style={{ backgroundColor: c.sable }} contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={estilos.entete}>
        {source ? (
          <Image source={source} onError={() => setSource(null)} style={estilos.avatar} accessibilityLabel="Photo de profil" />
        ) : (
          <View style={[estilos.avatar, estilos.avatarInitiales]}>
            <T style={estilos.initiales}>{initiales}</T>
          </View>
        )}
        <T style={estilos.nom}>{session.prenom} {session.nom}</T>
        <T style={estilos.sousNom}>{libellesRole[session.role]}{session.matricule ? ` · ${session.matricule}` : ''}</T>
      </View>

      <View style={estilos.carte}>
        <Ligne titre="Changer la photo" sous="Choisir dans la galerie du téléphone" onPress={changerPhoto} />
        <Ligne titre="Synchroniser maintenant" sous="Récupère les publications et les cours" onPress={sync} />
        <Ligne titre="Appareils connectés" sous={`${actifs.length} appareil(s) actuellement connecté(s)`} onPress={() => {}} />
        <Ligne
          titre="Téléchargements"
          sous={wifiSeul ? 'Wi-Fi uniquement' : 'Wi-Fi et données mobiles'}
          onPress={reglerTelechargements}
        />
        <Ligne titre="Se déconnecter" danger onPress={deconnecter} />
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <Erreur texte={erreur} />
        <Succes texte={succes} />
        <T style={estilos.section}>Appareils actuellement connectés</T>
        {actifs.map((a) => (
          <View key={a.id} style={estilos.appareil}>
            <View style={{ flex: 1 }}>
              <T style={estilos.ligneTitre}>{a.libelle || 'Appareil'} ({a.plateforme})</T>
              <T style={estilos.ligneSous}>Dernière connexion le {formatDate(a.enregistre_le)}</T>
            </View>
            <Bouton titre="Révoquer" variante="secondaire" onPress={() => revoquer(a.id)} />
          </View>
        ))}
        <T style={estilos.section}>Historique des connexions</T>
        {historique.map((e, i) => (
          <View key={`${e.date}-${i}`} style={estilos.appareil}>
            <View style={{ flex: 1 }}>
              <T style={estilos.ligneTitre}>{e.libelle || 'Appareil'} ({e.plateforme})</T>
              <T style={estilos.ligneSous}>{formatDate(e.date)}</T>
            </View>
          </View>
        ))}
      </View>
      <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
        <ModifierProfil />
      </View>
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  entete: { backgroundColor: c.encre, alignItems: 'center', paddingTop: 28, paddingBottom: 56 },
  avatar: { width: 104, height: 104, borderRadius: 52, borderWidth: 3, borderColor: c.blanc, backgroundColor: c.teal },
  avatarInitiales: { alignItems: 'center', justifyContent: 'center' },
  initiales: { fontFamily: polices.bold, fontSize: 34, color: c.blanc },
  nom: { fontFamily: polices.bold, fontSize: 20, color: c.blanc, marginTop: 12 },
  sousNom: { fontSize: 13, color: '#D5DCE6', marginTop: 2 },
  carte: { backgroundColor: c.blanc, borderWidth: 1, borderColor: c.bordure, borderRadius: 14, marginTop: -32, marginHorizontal: 16, overflow: 'hidden' },
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.bordure },
  ligneTitre: { fontFamily: polices.semi, fontSize: 15, color: c.encre },
  ligneSous: { fontSize: 13, color: c.discret, marginTop: 2 },
  chevron: { fontSize: 22, color: c.discret, marginLeft: 8 },
  section: { fontFamily: polices.bold, fontSize: 15, color: c.encre, marginTop: 18, marginBottom: 8 },
  appareil: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.blanc, borderWidth: 1, borderColor: c.bordure, borderRadius: 12, padding: 12, marginTop: 8 },
})
