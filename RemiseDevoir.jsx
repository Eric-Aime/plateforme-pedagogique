import { useEffect, useState } from 'react'
import { Alerte } from '../composants.jsx'
import { formatDate, requete } from '../api.js'

// Dépôt d'un devoir par l'étudiant, avant la date limite
export default function RemiseDevoir({ publicationId, dateLimite }) {
  const [remise, setRemise] = useState(undefined)
  const [fichier, setFichier] = useState(null)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [occupe, setOccupe] = useState(false)
  const depassee = Boolean(dateLimite) && new Date(dateLimite) < new Date()

  useEffect(() => {
    requete(`/publications/${publicationId}/remise/mienne`).then(setRemise).catch(() => setRemise(null))
  }, [publicationId])

  async function rendre(e) {
    e.preventDefault()
    const formulaire = e.currentTarget
    setErreur('')
    setSucces('')
    setOccupe(true)
    try {
      const donnees = new FormData()
      donnees.append('fichier', fichier)
      const reponse = await requete(`/publications/${publicationId}/remise`, { method: 'POST', body: donnees })
      setRemise(reponse)
      setFichier(null)
      setSucces('Votre devoir a bien été rendu.')
      formulaire.reset()
    } catch (err) {
      setErreur(err.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <section>
      <h3 className="petit-titre">Mon devoir</h3>
      {remise === undefined && <p className="discret">Chargement…</p>}
      {remise === null && <p className="discret">Pas encore rendu.</p>}
      {remise && <p>Rendu le {formatDate(remise.date_depot)} : <strong>{remise.nom}</strong></p>}
      {erreur && <Alerte>{erreur}</Alerte>}
      {succes && <p className="discret">{succes}</p>}
      {depassee ? (
        <p className="discret">La date limite de remise est dépassée.</p>
      ) : (
        <form className="formulaire-ligne" onSubmit={rendre}>
          <input type="file" onChange={(e) => setFichier(e.target.files[0] || null)} required />
          <button className="bouton-principal" type="submit" disabled={!fichier || occupe}>
            {remise ? 'Remplacer mon devoir' : 'Rendre mon devoir'}
          </button>
        </form>
      )}
    </section>
  )
}
