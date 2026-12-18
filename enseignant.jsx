import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import RemisesDevoirs from './RemisesDevoirs.jsx'
import { Alerte, Badge, Carte, Champ, Compteur, Segment, Titre } from '../composants.jsx'
import { requete, useDonnees, formatDate } from '../api.js'
import { Link } from 'react-router-dom'

const typesAPI = { Cours: 'COURS', Vidéo: 'VIDEO', Devoir: 'DEVOIR', Document: 'DOCUMENT' }
const niveauxAPI = { Promotion: 'PROMOTION' }
const statutTon = { PUBLIE: 'vert', BROUILLON: 'gris', RETIRE: 'rouge' }

export function Publier() {
  const { session } = useAuth()
  const [type, setType] = useState('Cours')
  const niveau = 'Promotion'
  const [titre, setTitre] = useState('')
  const [description, setDescription] = useState('')
  const [matiereId, setMatiereId] = useState(session.matieres[0]?.id ?? '')
  const [limite, setLimite] = useState('')
  const [cibleId, setCibleId] = useState('')
  const [fichiers, setFichiers] = useState([])
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [occupe, setOccupe] = useState(false)

  const cibles = session.cibles.promotions

  async function publier(e) {
    e.preventDefault()
    setErreur('')
    setSucces('')
    setOccupe(true)
    let publication = null
    try {
      // 1. Création en brouillon, 2. ajout des fichiers, 3. publication : une étape à la fois
      publication = await requete('/publications', {
        method: 'POST',
        body: JSON.stringify({
          type: typesAPI[type],
          titre,
          description: description || null,
          matiere_id: matiereId,
          date_limite: type === 'Devoir' && limite ? new Date(limite).toISOString() : null,
          cible_type: niveauxAPI[niveau],
          cible_id: cibleId,
          publier: false,
        }),
      })
      for (const fichier of fichiers) {
        const formulaire = new FormData()
        formulaire.append('fichier', fichier)
        await requete(`/publications/${publication.id}/fichiers`, { method: 'POST', body: formulaire })
      }
      await requete(`/publications/${publication.id}/publier`, { method: 'POST' })
      setSucces(`« ${titre} » est publiée. Les étudiants ciblés la reçoivent à leur prochaine synchronisation.`)
      setTitre('')
      setDescription('')
      setFichiers([])
    } catch (err) {
      setErreur(publication ? `Brouillon enregistré, mais : ${err.message}` : err.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <main className="page">
      <Titre titre="Nouvelle publication" sous="Diffuser un contenu à une cible." />
      <form className="deux-colonnes" onSubmit={publier}>
        <Carte>
          <Segment nom="Type de contenu" options={Object.keys(typesAPI)} valeur={type} onChange={setType} />
          <Champ id="titre" label="Titre">
            <input id="titre" value={titre} onChange={(e) => setTitre(e.target.value)} required />
          </Champ>
          <Champ id="description" label="Description">
            <textarea id="description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Champ>
          <Champ id="matiere" label="Matière">
            <select id="matiere" value={matiereId} onChange={(e) => setMatiereId(e.target.value)} required>
              {session.matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
          </Champ>
          {type === 'Devoir' && (
            <Champ id="limite" label="Date limite de remise (obligatoire pour un devoir)">
              <input id="limite" type="datetime-local" value={limite} onChange={(e) => setLimite(e.target.value)} required />
            </Champ>
          )}
          <Champ id="fichiers" label="Fichiers joints">
            <input id="fichiers" type="file" multiple accept=".pdf,.docx,.pptx,.mp4,.jpg,.png" onChange={(e) => setFichiers(Array.from(e.target.files))} />
          </Champ>
          {fichiers.map((f) => <p key={f.name} className="discret">{f.name} · {(f.size / 1048576).toFixed(1)} Mo</p>)}
        </Carte>
        <Carte>
          <Champ id="cible" label="Cible">
            <select id="cible" value={cibleId} onChange={(e) => setCibleId(e.target.value)} required>
              <option value="">Choisissez une cible</option>
              {(cibles || []).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </Champ>
          <div className="ligne"><span>Matière affectée</span><Badge ton="vert">Vérifié par le serveur</Badge></div>
          {erreur && <Alerte>{erreur}</Alerte>}
          {succes && <Alerte ton="succes">{succes}</Alerte>}
          <button className="bouton-principal" type="submit" disabled={occupe}>{occupe ? 'Publication…' : 'Publier'}</button>
        </Carte>
      </form>
    </main>
  )
}

export function MesPublications() {
  const donnees = useDonnees(() => requete('/publications'))
  const [edition, setEdition] = useState(null)
  const [titreEdite, setTitreEdite] = useState('')
  const [erreur, setErreur] = useState('')

  async function enregistrer() {
    setErreur('')
    try {
      await requete(`/publications/${edition}`, { method: 'PATCH', body: JSON.stringify({ titre: titreEdite }) })
      setEdition(null)
      donnees.recharger()
    } catch (e) {
      setErreur(e.message)
    }
  }

  async function retirer(id) {
    setErreur('')
    try {
      await requete(`/publications/${id}/retirer`, { method: 'POST' })
      donnees.recharger()
    } catch (e) {
      setErreur(e.message)
    }
  }

  if (donnees.chargement) return <main className="page discret">Chargement…</main>
  if (donnees.erreur) return <main className="page"><Alerte>{donnees.erreur}</Alerte></main>

  const enCours = edition && donnees.donnees.find((p) => p.id === edition)

  return (
    <main className="page">
      <Titre titre="Mes publications" sous="Toute modification crée une nouvelle version. Un retrait ne supprime pas la donnée." />
      <RemisesDevoirs />
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="deux-colonnes">
        <Carte className="sans-marge">
          <table className="tableau">
            <thead><tr><th>Publication</th><th>Statut</th><th>Version</th><th>Actions</th></tr></thead>
            <tbody>
              {donnees.donnees.map((p) => (
                <tr key={p.id}>
                  <td>{p.titre}</td>
                  <td><Badge ton={statutTon[p.statut]}>{p.statut}</Badge></td>
                  <td>{p.version}</td>
                  <td>
                    {p.statut !== 'RETIRE' && (
                      <>
                        <button className="mini" onClick={() => { setEdition(p.id); setTitreEdite(p.titre) }}>Modifier</button>
                        <button className="mini" onClick={() => retirer(p.id)}>Retirer</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Carte>
        {enCours && (
          <Carte>
            <h2 className="petit-titre">Modifier la publication</h2>
            <Champ id="titre-edite" label="Titre">
              <input id="titre-edite" value={titreEdite} onChange={(e) => setTitreEdite(e.target.value)} />
            </Champ>
            <p className="discret">Enregistrer crée la version {enCours.version + 1}.</p>
            <button className="bouton-principal" onClick={enregistrer}>Enregistrer la version</button>
          </Carte>
        )}
      </div>
    </main>
  )
}

export function Diffusion() {
  const donnees = useDonnees(() => requete('/diffusion/publications'))
  if (donnees.chargement) return <main className="page discret">Chargement…</main>
  if (donnees.erreur) return <main className="page"><Alerte>{donnees.erreur}</Alerte></main>

  const lignes = donnees.donnees
  const recues = lignes.reduce((a, s) => a + s.total, 0)
  const livrees = lignes.reduce((a, s) => a + s.livre + s.lu, 0)
  const lues = lignes.reduce((a, s) => a + s.lu, 0)
  const pct = (x) => (recues ? Math.round((100 * x) / recues) : 0)
  const largeur = (x, total) => (total ? `${(x / total) * 100}%` : '0%')

  return (
    <main className="page">
      <Titre titre="Suivi de diffusion" sous="Vos publications uniquement." />
      <div className="grille">
        <Carte><p className="discret">Réceptions suivies</p><strong className="gros"><Compteur valeur={recues} /></strong></Carte>
        <Carte><p className="discret">Taux de livraison</p><strong className="gros"><Compteur valeur={pct(livrees)} suffixe=" %" /></strong><p className="discret">LIVRE ou LU</p></Carte>
        <Carte><p className="discret">Taux de lecture</p><strong className="gros"><Compteur valeur={pct(lues)} suffixe=" %" /></strong><p className="discret">LU</p></Carte>
      </div>
      <Carte className="sans-marge">
        <table className="tableau">
          <thead><tr><th>Publication</th><th>Destinataires</th><th>ENVOYE</th><th>LIVRE</th><th>LU</th><th>Répartition</th></tr></thead>
          <tbody>
            {lignes.map((s) => (
              <tr key={s.publication_id}>
                <td>{s.titre}</td><td>{s.total}</td><td>{s.envoye}</td><td>{s.livre}</td><td>{s.lu}</td>
                <td>
                  <div className="empile">
                    <i className="s-env" style={{ width: largeur(s.envoye, s.total) }} />
                    <i className="s-liv" style={{ width: largeur(s.livre, s.total) }} />
                    <i className="s-lu" style={{ width: largeur(s.lu, s.total) }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
      <p className="discret">Gris : ENVOYE · Ambre : LIVRE · Vert : LU.</p>
    </main>
  )
}

export function Planifier() {
  const { session } = useAuth()
  const [titre, setTitre] = useState('')
  const [matiereId, setMatiereId] = useState(session.matieres[0]?.id ?? '')
  const [debut, setDebut] = useState('')
  const [fin, setFin] = useState('')
  const niveau = 'Promotion'
  const [cibleId, setCibleId] = useState('')
  const [notifier, setNotifier] = useState(true)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [occupe, setOccupe] = useState(false)

  const cibles = session.cibles.promotions

  async function planifier(e) {
    e.preventDefault()
    setErreur('')
    setSucces('')
    setOccupe(true)
    try {
      const cours = await requete('/cours-virtuels', {
        method: 'POST',
        body: JSON.stringify({
          titre,
          matiere_id: matiereId,
          debut: new Date(debut).toISOString(),
          fin_prevue: fin ? new Date(fin).toISOString() : null,
          cible_type: 'PROMOTION',
          cible_id: cibleId,
          notifier,
        }),
      })
      setSucces(`« ${cours.titre} » est planifié. La salle s'ouvrira au démarrage.`)
    } catch (err) {
      setErreur(err.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <main className="page">
      <Titre titre="Planifier un cours virtuel" sous="Salle Jitsi Meet organisée par l'enseignant." />
      <form className="deux-colonnes" onSubmit={planifier}>
        <Carte>
          <Champ id="pt" label="Titre du cours">
            <input id="pt" value={titre} onChange={(e) => setTitre(e.target.value)} required />
          </Champ>
          <Champ id="pm" label="Matière">
            <select id="pm" value={matiereId} onChange={(e) => setMatiereId(e.target.value)} required>
              {session.matieres.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            </select>
          </Champ>
          <div className="grille-3">
            <Champ id="pd" label="Début">
              <input id="pd" type="datetime-local" value={debut} onChange={(e) => setDebut(e.target.value)} required />
            </Champ>
            <Champ id="pf" label="Fin prévue">
              <input id="pf" type="datetime-local" value={fin} onChange={(e) => setFin(e.target.value)} />
            </Champ>
          </div>
          <Champ id="pc" label="Cible">
            <select id="pc" value={cibleId} onChange={(e) => setCibleId(e.target.value)} required>
              <option value="">Choisissez une cible</option>
              {cibles.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </Champ>
          <label className="case"><input type="checkbox" checked={notifier} onChange={(e) => setNotifier(e.target.checked)} /> Notifier les étudiants ciblés</label>
        </Carte>
        <Carte>
          <h2 className="petit-titre">Résumé</h2>
          <p className="discret">Le nom de la salle est généré par le serveur, et il n'est visible que de vous.</p>
          <p>Statut à la création : <Badge ton="bleu">PLANIFIEE</Badge></p>
          {erreur && <Alerte>{erreur}</Alerte>}
          {succes && <Alerte ton="succes">{succes}</Alerte>}
          <button className="bouton-principal" type="submit" disabled={occupe}>Planifier et notifier</button>
        </Carte>
      </form>
    </main>
  )
}

export function Animer() {
  const { id } = useParams()
  const cours = useDonnees(() => requete(`/cours-virtuels/${id}`), [id])
  const presences = useDonnees(() => requete(`/cours-virtuels/${id}/presences`), [id])
  const [erreur, setErreur] = useState('')

  async function action(chemin) {
    setErreur('')
    try {
      await requete(chemin, { method: 'POST' })
      cours.recharger()
      presences.recharger()
    } catch (e) {
      setErreur(e.message)
    }
  }

  if (cours.chargement) return <main className="page discret">Chargement…</main>
  if (cours.erreur) return <main className="page"><Alerte>{cours.erreur}</Alerte></main>

  const c = cours.donnees
  const ton = c.statut === 'EN_COURS' ? 'vert' : c.statut === 'PLANIFIEE' ? 'bleu' : 'gris'

  return (
    <main className="page">
      <Titre titre={c.titre} sous="Vous êtes modératrice ou modérateur de cette salle.">
        <Badge ton={ton}>{c.statut}</Badge>
      </Titre>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="deux-colonnes">
        <div className="colonne">
          <div className="actions-ligne">
            {c.statut === 'PLANIFIEE' && <button className="bouton-principal" onClick={() => action(`/cours-virtuels/${id}/demarrer`)}>Démarrer la salle</button>}
            {c.statut === 'PLANIFIEE' && <button className="bouton-danger" onClick={() => action(`/cours-virtuels/${id}/annuler`)}>Annuler le cours</button>}
            {c.statut === 'EN_COURS' && <Link className="bouton-principal" to={`/salle/${id}`}>Entrer dans la salle</Link>}
            {c.statut === 'EN_COURS' && <button className="bouton-danger" onClick={() => action(`/cours-virtuels/${id}/terminer`)}>Terminer le cours</button>}
          </div>
          {c.nom_salle && <p className="discret">Salle : {c.nom_salle}</p>}
          <p className="discret">Terminer le cours enregistre l'heure de fin et clôt les présences.</p>
        </div>
        <Carte>
          <h2 className="petit-titre">Participants · {presences.donnees?.total_presents ?? 0}</h2>
          {(presences.donnees?.presences || []).length === 0 && <p className="discret">Aucune présence pour le moment.</p>}
          {(presences.donnees?.presences || []).map((p, i) => (
            <div key={i} className="ligne">
              <span>{p.nom}</span>
              <span className="discret">{p.sortie_le ? `Sortie ${formatDate(p.sortie_le)}` : `Entré ${formatDate(p.entree_le)}`}</span>
            </div>
          ))}
        </Carte>
      </div>
    </main>
  )
}
