import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alerte, Champ } from '../composants.jsx'
import { requete } from '../api.js'
import { useAuth } from '../auth.jsx'

export default function MotDePasseOublie() {
  const { session, deconnecter } = useAuth()
  const navigate = useNavigate()
  const [etape, setEtape] = useState('email')
  const [email, setEmail] = useState(session?.email ?? '')
  const [code, setCode] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [erreur, setErreur] = useState('')
  const [info, setInfo] = useState('')
  const [occupe, setOccupe] = useState(false)

  async function demander(e) {
    e.preventDefault()
    setErreur('')
    setOccupe(true)
    try {
      await requete('/auth/mot-de-passe/oublie', { method: 'POST', body: JSON.stringify({ email }) })
      setInfo('Si cette adresse est valide, un code à 6 chiffres vient de lui être envoyé.')
      setEtape('nouveau')
    } catch (err) {
      setErreur(err.message)
    } finally {
      setOccupe(false)
    }
  }

  async function reinitialiser(e) {
    e.preventDefault()
    setErreur('')
    setOccupe(true)
    try {
      await requete('/auth/mot-de-passe/reinitialiser', {
        method: 'POST',
        body: JSON.stringify({ email, code, nouveau_mot_de_passe: nouveau }),
      })
      setEtape('termine')
    } catch (err) {
      setErreur(err.message)
    } finally {
      setOccupe(false)
    }
  }

  // Toutes les sessions sont fermées par le serveur : on ferme aussi la session locale, puis on revient à la connexion
  function sortir() {
    if (session) deconnecter()
    navigate('/connexion', { replace: true })
  }

  if (etape === 'termine') {
    return (
      <main className="page-centre">
        <section className="carte-form">
          <h2>Mot de passe modifié</h2>
          <p className="discret">Toutes vos sessions précédentes ont été fermées. Reconnectez-vous avec le nouveau mot de passe.</p>
          <button className="bouton-principal" type="button" onClick={sortir}>Se connecter</button>
        </section>
      </main>
    )
  }

  if (etape === 'nouveau') {
    return (
      <main className="page-centre">
        <form className="carte-form" onSubmit={reinitialiser}>
          <h2>Nouveau mot de passe</h2>
          {info && <Alerte ton="succes">{info}</Alerte>}
          {erreur && <Alerte>{erreur}</Alerte>}
          <Champ id="code" label="Code à 6 chiffres">
            <input id="code" inputMode="numeric" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} required />
          </Champ>
          <Champ id="nouveau" label="Nouveau mot de passe">
            <input id="nouveau" type="password" autoComplete="new-password" value={nouveau} onChange={(e) => setNouveau(e.target.value)} required />
          </Champ>
          <p className="discret">10 caractères minimum, dont une lettre et un chiffre.</p>
          <button className="bouton-principal" type="submit" disabled={occupe}>Enregistrer</button>
        </form>
      </main>
    )
  }

  return (
    <main className="page-centre">
      <form className="carte-form" onSubmit={demander}>
        <h2>Mot de passe oublié</h2>
        <p className="discret">Nous vous enverrons un code à 6 chiffres par courriel.</p>
        {erreur && <Alerte>{erreur}</Alerte>}
        <Champ id="email" label="Adresse électronique">
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Champ>
        <button className="bouton-principal" type="submit" disabled={occupe}>Envoyer le code</button>
        <p className="discret"><Link to={session ? '/profil' : '/connexion'}>{session ? 'Retour à mon profil' : 'Retour à la connexion'}</Link></p>
      </form>
    </main>
  )
}
