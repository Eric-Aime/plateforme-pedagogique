import AsyncStorage from '@react-native-async-storage/async-storage'
import * as FileSystem from 'expo-file-system'
import { viderBase } from './base'

// Préférences et session : AsyncStorage.
// Les données (publications, cours, accusés, fichiers) sont dans la base SQLite (base.js).
export const CLES = {
  session: 'cache.session',
  wifiSeul: 'reglage.wifiSeul',
}

export async function lire(cle, defaut) {
  const valeur = await AsyncStorage.getItem(cle)
  return valeur ? JSON.parse(valeur) : defaut
}

export async function ecrire(cle, valeur) {
  await AsyncStorage.setItem(cle, JSON.stringify(valeur))
}

// Déconnexion : efface les données personnelles (base, fichiers téléchargés, session)
export async function viderCache() {
  await viderBase()
  await FileSystem.deleteAsync(FileSystem.documentDirectory + 'fichiers/', { idempotent: true })
  await AsyncStorage.removeItem(CLES.session)
}
