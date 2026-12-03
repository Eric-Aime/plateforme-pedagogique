import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { effacerSession, jetonRafraichissementMemorise, memoriserSession, requete } from './api.js'

const ContexteAuth = createContext(null)

export function FournisseurAuth({ children }) {
  const [session, setSession] = useState(null)
  const [chargement, setChargement] = useState(true)
  const demarre = useRef(false)

  const chargerProfil = useCallback(() => requete('/auth/moi').then(setSession), [])

  const connecter = useCallback(async (email, motDePasse) => {
    const jetons = await requete('/auth/connexion', {
      method: 'POST',
      body: JSON.stringify({ email, mot_de_passe: motDePasse, plateforme: 'WEB', libelle: 'Navigateur web' }),
    })
    memoriserSession(jetons)
    await chargerProfil()
  }, [chargerProfil])

  const deconnecter = useCallback(() => {
    const jeton = jetonRafraichissementMemorise()
    if (jeton) {
      requete('/auth/deconnexion', { method: 'POST', body: JSON.stringify({ jeton_rafraichissement: jeton }) }, false).catch(() => {})
    }
    effacerSession()
    setSession(null)
  }, [])

  // Restauration de la session au chargement. Le garde évite le double appel du mode strict.
  useEffect(() => {
    if (demarre.current) return
    demarre.current = true
    const jeton = jetonRafraichissementMemorise()
    if (!jeton) {
      setChargement(false)
      return
    }
    requete('/auth/rafraichir', { method: 'POST', body: JSON.stringify({ jeton_rafraichissement: jeton }) }, false)
      .then((jetons) => {
        memoriserSession(jetons)
        return chargerProfil()
      })
      .catch(() => effacerSession())
      .finally(() => setChargement(false))
  }, [chargerProfil])

  // Une session expirée pendant l'utilisation renvoie vers la connexion
  useEffect(() => {
    const expiree = () => setSession(null)
    window.addEventListener('session-expiree', expiree)
    return () => window.removeEventListener('session-expiree', expiree)
  }, [])

  return (
    <ContexteAuth.Provider value={{ session, chargement, connecter, deconnecter, rafraichirProfil: chargerProfil }}>
      {children}
    </ContexteAuth.Provider>
  )
}

export function useAuth() {
  return useContext(ContexteAuth)
}
