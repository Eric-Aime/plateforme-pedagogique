import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useAuth } from '../AuthContext'
import { requete } from '../api'
import { Bouton, Carte, Champ, Erreur, Puce, Succes, T } from '../composants'
import { couleurs as c, polices } from '../theme'

// Planifier un cours virtuel : la salle s'ouvre au démarrage, les étudiants de la promotion sont prévenus
export default function Planifier() {
  const { session } = useAuth()
  const matieres = session.matieres || []
  const promotions = session.cibles?.promotions || []
  const [titre, setTitre] = useState('')
  const [matiereId, setMatiereId] = useState('')
  const [cibleId, setCibleId] = useState('')
  const [date, setDate] = useState('')
  const [heure, setHeure] = useState('')
  const [duree, setDuree] = useState('60')
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [occupe, setOccupe] = useState(false)

  async function planifier() {
    setErreur('')
    setSucces('')
    if (!titre.trim() || !matiereId || !cibleId) {
      setErreur('Indiquez le titre, la matière et la promotion.')
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(heure)) {
      setErreur('Date au format AAAA-MM-JJ et heure au format HH:MM.')
      return
    }
    const debut = new Date(`${date}T${heure}:00`)
    if (Number.isNaN(debut.getTime())) {
      setErreur("Cette date n'existe pas.")
      return
    }
    const fin = new Date(debut.getTime() + (Number(duree) || 60) * 60000)
    const nom = titre.trim()
    setOccupe(true)
    try {
      await requete('/cours-virtuels', {
        methode: 'POST',
        corps: {
          titre: nom,
          matiere_id: matiereId,
          debut: debut.toISOString(),
          fin_prevue: fin.toISOString(),
          cible_type: 'PROMOTION',
          cible_id: cibleId,
          notifier: true,
        },
      })
      setSucces(`« ${nom} » est planifié. La salle s'ouvrira au démarrage.`)
      setTitre('')
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.sable }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <Carte>
        <T style={estilos.titre}>Planifier un cours virtuel</T>
        <Champ label="Titre du cours" value={titre} onChangeText={setTitre} />
        <T style={estilos.label}>Matière</T>
        <View style={estilos.puces}>
          {matieres.map((m) => <Puce key={m.id} texte={m.nom} actif={matiereId === m.id} onPress={() => setMatiereId(m.id)} />)}
        </View>
        <T style={estilos.label}>Promotion</T>
        <View style={estilos.puces}>
          {promotions.map((p) => <Puce key={p.id} texte={p.label} actif={cibleId === p.id} onPress={() => setCibleId(p.id)} />)}
        </View>
        <Champ label="Date (AAAA-MM-JJ)" value={date} onChangeText={setDate} placeholder="2026-12-01" />
        <Champ label="Heure de début (HH:MM)" value={heure} onChangeText={setHeure} placeholder="09:30" />
        <Champ label="Durée (minutes)" value={duree} onChangeText={setDuree} />
      </Carte>
      <Erreur texte={erreur} />
      <Succes texte={succes} />
      <Bouton titre={occupe ? 'Planification…' : 'Planifier la salle'} onPress={planifier} desactive={occupe} />
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  titre: { fontFamily: polices.bold, fontSize: 16, color: c.encre, marginBottom: 8 },
  label: { fontFamily: polices.semi, fontSize: 13, color: c.discret, marginBottom: 6 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
})
