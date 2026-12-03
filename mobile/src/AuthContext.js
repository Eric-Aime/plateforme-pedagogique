import { createContext, useContext, useEffect, useState } from 'react'
import { effacer, jetonRafraichissementMemorise, memoriser, quandSessionExpire, requete } from './api'
import { synchroniser } from './sync'
import { enregistrerJetonPush } from './push'
import { CLES, ecrire, lire, viderCache } from './stockage'

const Contexte = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [pret, setPret] = useState(false)

  useEffect(() => {
    quandSessionExpire(() => setSession(null))
    restaurer()
  }, [])

  async function restaurer() {
    try {
      if (await jetonRafraichissementMemorise()) {
        const moi = await requete('/auth/moi')  // renouvelle la session si nécessaire
        await ecrire(CLES.session, moi)
        setSession(moi)
        synchroniser().catch(() => {})
        enregistrerJetonPush()
      }
    } catch (e) {
      if (e.statut === 401) {
        await effacer()  // session réellement expirée
        await viderCache()
      } else if (await jetonRafraichissementMemorise()) {
        setSession(await lire(CLES.session, null))  // hors connexion : on garde la session locale
      }
    } finally {
      setPret(true)
    }
  }

  async function connecter(email, motDePasse) {
    const jetons = await requete('/auth/connexion', {
      methode: 'POST',
      corps: { email, mot_de_passe: motDePasse, plateforme: 'ANDROID', libelle: 'Téléphone Android' },
    })
    await memoriser(jetons)
    const moi = await requete('/auth/moi')
    await ecrire(CLES.session, moi)
    setSession(moi)
    synchroniser().catch(() => {})
    enregistrerJetonPush()
  }

  async function deconnecter() {
    try {
      const jeton = await jetonRafraichissementMemorise()
      await synchroniser().catch(() => {})  // envoie les accusés en attente avant de partir
      if (jeton) await requete('/auth/deconnexion', { methode: 'POST', corps: { jeton_rafraichissement: jeton } })
    } catch {
      // hors connexion : la déconnexion locale suffit
    }
    await effacer()
    await viderCache()  // données personnelles retirées du téléphone
    setSession(null)
  }

  async function rafraichir() {
    setSession(await requete('/auth/moi'))
  }

  return (
    <Contexte.Provider value={{ session, pret, connecter, deconnecter, rafraichir }}>
      {children}
    </Contexte.Provider>
  )
}

export function useAuth() {
  return useContext(Contexte)
}
