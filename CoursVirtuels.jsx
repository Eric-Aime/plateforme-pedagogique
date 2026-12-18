import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { Alerte, Badge, Carte, Segment, Titre } from '../composants.jsx'
import { formatDate, requete, useDonnees } from '../api.js'
import { chargerCours } from '../hors-ligne/sync.js'

const etiquettes = {
  PLANIFIEE: ['Planifiée', 'bleu'],
  EN_COURS: ['En cours', 'vert'],
  TERMINEE: ['Terminée', 'gris'],
  ANNULEE: ['Annulée', 'rouge'],
}
const codes = { Tous: null, 'En cours': 'EN_COURS', 'À venir': 'PLANIFIEE', 'Terminés': 'TERMINEE', 'Annulés': 'ANNULEE' }

export default function CoursVirtuels() {
  const { session } = useAuth()
  const [filtre, setFiltre] = useState('Tous')
  const cours = useDonnees(() => (session.role === 'ENSEIGNANT' ? requete('/cours-virtuels') : chargerCours()))
  const enseignant = session.role === 'ENSEIGNANT'

  if (cours.chargement) return <main className="page discret">Chargement…</main>
  if (cours.erreur) return <main className="page"><Alerte>{cours.erreur}</Alerte></main>

  const liste = codes[filtre] ? cours.donnees.filter((c) => c.statut === codes[filtre]) : cours.donnees

  function action(c) {
    if (enseignant) {
      return c.statut === 'EN_COURS' || c.statut === 'PLANIFIEE'
        ? <Link className="bouton-principal" to={`/animer/${c.id}`}>Animer</Link>
        : null
    }
    if (c.statut === 'EN_COURS') return <Link className="bouton-principal" to={`/salle/${c.id}`}>Rejoindre la salle</Link>
    if (c.statut === 'PLANIFIEE') {
      return (
        <>
          <button className="bouton-secondaire" disabled>Rejoindre la salle</button>
          <span className="discret">Disponible au démarrage</span>
        </>
      )
    }
    return null
  }

  return (
    <main className="page">
      <Titre titre="Cours virtuels" sous="Une salle n'est accessible aux étudiants qu'une fois démarrée.">
        {enseignant && <Link className="bouton-principal" to="/planifier">Planifier un cours</Link>}
      </Titre>
      <div className="colonne">
        <Segment nom="Filtrer les cours" options={Object.keys(codes)} valeur={filtre} onChange={setFiltre} />
        {liste.length === 0 && <p className="etat-vide">Aucun cours pour ce filtre.</p>}
        {liste.map((c) => (
          <Carte key={c.id}>
            <div className="ligne">
              <div>
                <Badge ton={etiquettes[c.statut][1]} className={c.statut === 'EN_COURS' ? 'direct' : ''}>{etiquettes[c.statut][0]}</Badge>
                <h2 className="petit-titre">{c.titre}</h2>
                <p className="discret">{formatDate(c.debut_prevu)}</p>
              </div>
              <div className="actions-ligne">{action(c)}</div>
            </div>
          </Carte>
        ))}
      </div>
    </main>
  )
}
