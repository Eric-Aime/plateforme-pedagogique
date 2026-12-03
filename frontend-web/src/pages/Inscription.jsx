import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alerte, Champ } from '../composants.jsx'
import { requete } from '../api.js'

export default function Inscription() {
  const [etape, setEtape] = useState('formulaire')
  const [donnees, setDonnees] = useState({ email: '', nom: '', prenom: '', numero_inscription: '', mot_de_passe: '', promotion_id: '' })
  const [promotions, setPromotions] = useState([])
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState('')
  const [info, setInfo] = useState('')
  const [occupe, setOccupe] = useState(false)

  useEffect(() => {
    requete('/auth/promotions').then(setPromotions).catch(() => setErreur('Impossible de charger les promotions.'))
  }, [])

  const majChamp = (cle) => (e) => setDonnees({ ...donnees, [cle]: e.target.value })

  async function envoyerInscription(e) {
    e.preventDefault()
    setErreur('')
    setOccupe(true)
    try {
      await requete('/auth/inscription', { method: 'POST', body: JSON.stringify(donnees) })
      setInfo(`Un code à 6 chiffres vient d'être envoyé à ${donnees.email}.`)
      setEtape('code')
    } catch (err) {
      setErreur(err.message)
    } finally {
      setOccupe(false)
    }
  }

  async function verifier(e) {
    e.preventDefault()
    setErreur('')
    setOccupe(true)
    try {
      await requete('/auth/inscription/verifier', { method: 'POST', body: JSON.stringify({ email: donnees.email, code }) })
      setEtape('termine')
    } catch (err) {
      setErreur(err.message)
    } finally {
      setOccupe(false)
    }
  }

  async function renvoyerCode() {
    setErreur('')
    try {
      await requete('/auth/inscription/renvoyer', { method: 'POST', body: JSON.stringify({ email: donnees.email }) })
      setInfo('Un nouveau code a été envoyé si le délai est écoulé.')
    } catch (err) {
      setErreur(err.message)
    }
  }

  if (etape === 'termine') {
    return (
      <main className="page-centre">
        <section className="carte-form apparition">
          <h2>Compte activé</h2>
          <p className="discret">Votre compte est prêt et rattaché à votre promotion. Vous pouvez maintenant vous connecter.</p>
          <Link className="bouton-principal" to="/connexion">Se connecter</Link>
        </section>
      </main>
    )
  }

  if (etape === 'code') {
    return (
      <main className="page-centre">
        <form className="carte-form apparition" onSubmit={verifier}>
          <h2>Vérifiez votre adresse</h2>
          {info && <Alerte ton="succes">{info}</Alerte>}
          {erreur && <Alerte>{erreur}</Alerte>}
          <Champ id="code" label="Code à 6 chiffres">
            <input id="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} required />
          </Champ>
          <button className="bouton-principal" type="submit" disabled={occupe}>Valider mon compte</button>
          <button type="button" className="lien" onClick={renvoyerCode}>Renvoyer le code</button>
        </form>
      </main>
    )
  }

  return (
    <main className="page-centre">
      <form className="carte-form apparition" onSubmit={envoyerInscription}>
        <h2>Créer mon compte</h2>
        {erreur && <Alerte>{erreur}</Alerte>}
        <Champ id="email" label="Adresse électronique">
          <input id="email" type="email" value={donnees.email} onChange={majChamp('email')} required />
        </Champ>
        <Champ id="nom" label="Nom">
          <input id="nom" value={donnees.nom} onChange={majChamp('nom')} required />
        </Champ>
        <Champ id="prenom" label="Prénom">
          <input id="prenom" value={donnees.prenom} onChange={majChamp('prenom')} required />
        </Champ>
        <Champ id="numero" label="Numéro d'inscription">
          <input id="numero" value={donnees.numero_inscription} onChange={majChamp('numero_inscription')} minLength={3} maxLength={20} required />
        </Champ>
        <Champ id="promotion" label="Ma promotion">
          <select id="promotion" value={donnees.promotion_id} onChange={majChamp('promotion_id')} required>
            <option value="">Choisir ma promotion</option>
            {promotions.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </Champ>
        <Champ id="mdp" label="Mot de passe">
          <input id="mdp" type="password" autoComplete="new-password" value={donnees.mot_de_passe} onChange={majChamp('mot_de_passe')} required />
        </Champ>
        <p className="discret">10 caractères minimum, dont une lettre et un chiffre.</p>
        <button className="bouton-principal" type="submit" disabled={occupe}>Recevoir mon code</button>
        <p className="discret">Déjà inscrit ? <Link to="/connexion">Se connecter</Link></p>
      </form>
    </main>
  )
}
