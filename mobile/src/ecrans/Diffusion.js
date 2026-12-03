import { useCallback, useEffect, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { requete } from '../api'
import { Bouton, Carte, Erreur, T } from '../composants'
import { couleurs as c, polices } from '../theme'

// Suivi de diffusion : pour chaque publication, combien d'étudiants l'ont reçue et lue (UC13)
export default function Diffusion() {
  const [publications, setPublications] = useState([])
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)

  const charger = useCallback(async () => {
    setOccupe(true)
    setErreur('')
    try {
      setPublications(await requete('/diffusion/publications'))
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }, [])

  useEffect(() => {
    charger()
  }, [charger])

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.sable }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}
      data={publications}
      keyExtractor={(p) => p.publication_id}
      ListHeaderComponent={
        <View style={{ gap: 8 }}>
          <Erreur texte={erreur} />
          <Bouton titre={occupe ? 'Actualisation…' : 'Actualiser'} variante="secondaire" onPress={charger} desactive={occupe} />
        </View>
      }
      renderItem={({ item: p }) => (
        <Carte>
          <T style={estilos.titre}>{p.titre}</T>
          <T style={estilos.discret}>{p.statut === 'RETIRE' ? 'Retirée' : 'Publiée'} · {p.total} destinataire(s)</T>
          <View style={estilos.barre}>
            <View style={[estilos.remplissage, { width: `${p.taux_livraison}%` }]} />
          </View>
          <T style={estilos.discret}>Livrée : {p.livre} · Lue : {p.lu} · En attente : {p.envoye} · Taux : {p.taux_livraison} %</T>
        </Carte>
      )}
      ListEmptyComponent={occupe ? null : <T style={estilos.discret}>Aucune publication pour le moment.</T>}
    />
  )
}

const estilos = StyleSheet.create({
  titre: { fontFamily: polices.bold, fontSize: 15, color: c.encre, marginBottom: 4 },
  discret: { fontSize: 13, color: c.discret, marginTop: 4 },
  barre: { height: 8, backgroundColor: '#E5E7EB', borderRadius: 4, marginTop: 10, overflow: 'hidden' },
  remplissage: { height: 8, backgroundColor: c.teal, borderRadius: 4 },
})
