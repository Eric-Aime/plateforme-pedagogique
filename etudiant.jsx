import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import RemiseDevoir from './RemiseDevoir.jsx'
import { Alerte, Badge, Carte, Progression, Segment, Titre } from '../composants.jsx'
import { formatDate, obtenirUrlBlob, requete, telecharger, useDonnees } from '../api.js'
import { chargerPublications, enregistrerEtat, fichierHorsLigneDisponible, ouvrirFichierHorsLigne, telechargerPourHorsLigne, useEnLigne } from '../hors-ligne/sync.js'

const typeLibelle = { COURS: 'Cours', DEVOIR: 'Devoir', VIDEO: 'Vidéo', DOCUMENT: 'Document', ANNONCE: 'Annonce' }
const typeTon = { COURS: 'bleu', DEVOIR: 'vert', VIDEO: 'gris', DOCUMENT: 'gris', ANNONCE: 'rouge' }
const filtres = {
  Tous: () => true,
  'Non lues': (p) => p.statut_reception !== 'LU',
  Cours: (p) => p.type === 'COURS',
  Devoirs: (p) => p.type === 'DEVOIR',
  Annonces: (p) => p.type === 'ANNONCE',
}

// Aperçu d'une image jointe (JPG ou PNG), chargée avec le jeton de connexion
function ApercuImage({ publicationId, fichier }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let actif = true
    let urlCourante = null
    obtenirUrlBlob(`/publications/${publicationId}/fichiers/${fichier.id}`).then((u) => {
      if (actif) {
        urlCourante = u
        setUrl(u)
      } else if (u) {
        URL.revokeObjectURL(u)
      }
    })
    return () => {
      actif = false
      if (urlCourante) URL.revokeObjectURL(urlCourante)
    }
  }, [publicationId, fichier.id])
  if (!url) return null
  return <img src={url} alt={fichier.nom} className="annonce-image" title="Ouvrir en grand" onClick={() => window.open(url, '_blank')} />
}

// Annonce officielle : affichée dans la plateforme, sans bouton de téléchargement
function AnnonceVue({ p, lue }) {
  return (
    <div className="annonce-officielle">
      <Carte>
        <Badge ton="rouge">Annonce officielle</Badge>
        <h2 className="petit-titre">{p.titre}</h2>
        <p className="discret">Publiée le {formatDate(p.date_publication)}</p>
        {p.fichiers.filter((f) => /\.(jpg|png)$/i.test(f.nom)).map((f) => (
          <ApercuImage key={f.id} publicationId={p.id} fichier={f} />
        ))}
        {p.description && <p className="annonce-texte">{p.description}</p>}
        <p className="discret">{lue ? 'Lue.' : 'Non lue.'}</p>
      </Carte>
    </div>
  )
}

function Lecteur({ p, lue }) {
  const [telecharges, setTelecharges] = useState({})
  useEffect(() => {
    p.fichiers.forEach(async (f) => {
      if (await fichierHorsLigneDisponible(f.id)) setTelecharges((t) => ({ ...t, [f.id]: true }))
    })
  }, [p.id])
  const [erreur, setErreur] = useState('')

  if (p.type === 'ANNONCE') return <AnnonceVue p={p} lue={lue} />

  async function telechargerFichier(f) {
    setErreur('')
    try {
      await telechargerPourHorsLigne(p.id, f)
      setTelecharges((t) => ({ ...t, [f.id]: true }))
    } catch (e) {
      setErreur(e.message)
    }
  }

  return (
    <Carte>
      <Badge ton={typeTon[p.type]}>{typeLibelle[p.type]}</Badge>
      <h2 className="petit-titre">{p.titre}</h2>
      <p className="discret">Publiée le {formatDate(p.date_publication)}{p.version > 1 ? ` · version ${p.version}` : ''}</p>
      {p.date_limite && <p><strong>Date limite :</strong> {formatDate(p.date_limite)}</p>}
      {p.type === 'DEVOIR' && <RemiseDevoir publicationId={p.id} dateLimite={p.date_limite} />}
      {p.description && <p>{p.description}</p>}
      {erreur && <Alerte>{erreur}</Alerte>}
      {p.fichiers.filter((f) => /\.(jpg|png)$/i.test(f.nom)).map((f) => <ApercuImage key={f.id} publicationId={p.id} fichier={f} />)}
      {p.fichiers.map((f) => (
        <div key={f.id} className="fichier">
          <div className="fichier-texte">
            <strong>{f.nom}</strong>
            <span className="discret">{(f.taille_octets / 1048576).toFixed(1)} Mo · empreinte vérifiée</span>
          </div>
          {telecharges[f.id]
            ? <><Badge ton="vert">Disponible hors ligne</Badge> <button className="mini" onClick={() => ouvrirFichierHorsLigne(f.id)}>Ouvrir</button></>
            : <button className="bouton-principal" onClick={() => telechargerFichier(f)}>Télécharger</button>}
        </div>
      ))}
      <p className="discret">{lue ? "Lu. L'accusé de lecture est envoyé." : 'Non lu.'}</p>
    </Carte>
  )
}

export function Publications() {
  const enLigne = useEnLigne()
  const donnees = useDonnees(() => chargerPublications())
  const [filtre, setFiltre] = useState('Tous')
  const [choisieId, setChoisieId] = useState(null)
  const [lues, setLues] = useState({})

  const publications = donnees.donnees || []
  const liste = publications.filter(filtres[filtre])
  const choisie = liste.find((p) => p.id === choisieId) ?? liste[0]
  const estLue = (p) => p.statut_reception === 'LU' || Boolean(lues[p.id])

  // L'ouverture d'une publication envoie l'accusé de lecture
  useEffect(() => {
    if (!choisie || estLue(choisie)) return
    enregistrerEtat(choisie.id, 'LU')
      .then(() => setLues((l) => ({ ...l, [choisie.id]: true })))
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choisie?.id])

  if (donnees.chargement) return <main className="page discret">Chargement…</main>
  if (donnees.erreur) return <main className="page"><Alerte>{donnees.erreur}</Alerte></main>

  return (
    <main className="page">
      <Titre titre="Publications" sous="Lisibles même sans connexion : les données déjà reçues restent disponibles." />
      {!enLigne && <Alerte>Hors connexion : vous consultez les données déjà reçues. Vos accusés seront envoyés au retour du réseau.</Alerte>}
      <div className="deux-colonnes-pub">
        <div className="colonne">
          <Segment nom="Filtrer les publications" options={Object.keys(filtres)} valeur={filtre} onChange={setFiltre} />
          {liste.length === 0 && <p className="etat-vide">Aucune publication pour ce filtre.</p>}
          {liste.map((p) => (
            <button key={p.id} className={`item-pub ${choisie && choisie.id === p.id ? 'sel' : ''}`} onClick={() => setChoisieId(p.id)}>
              <span className="item-haut">
                <Badge ton={typeTon[p.type]}>{typeLibelle[p.type]}</Badge>
                {!estLue(p) && <span className="point" aria-label="Non lu" />}
              </span>
              <strong>{p.titre}</strong>
              <span className="discret">{formatDate(p.date_publication)}</span>
            </button>
          ))}
        </div>
        {choisie && <Lecteur p={choisie} lue={estLue(choisie)} />}
      </div>
    </main>
  )
}

export function FicheEnseignant() {
  const { id } = useParams()
  const donnees = useDonnees(() => chargerPublications(), [id])
  if (donnees.chargement) return <main className="page discret">Chargement…</main>
  if (donnees.erreur) return <main className="page"><Alerte>{donnees.erreur}</Alerte></main>

  const publications = donnees.donnees.filter((p) => p.auteur_id === id && p.type !== 'ANNONCE')
  return (
    <main className="page">
      <Titre titre="Enseignant" sous="Vue étudiant : publications visibles pour votre promotion." />
      <Carte>
        <h2 className="petit-titre">Ses publications</h2>
        {publications.length === 0 && <p className="discret">Aucune publication visible.</p>}
        {publications.map((p) => (
          <div key={p.id} className="ligne">
            <span>{p.titre}</span>
            <span className="discret">{formatDate(p.date_publication)}</span>
          </div>
        ))}
        <Link to="/publications" className="discret">Retour aux publications</Link>
      </Carte>
    </main>
  )
}
