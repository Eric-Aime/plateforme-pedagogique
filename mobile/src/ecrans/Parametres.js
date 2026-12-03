import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { requete } from '../api'
import { Bouton, Carte, Champ, Erreur, Succes, T } from '../composants'
import { couleurs as c, polices } from '../theme'

// Paramètres de la plateforme, réservés à l'administrateur
export default function Parametres() {
  const [initiaux, setInitiaux] = useState({})
  const [valeurs, setValeurs] = useState({})
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [occupe, setOccupe] = useState(false)

  useEffect(() => {
    requete('/administration/parametres')
      .then((r) => {
        setInitiaux(r.reglages)
        setValeurs(Object.fromEntries(Object.entries(r.reglages).map(([cle, valeur]) => [cle, String(valeur)])))
      })
      .catch((e) => setErreur(e.message))
  }, [])

  async function enregistrer() {
    setErreur('')
    setSucces('')
    const modifies = {}
    Object.entries(valeurs).forEach(([cle, valeur]) => {
      if (valeur !== String(initiaux[cle])) modifies[cle] = /^\d+$/.test(valeur) ? Number(valeur) : valeur
    })
    if (Object.keys(modifies).length === 0) {
      setSucces('Aucune modification à enregistrer.')
      return
    }
    setOccupe(true)
    try {
      const r = await requete('/administration/parametres', { methode: 'PUT', corps: modifies })
      setInitiaux(r.reglages)
      setSucces('Paramètres enregistrés.')
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.sable }} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
      <Carte>
        <T style={estilos.titre}>Paramètres de la plateforme</T>
        <T style={estilos.discret}>Les règles de sécurité (durée des sessions, blocage après échecs) ne sont pas modifiables.</T>
        {Object.keys(valeurs).map((cle) => (
          <Champ key={cle} label={cle.replace(/_/g, ' ')} value={valeurs[cle]} onChangeText={(v) => setValeurs({ ...valeurs, [cle]: v })} />
        ))}
      </Carte>
      <Erreur texte={erreur} />
      <Succes texte={succes} />
      <Bouton titre={occupe ? 'Enregistrement…' : 'Enregistrer'} onPress={enregistrer} desactive={occupe} />
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  titre: { fontFamily: polices.bold, fontSize: 16, color: c.encre, marginBottom: 6 },
  discret: { fontSize: 13, color: c.discret, marginBottom: 10 },
})
