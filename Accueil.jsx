import { Link } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { Alerte, Carte } from '../composants.jsx'
import { formatDate, requete, useDonnees } from '../api.js'
import { navigationParRole } from '../donnees.js'
import { chargerDonneesEtudiant } from '../hors-ligne/sync.js'

function AccueilEtudiant() {
  const donnees = useDonnees(() => chargerDonneesEtudiant())

  if (donnees.chargement) return <main className="page discret">Chargement…</main>
  if (donnees.erreur) return <main className="page"><Alerte>{donnees.erreur}</Alerte></main>

  const { publications, cours } = donnees.donnees
  const maintenant = Date.now()
  const devoir = publications
    .filter((p) => p.type === 'DEVOIR' && p.date_limite && new Date(p.date_limite) > maintenant)
    .sort((a, b) => new Date(a.date_limite) - new Date(b.date_limite))[0]
  const coursProchain = cours
    .filter((c) => c.statut === 'EN_COURS' || c.statut === 'PLANIFIEE')
    .sort((a, b) => new Date(a.debut_prevu) - new Date(b.debut_prevu))[0]
  const annonces = publications.filter((p) => p.type === 'ANNONCE' && p.statut_reception !== 'LU')

  return (
    <main className="accueil">
      <section className="hero">
        <div>
          <h1>On va tous réussir.</h1>
          <p className="lead">
            Vos cours, vos devoirs et les annonces de la scolarité arrivent jusqu'à vous, même avec une connexion faible.
            Une publication après l'autre, on avance ensemble.
          </p>
          <div className="actions">
            <Link className="bouton-principal" to="/publications">Voir mes publications</Link>
            <Link className="bouton-secondaire" to="/cours-virtuels">Cours virtuels du jour</Link>
          </div>
        </div>
        <div className="visuel">
          <div className="livres" aria-hidden="true">
            <div className="livre l1">Cours</div>
            <div className="livre l2">Devoirs</div>
            <div className="livre l3">Annonces</div>
            <div className="livre l4">Visio</div>
          </div>
          <img className="photo" src="/images/photo-accueil.png" alt="Étudiant diplômé en toge, à côté d'une pile de livres" />
        </div>
      </section>
      <section className="grille pad">
        <Carte>
          <h2 className="petit-titre">Prochain devoir</h2>
          {devoir ? (
            <>
              <p><strong>{devoir.titre}</strong></p>
              <p className="discret">Date limite : {formatDate(devoir.date_limite)}</p>
            </>
          ) : <p className="discret">Aucun devoir à rendre.</p>}
        </Carte>
        <Carte>
          <h2 className="petit-titre">Cours virtuel</h2>
          {coursProchain ? (
            <>
              <p><strong>{coursProchain.titre}</strong></p>
              <p className="discret">{formatDate(coursProchain.debut_prevu)} · {coursProchain.statut === 'EN_COURS' ? 'en cours' : 'planifié'}</p>
            </>
          ) : <p className="discret">Aucun cours prévu.</p>}
        </Carte>
        <Carte>
          <h2 className="petit-titre">Annonces</h2>
          <p><strong>{annonces.length} non lue{annonces.length > 1 ? 's' : ''}</strong></p>
          {annonces[0] && <p className="discret">{annonces[0].titre}</p>}
        </Carte>
        <Carte>
          <h2 className="petit-titre">Publications</h2>
          <p><strong>{publications.length} disponible{publications.length > 1 ? 's' : ''}</strong></p>
        </Carte>
      </section>
    </main>
  )
}

export default function Accueil() {
  const { session } = useAuth()
  if (session.role === 'ETUDIANT') return <AccueilEtudiant />
  const raccourcis = navigationParRole[session.role].filter(([chemin]) => chemin !== '/' && chemin !== '/profil')
  return (
    <main className="page">
      <h1>Bonjour {session.prenom}</h1>
      <p className="discret">Choisissez une action pour commencer.</p>
      <div className="grille">
        {raccourcis.map(([chemin, libelle]) => (
          <Link key={chemin} to={chemin} className="raccourci">{libelle}</Link>
        ))}
      </div>
    </main>
  )
}
