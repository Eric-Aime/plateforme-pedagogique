import { Platform } from 'react-native'
import * as Notifications from 'expo-notifications'
import { requete } from './api'

// Affichage des notifications quand l'application est ouverte au premier plan
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

// Demande l'autorisation, récupère le jeton FCM du téléphone et l'envoie au serveur (RG23).
// En cas d'échec (autorisation refusée, Expo Go, hors connexion) l'application reste utilisable.
export async function enregistrerJetonPush() {
  try {
    if (Platform.OS !== 'android') return
    let { status } = await Notifications.getPermissionsAsync()
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status
    if (status !== 'granted') return
    const jeton = await Notifications.getDevicePushTokenAsync()
    await requete('/auth/appareils/push', {
      methode: 'POST',
      corps: { plateforme: 'ANDROID', libelle: 'Téléphone Android', token: jeton.data },
    })
  } catch {
    // pas de notifications pour cette session : sans gravité
  }
}
