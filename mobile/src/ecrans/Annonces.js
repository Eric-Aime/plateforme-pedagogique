import { useEffect, useState } from 'react'
import { Image, ScrollView, StyleSheet, View } from 'react-native'
import { requete } from '../api'
import { Bouton, Carte, Champ, Erreur, Puce, T } from '../composants'
import { envoyerFichierAnnonce, choisirImage } from '../medias'
import { couleurs as c, polices } from '../theme'

const TOUTES = 'TOUTES'
const ZERO = '00000000-0000-0000-0000-000000000000'

// Annonce officielle pour une promotion ou pour tous les étudiants, avec une photo facultative (RG12)
export default function Annonces() {
  const [promotions, setPromotions] = useState([])
  const [titre, setTitre] = useState('')
  const [message, setMessage] = useState('')
  const [cibleId, setCibleId] = useState('')
  const [image, setImage] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')

  useEffect(() => {
    requete('/administration/structure')
      .then((structure) => setPromotions(structure.flatMap((p) =>
        p.promotions.map((x) => ({ id: x.id, label: `${p.code} · ${x.niveau} · ${x.annee_academique}` }))
      )))
      .catch((e) => setErreur(e.message))
  }, [])

  async function choisir() {
    setErreur('')
    try {
      const choisie = await choisirImage()
      if (choisie) setImage(choisie)
    } catch (e) {
      setErreur(e.message)
    }
  }

  async function publier() {
    setErreur('')
    setSucces('')
    if (!titre.trim() || !cibleId) {
      setErreur('Indiquez un titre et les destinataires.')
      return
    }
    const toutes = cibleId === TOUTES
    setOccupe(true)
    try {
      // 1. brouillon, 2. photo jointe, 3. publication : une étape à la fois
      const annonce = await requete('/publications', {
        methode: 'POST',
        corps: {
          type: 'ANNONCE',
          titre: titre.trim(),
          description: message || null,
          cible_type: toutes ? 'TOUS' : 'PROMOTION',
          cible_id: toutes ? ZERO : cibleId,
          publier: false,
        },
      })
      if (image) await envoyerFichierAnnonce(annonce.id, image)
      await requete(`/publications/${annonce.id}/publier`, { methode: 'POST' })
      setSucces(`Annonce « ${annonce.titre} » publiée ${toutes ? 'pour tous les étudiants' : 'pour la promotion choisie'}.`)
      setTitre('')
      setMessage('')
      setImage(null)
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.sable }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <Carte>
        <T style={estilos.titre}>Nouvelle annonce officielle</T>
        <Champ label="Titre" value={titre} onChangeText={setTitre} />
        <Champ label="Message" value={message} onChangeText={setMessage} multiline />
        <T style={estilos.label}>Destinataires</T>
        <View style={estilos.puces}>
          <Puce texte="Toutes les promotions" actif={cibleId === TOUTES} onPress={() => setCibleId(TOUTES)} />
          {promotions.map((p) => (
            <Puce key={p.id} texte={p.label} actif={cibleId === p.id} onPress={() => setCibleId(p.id)} />
          ))}
        </View>
      </Carte>

      <Carte>
        <T style={estilos.titre}>Photo jointe (facultatif)</T>
        {image ? <Image source={{ uri: image.uri }} style={estilos.apercu} resizeMode="cover" accessibilityLabel="Aperçu de la photo" /> : null}
        <Bouton titre={image ? 'Changer la photo' : 'Choisir une photo'} variante="secondaire" onPress={choisir} />
      </Carte>

      <Erreur texte={erreur} />
      {succes ? <T style={estilos.succes}>{succes}</T> : null}
      <Bouton titre={occupe ? 'Publication…' : "Publier l'annonce"} onPress={publier} desactive={occupe} />
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  titre: { fontFamily: polices.bold, fontSize: 16, color: c.encre, marginBottom: 8 },
  label: { fontFamily: polices.semi, fontSize: 13, color: c.discret, marginBottom: 6 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  apercu: { width: '100%', height: 180, borderRadius: 10, marginBottom: 10, backgroundColor: '#E5E7EB' },
  succes: { color: c.okTexte, marginVertical: 8 },
})
