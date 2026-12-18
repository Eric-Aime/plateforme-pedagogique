import { useState } from 'react'
import { Alerte, Carte } from '../composants.jsx'
import { requete } from '../api.js'

// Import CSV des comptes : enseignants, personnel et administrateurs (les étudiants s'inscrivent eux-mêmes)
export default function ImporterComptes({ sansCarte = false }) {
  const [fichier, setFichier] = useState(null)
  const [rapport, setRapport] = useState(null)
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)

  async function importer(e) {
    e.preventDefault()
    const formulaire = e.currentTarget
    setErreur('')
    setRapport(null)
    setOccupe(true)
    try {
      const donnees = new FormData()
      donnees.append('fichier', fichier)
      const resultat = await requete('/administration/comptes/importer', { method: 'POST', body: donnees })
      setRapport(resultat)
      setFichier(null)
      formulaire.reset()
    } catch (err) {
      setErreur(err.message)
    } finally {
      setOccupe(false)
    }
  }

  const contenu = (
    <>
      <p className="discret">Séparateur « ; » et colonnes : email;nom;prenom;role;matricule (role : ENSEIGNANT, SCOLARITE ou ADMIN).</p>
      <p className="discret">Exemple : enseignant2@etablissement.mg;Rakoto;Aina;ENSEIGNANT;</p>
      <p className="discret">Chaque personne reçoit un courriel pour définir son mot de passe.</p>
      {erreur && <Alerte>{erreur}</Alerte>}
      <form className="formulaire-ligne" onSubmit={importer}>
        <input type="file" accept=".csv" onChange={(e) => setFichier(e.target.files[0] || null)} />
        <button className="bouton-principal" type="submit" disabled={!fichier || occupe}>{occupe ? 'Import…' : 'Importer'}</button>
      </form>
      {rapport && (
        <div>
          <p className="discret">{rapport.crees} compte(s) créé(s) · {rapport.total_erreurs} erreur(s)</p>
          {rapport.erreurs.map((ligne) => <p key={ligne} className="discret">{ligne}</p>)}
        </div>
      )}
    </>
  )

  if (sansCarte) return <div>{contenu}</div>
  return (
    <Carte>
      <h2 className="petit-titre">Importer des comptes par fichier CSV</h2>
      {contenu}
    </Carte>
  )
}
