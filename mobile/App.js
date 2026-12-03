import { StatusBar } from 'expo-status-bar'
import { useFonts, Inter_400Regular, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { AuthProvider, useAuth } from './src/AuthContext'
import Racine from './src/navigation'
import { Chargement } from './src/composants'

function Contenu() {
  const { pret } = useAuth()
  return pret ? <Racine /> : <Chargement />
}

export default function App() {
  const [policesChargees] = useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_700Bold })
  if (!policesChargees) return <Chargement />
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Contenu />
      </AuthProvider>
    </SafeAreaProvider>
  )
}
