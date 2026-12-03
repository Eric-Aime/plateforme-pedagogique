import { useCallback, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { requete } from '../api'
import { Barre, Badge, Carte, Erreur, T, Titre } from '../composants'

export default function Groupe() {
  const [g, setG] = useState(null)
  const [erreur, setErreur] = useState('')

  useFocusEffect(useCallback(() => {
    requete('/diffusion/mon-groupe').then(setG).catch((e) => setErreur(e.message))
  }, []))

  const pct = (x) => (g && g.effectif ? Math.round((100 * x) / g.effectif) : 0)

  return (
    <ScrollView style={{ backgroundColor: '#F7F5F0' }} contentContainerStyle={{ paddingBottom: 24 }}>
      <Titre texte="Indicateurs du délégué" sous="Agrégés uniquement : aucun nom n'est affiché (RG30)." />
      <Erreur texte={erreur} />
      {g && (
        <View style={{ paddingHorizontal: 16 }}>
          <Carte>
            <Badge texte="Dernière publication" ton="dev" />
            {g.derniere_publication ? (
              <>
                <T>{g.derniere_publication.titre}</T>
                <T>Livré ou lu : {g.derniere_publication.livre_ou_lu} / {g.effectif} ({pct(g.derniere_publication.livre_ou_lu)} %)</T>
                <Barre valeur={pct(g.derniere_publication.livre_ou_lu)} />
                <T>Lu : {g.derniere_publication.lu} / {g.effectif} ({pct(g.derniere_publication.lu)} %)</T>
                <Barre valeur={pct(g.derniere_publication.lu)} />
              </>
            ) : <T>Aucune publication pour le moment.</T>}
          </Carte>
          <Carte>
            <Badge texte="Annonce urgente" ton="urg" />
            {g.annonce_urgente ? (
              <>
                <T>{g.annonce_urgente.titre}</T>
                <T>Lue : {g.annonce_urgente.lu} / {g.effectif} ({pct(g.annonce_urgente.lu)} %)</T>
                <Barre valeur={pct(g.annonce_urgente.lu)} />
              </>
            ) : <T>Aucune annonce.</T>}
          </Carte>
        </View>
      )}
    </ScrollView>
  )
}
