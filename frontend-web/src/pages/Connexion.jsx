import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { Alerte, Champ } from '../composants.jsx'
import { requete, telecharger, useDonnees } from '../api.js'

export default function Connexion() {
  const { session, connecter } = useAuth()
  const naviguer = useNavigate()
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [voir, setVoir] = useState(false)
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const apk = useDonnees(() => requete('/telechargements/application-android', {}, false))

  if (session) return <Navigate to="/" replace />

  async function soumettre(evenement) {
    evenement.preventDefault()
    setErreur('')
    setEnvoi(true)
    try {
      await connecter(email, motDePasse)
      naviguer('/')
    } catch (e) {
      setErreur(e.message)
      setEnvoi(false)
    }
  }

  async function telechargerApk() {
    setErreur('')
    try {
      await telecharger('/telechargements/application-android/fichier', 'plateforme.apk')
    } catch (e) {
      setErreur(e.message)
    }
  }

  return (
    <main className="connexion">
      <section className="marque">
        <h1>Plateforme de diffusion pédagogique</h1>
        <p>Cours, devoirs et annonces, même en connexion limitée.</p>
      </section>
      <section className="formulaire">
        <form className="carte-form" onSubmit={soumettre}>
          <h2>Connexion</h2>
          <p className="discret">Connectez-vous avec votre adresse électronique.</p>
          {erreur && <Alerte>{erreur}</Alerte>}
          <Champ id="email" label="Adresse électronique">
            <input id="email" type="email" autoComplete="username" placeholder="prenom.nom@etablissement.mg" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Champ>
          <Champ id="mdp" label="Mot de passe">
            <div className="champ-mdp">
              <input id="mdp" type={voir ? 'text' : 'password'} autoComplete="current-password" placeholder="Votre mot de passe" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} required />
              <button type="button" onClick={() => setVoir(!voir)} aria-label={voir ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
                {voir ? 'Masquer' : 'Afficher'}
              </button>
            </div>
          </Champ>
          <button className="bouton-principal" type="submit" disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</button>
          <p className="discret">Pas encore de compte ? <Link to="/inscription">Créer mon compte</Link></p>
          <p className="discret"><Link to="/mot-de-passe-oublie">Mot de passe oublié ?</Link></p>
          <div className="apk">
            <strong>Application Android</strong>
            <span className="discret">
              {apk.donnees ? `Version ${apk.donnees.version} · ${Math.round(apk.donnees.taille_octets / 1048576)} Mo` : 'Bientôt disponible'}
            </span>
            {apk.donnees && <button type="button" className="lien" onClick={telechargerApk}>Télécharger l'APK</button>}
          </div>
        </form>
      </section>
    </main>
  )
}
