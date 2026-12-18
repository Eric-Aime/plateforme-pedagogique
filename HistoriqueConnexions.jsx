import { useState } from 'react'
import { Carte } from '../composants.jsx'
import { formatDate, requete, useDonnees } from '../api.js'

const TAILLE = 10

// Archive de toutes les connexions : rien n'est perdu, même pour un appareil déconnecté
export default function HistoriqueConnexions() {
  const [page, setPage] = useState(1)
  const historique = useDonnees(() => requete(`/auth/historique-connexions?page=${page}&taille=${TAILLE}`), [page])
  const total = historique.donnees?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / TAILLE))

  return (
    <Carte>
      <h2 className="petit-titre">Historique des connexions</h2>
      <p className="discret">Toutes vos connexions sont archivées : {total} au total.</p>
      {historique.chargement && <p className="discret">Chargement…</p>}
      {(historique.donnees?.elements || []).map((e, i) => (
        <div key={`${e.date}-${i}`} className="ligne-historique">
          <strong>{e.libelle || 'Appareil'} ({e.plateforme})</strong>
          <span className="discret">{formatDate(e.date)}</span>
        </div>
      ))}
      <div className="pagination">
        <button className="mini" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Précédent</button>
        <span className="discret">Page {page} sur {pages}</span>
        <button className="mini" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Suivant</button>
      </div>
    </Carte>
  )
}
