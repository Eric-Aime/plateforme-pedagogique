import { useState } from 'react'
import { Alerte, Carte } from '../composants.jsx'
import { formatDate, requete, telecharger, useDonnees } from '../api.js'

// Remises des devoirs (enseignant) : qui a rendu, à quelle date, et le fichier à télécharger
export default function RemisesDevoirs() {
  const publications = useDonnees(() => requete('/publications'))
  const devoirs = (publications.donnees ?? []).filter((p) => p.type === 'DEVOIR')
  const [ouvert, setOuvert] = useState(null)
  const [remises, setRemises] = useState({})
  const [erreur, setErreur] = useState('')

  async function afficher(devoir) {
    setErreur('')
    if (ouvert === devoir.id) {
      setOuvert(null)
      return
    }
    setOuvert(devoir.id)
    try {
      const liste = await requete(`/publications/${devoir.id}/remises`)
      setRemises((r) => ({ ...r, [devoir.id]: liste }))
    } catch (err) {
      setErreur(err.message)
    }
  }

  return (
    <Carte>
      <h2 className="petit-titre">Remises des devoirs</h2>
      {erreur && <Alerte>{erreur}</Alerte>}
      {devoirs.length === 0 && <p className="discret">Aucun devoir publié.</p>}
      {devoirs.map((devoir) => (
        <div key={devoir.id} className="ligne-devoir">
          <strong>{devoir.titre}</strong>
          <p className="discret">Date limite : {formatDate(devoir.date_limite)}</p>
          <button className="mini" type="button" onClick={() => afficher(devoir)}>
            {ouvert === devoir.id ? 'Masquer' : 'Voir les remises'}
          </button>
          {ouvert === devoir.id && (
            <>
              {(remises[devoir.id] ?? []).length === 0 && <p className="discret">Aucune remise pour l'instant.</p>}
              {(remises[devoir.id] ?? []).length > 0 && (
                <table>
                  <thead>
                    <tr><th>Étudiant</th><th>Numéro</th><th>Date de dépôt</th><th>Fichier</th></tr>
                  </thead>
                  <tbody>
                    {(remises[devoir.id] ?? []).map((r) => (
                      <tr key={r.id}>
                        <td>{r.etudiant}</td>
                        <td>{r.numero}</td>
                        <td>{formatDate(r.date_depot)}</td>
                        <td>
                          <button className="mini" type="button" onClick={() => telecharger(`/publications/${devoir.id}/remises/${r.id}/fichier`, r.nom)}>
                            {r.nom}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      ))}
    </Carte>
  )
}
