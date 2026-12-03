import { ScrollView, StyleSheet, View } from 'react-native'
import { Bouton, Carte, T } from '../composants'
import { couleurs as c, polices } from '../theme'

const textes = {
  ENSEIGNANT: { titre: 'Espace enseignant', sous: 'Publiez vos cours et devoirs pour vos matières, et planifiez vos cours virtuels.' },
  SCOLARITE: { titre: 'Espace scolarité', sous: 'Publiez les annonces officielles, avec une photo si nécessaire, et suivez les comptes des étudiants.' },
  ADMIN: { titre: 'Espace administration', sous: 'Publiez les annonces, suivez les comptes et gérez les paramètres de la plateforme.' },
}

export default function AccueilProfessionnel({ role, navigation }) {
  const texte = textes[role] ?? textes.ADMIN
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.sable }} contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Carte>
        <T style={estilos.titre}>{texte.titre}</T>
        <T style={estilos.sous}>{texte.sous}</T>
      </Carte>
      {role === 'ENSEIGNANT' ? (
        <View style={{ gap: 10 }}>
          <Bouton titre="Publier un contenu" onPress={() => navigation.navigate('Publier')} />
          <Bouton titre="Cours virtuels" variante="secondaire" onPress={() => navigation.navigate('Cours')} />
          <Bouton titre="Planifier un cours" variante="secondaire" onPress={() => navigation.navigate('Planifier')} />
          <Bouton titre="Suivi de diffusion" variante="secondaire" onPress={() => navigation.navigate('Diffusion')} />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Bouton titre="Publier une annonce" onPress={() => navigation.navigate('Annonces')} />
          <Bouton titre="Comptes des étudiants" variante="secondaire" onPress={() => navigation.navigate('Comptes')} />
          {role === 'ADMIN' ? (
            <Bouton titre="Paramètres de la plateforme" variante="secondaire" onPress={() => navigation.navigate('Paramètres')} />
          ) : null}
        </View>
      )}
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  titre: { fontFamily: polices.bold, fontSize: 18, color: c.encre, marginBottom: 4 },
  sous: { fontSize: 14, color: c.discret, lineHeight: 20 },
})
