import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { Pressable, ScrollView, StyleSheet } from 'react-native'
import { useAuth } from './AuthContext'
import { Connexion, Inscription, MotDePasseOublie } from './ecrans/Authentification'
import Accueil from './ecrans/Accueil'
import Annonces from './ecrans/Annonces'
import Comptes from './ecrans/Comptes'
import Parametres from './ecrans/Parametres'
import Diffusion from './ecrans/Diffusion'
import Planifier from './ecrans/Planifier'
import Fil, { DetailPublication } from './ecrans/Fil'
import Cours, { Salle } from './ecrans/Cours'
import Profil from './ecrans/Profil'
import Publier from './ecrans/Publier'
import { T } from './composants'
import { couleurs, polices } from './theme'

const Pile = createNativeStackNavigator()
const Onglets = createBottomTabNavigator()

const stylePile = { headerStyle: { backgroundColor: couleurs.encre }, headerTintColor: '#FFFFFF', headerTitleStyle: { fontFamily: polices.semi } }

// Barre du bas : défilement horizontal, trait teal en haut de l'onglet actif
function BarreOnglets({ state, descriptors, navigation }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={estilos.barre} contentContainerStyle={estilos.contenuBarre}>
      {state.routes.map((route, index) => {
        const actif = state.index === index
        const libelle = descriptors[route.key].options.title ?? route.name
        return (
          <Pressable
            key={route.key}
            onPress={() => navigation.navigate(route.name)}
            accessibilityRole="tab"
            accessibilityState={{ selected: actif }}
            style={[estilos.onglet, actif && estilos.ongletActif]}
          >
            <T style={[estilos.ongletTexte, actif && { color: couleurs.teal }]}>{libelle}</T>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

// Onglets selon le rôle, comme sur le web
function NavigationPrincipale() {
  const { session } = useAuth()
  const role = session.role
  const gestion = role === 'SCOLARITE' || role === 'ADMIN'
  return (
    <Onglets.Navigator tabBar={(props) => <BarreOnglets {...props} />} screenOptions={stylePile}>
      <Onglets.Screen name="Accueil" component={Accueil} options={{ title: 'Accueil' }} />
      {role === 'ETUDIANT' ? <Onglets.Screen name="Publications" component={Fil} options={{ title: 'Publications' }} /> : null}
      {role === 'ENSEIGNANT' ? <Onglets.Screen name="Publier" component={Publier} options={{ title: 'Publier' }} /> : null}
      {gestion ? <Onglets.Screen name="Annonces" component={Annonces} options={{ title: 'Annonces' }} /> : null}
      {gestion ? <Onglets.Screen name="Comptes" component={Comptes} options={{ title: 'Comptes' }} /> : null}
      {role === 'ADMIN' ? <Onglets.Screen name="Paramètres" component={Parametres} options={{ title: 'Paramètres' }} /> : null}
      {!gestion ? <Onglets.Screen name="Cours" component={Cours} options={{ title: 'Cours virtuels' }} /> : null}
      {role === 'ENSEIGNANT' ? <Onglets.Screen name="Planifier" component={Planifier} options={{ title: 'Planifier' }} /> : null}
      {role === 'ENSEIGNANT' ? <Onglets.Screen name="Diffusion" component={Diffusion} options={{ title: 'Diffusion' }} /> : null}
      <Onglets.Screen name="Profil" component={Profil} options={{ title: 'Profil' }} />
    </Onglets.Navigator>
  )
}

export default function Racine() {
  const { session } = useAuth()
  return (
    <NavigationContainer>
      {session ? (
        <Pile.Navigator screenOptions={stylePile}>
          <Pile.Screen name="Principal" component={NavigationPrincipale} options={{ headerShown: false }} />
          <Pile.Screen name="DetailPublication" component={DetailPublication} options={{ title: 'Publication' }} />
          <Pile.Screen name="Salle" component={Salle} options={{ title: 'Salle de cours' }} />
        </Pile.Navigator>
      ) : (
        <Pile.Navigator screenOptions={{ headerShown: false }}>
          <Pile.Screen name="Connexion" component={Connexion} />
          <Pile.Screen name="Inscription" component={Inscription} options={{ headerShown: true, title: 'Créer mon compte', ...stylePile }} />
          <Pile.Screen name="MotDePasseOublie" component={MotDePasseOublie} options={{ headerShown: true, title: 'Mot de passe oublié', ...stylePile }} />
        </Pile.Navigator>
      )}
    </NavigationContainer>
  )
}

const estilos = StyleSheet.create({
  barre: { flexGrow: 0, backgroundColor: couleurs.blanc, borderTopWidth: 1, borderTopColor: couleurs.bordure },
  contenuBarre: { minWidth: '100%', paddingBottom: 6 },
  onglet: { minWidth: 92, flex: 1, minHeight: 56, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderTopWidth: 3, borderTopColor: 'transparent' },
  ongletActif: { borderTopColor: couleurs.teal },
  ongletTexte: { fontFamily: polices.semi, fontSize: 12, color: couleurs.discret, textAlign: 'center' },
})
