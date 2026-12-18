import { useState } from 'react'
import { Alerte, Carte, Champ } from '../composants.jsx'
import { requete } from '../api.js'

// Correction d'un compte par la scolarité ou l'administration
export default function ModifierCompte({ compte, onFin }) {
  const [forme, setForme] = useState({
    nom: compte.nom,
    prenom: compte.prenom,
    email: compte.email,
    matricule: compte.matricule || '',
  })
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)
  const modifier = (cle) => (e) => setForme({ ...forme, [cle]: e.target.value })

  async function enregistrer(e) {
    e.preventDefault()
    setErreur('')
    setOccupe(true)
    try {
      await requete(`/administration/comptes/${compte.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...forme, matricule: forme.matricule || undefined }),
      })
      onFin('Compte mis à jour.')
    } catch (err) {
      setErreur(err.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <Carte>
      <h2 className="petit-titre">Modifier le compte de {compte.prenom} {compte.nom}</h2>
      {erreur && <Alerte>{erreur}</Alerte>}
      <form className="colonne" onSubmit={enregistrer}>
        <Champ id="mc-nom" label="Nom">
          <input id="mc-nom" value={forme.nom} onChange={modifier('nom')} required />
        </Champ>
        <Champ id="mc-prenom" label="Prénom">
          <input id="mc-prenom" value={forme.prenom} onChange={modifier('prenom')} required />
        </Champ>
        <Champ id="mc-email" label="Adresse électronique">
          <input id="mc-email" type="email" value={forme.email} onChange={modifier('email')} required />
        </Champ>
        <Champ id="mc-matricule" label={compte.role === 'ETUDIANT' ? "Numéro d'inscription" : 'Matricule'}>
          <input id="mc-matricule" value={forme.matricule} onChange={modifier('matricule')} minLength={3} maxLength={20} />
        </Champ>
        <div className="formulaire-ligne">
          <button className="bouton-principal" type="submit" disabled={occupe}>Enregistrer</button>
          <button className="bouton-secondaire" type="button" onClick={() => onFin(null)}>Annuler</button>
        </div>
      </form>
    </Carte>
  )
}
