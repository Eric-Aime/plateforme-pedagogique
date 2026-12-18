import ImporterComptes from './ImporterComptes.jsx'
import ModifierCompte from './ModifierCompte.jsx'
import { useEffect, useMemo, useState } from 'react'
import { Alerte, Badge, Carte, Champ, Segment, Titre } from '../composants.jsx'
import { libellesRole } from '../donnees.js'
import { requete, telecharger, useDonnees } from '../api.js'

function listeCibles(structure) {
  const promotions = structure.flatMap((parcours) =>
    parcours.promotions.map((p) => ({ id: p.id, label: `${parcours.code} · ${p.niveau} · ${p.annee_academique}` }))
  )
  return { promotions }
}

const TOUTES = 'TOUTES'
const ZERO = '00000000-0000-0000-0000-000000000000'

export function Annonce() {
  const structure = useDonnees(() => requete('/administration/structure'))
  const [cibleId, setCibleId] = useState('')
  const [titre, setTitre] = useState('')
  const [message, setMessage] = useState('')
  const [image, setImage] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const apercu = useMemo(() => (image ? URL.createObjectURL(image) : null), [image])

  if (structure.chargement) return <main className="page discret">Chargement…</main>
  if (structure.erreur) return <main className="page"><Alerte>{structure.erreur}</Alerte></main>

  const { promotions } = listeCibles(structure.donnees || [])
  const toutes = cibleId === TOUTES

  async function publier(e) {
    e.preventDefault()
    const formulaire = e.currentTarget
    setErreur('')
    setSucces('')
    setOccupe(true)
    try {
      // 1. brouillon, 2. photo jointe, 3. publication : une étape à la fois
      const annonce = await requete('/publications', {
        method: 'POST',
        body: JSON.stringify({
          type: 'ANNONCE',
          titre,
          description: message || null,
          cible_type: toutes ? 'TOUS' : 'PROMOTION',
          cible_id: toutes ? ZERO : cibleId,
          publier: false,
        }),
      })
      if (image) {
        const donnees = new FormData()
        donnees.append('fichier', image)
        await requete(`/publications/${annonce.id}/fichiers`, { method: 'POST', body: donnees })
      }
      await requete(`/publications/${annonce.id}/publier`, { method: 'POST' })
      setSucces(`Annonce « ${annonce.titre} » publiée ${toutes ? 'pour tous les étudiants' : 'pour la promotion choisie'}.`)
      setTitre('')
      setMessage('')
      setImage(null)
      formulaire.reset()
    } catch (err) {
      setErreur(err.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <main className="page">
      <Titre titre="Nouvelle annonce officielle" sous="Seules la scolarité et l'administration publient des annonces. Une annonce s'affiche dans la plateforme, sans téléchargement." />
      {erreur && <Alerte>{erreur}</Alerte>}
      {succes && <Badge ton="vert">{succes}</Badge>}
      <form className="deux-colonnes" onSubmit={publier}>
        <Carte>
          <Champ id="ti" label="Titre">
            <input id="ti" value={titre} onChange={(e) => setTitre(e.target.value)} required />
          </Champ>
          <Champ id="tx" label="Message">
            <textarea id="tx" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Champ>
          <Champ id="cible" label="Destinataires">
            <select id="cible" value={cibleId} onChange={(e) => setCibleId(e.target.value)} required>
              <option value="">Choisir les destinataires</option>
              <option value={TOUTES}>Toutes les promotions (tous les étudiants)</option>
              {promotions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </Champ>
          {toutes && <p className="discret">Cette annonce sera visible par tous les étudiants de l'établissement.</p>}
        </Carte>
        <Carte>
          <Champ id="photo" label="Photo jointe (JPG ou PNG, facultatif)">
            <input id="photo" type="file" accept=".jpg,.png" onChange={(e) => setImage(e.target.files[0] || null)} />
          </Champ>
          {image && <p className="discret">{image.name} · {(image.size / 1048576).toFixed(1)} Mo</p>}
          {apercu && <img src={apercu} alt="Aperçu de la photo" className="apercu-annonce" />}
          <button className="bouton-principal" type="submit" disabled={occupe} style={{ marginTop: 12 }}>
            {occupe ? 'Publication…' : "Publier l'annonce"}
          </button>
        </Carte>
      </form>
    </main>
  )
}

const NIVEAUX = ['L1', 'L2', 'L3', 'M1', 'M2']
const TAILLE = 25

export function Comptes() {
  const [role, setRole] = useState('ETUDIANT')
  const [mode, setMode] = useState('une')
  const [filtres, setFiltres] = useState({ q: '', niveau: '', parcours_id: '', statut: '' })
  const [page, setPage] = useState(1)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [nouveau, setNouveau] = useState({ email: '', nom: '', prenom: '', role: 'ENSEIGNANT', matricule: '' })
  const [edition, setEdition] = useState(null)

  const filtresUrl = () => {
    const parametres = new URLSearchParams({ role })
    Object.entries(filtres).forEach(([cle, valeur]) => {
      if (valeur) parametres.set(cle, valeur)
    })
    return parametres.toString()
  }

  const liste = useDonnees(
    () => requete(`/administration/comptes/recherche?${filtresUrl()}&page=${page}&taille=${TAILLE}`),
    [role, JSON.stringify(filtres), page]
  )
  const compteurs = useDonnees(() => requete('/administration/comptes/compteurs'))
  const structure = useDonnees(() => requete('/administration/structure'))

  const total = liste.donnees?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / TAILLE))
  const parcours = structure.donnees || []

  function changerFiltre(cle, valeur) {
    setFiltres((f) => ({ ...f, [cle]: valeur }))
    setPage(1)
  }

  function finEdition(message) {
    setEdition(null)
    if (message) setSucces(message)
    liste.recharger()
  }

  async function action(chemin, methode, message) {
    setErreur('')
    setSucces('')
    try {
      await requete(chemin, { method: methode })
      setSucces(message)
      liste.recharger()
      compteurs.recharger()
    } catch (e) {
      setErreur(e.message)
    }
  }

  async function creer(e) {
    e.preventDefault()
    setErreur('')
    setSucces('')
    try {
      await requete('/administration/comptes', {
        method: 'POST',
        body: JSON.stringify({ ...nouveau, matricule: nouveau.matricule || null }),
      })
      setSucces('Compte créé. La personne recevra un courriel pour définir son mot de passe.')
      setNouveau({ email: '', nom: '', prenom: '', role: 'ENSEIGNANT', matricule: '' })
      liste.recharger()
    } catch (err) {
      setErreur(err.message)
    }
  }

  async function exporter() {
    setErreur('')
    try {
      await telecharger(`/administration/comptes/export?${filtresUrl()}`, `comptes-${role.toLowerCase()}.csv`)
    } catch (e) {
      setErreur(e.message)
    }
  }

  function statutCompte(c) {
    if (c.statut === 'desactive') return <Badge>Désactivé</Badge>
    if (c.verrouille) return <Badge ton="ambre">Bloqué</Badge>
    if (c.statut === 'sans_promotion') return <Badge ton="orange">Sans promotion</Badge>
    return <Badge ton="vert">Actif</Badge>
  }

  return (
    <main className="page">
      <Titre titre="Comptes utilisateurs" sous="Un compte n'est jamais supprimé. Les étudiants s'inscrivent eux-mêmes et choisissent leur promotion." />
      {erreur && <Alerte>{erreur}</Alerte>}
      {succes && <Badge ton="vert">{succes}</Badge>}

      {compteurs.donnees && (
        <>
          <div className="compteurs">
            <div className="compteur"><strong>{compteurs.donnees.etudiants}</strong><span>étudiants</span></div>
            <div className="compteur"><strong>{compteurs.donnees.inscrits}</strong><span>inscrits cette année</span></div>
            <div className="compteur"><strong>{compteurs.donnees.sans_promotion}</strong><span>sans promotion</span></div>
            {NIVEAUX.map((n) => (
              <div key={n} className="compteur"><strong>{compteurs.donnees.par_niveau[n] || 0}</strong><span>{n}</span></div>
            ))}
          </div>
          <p className="discret">
            {compteurs.donnees.par_parcours.map((p) => `${p.nom} : ${p.effectif}`).join(' · ') || 'Aucune promotion pour le moment.'}
          </p>
        </>
      )}

      <div className="filtres">
        <input className="recherche" aria-label="Rechercher" placeholder="Nom, email ou matricule" value={filtres.q} onChange={(e) => changerFiltre('q', e.target.value)} />
        <select aria-label="Rôle" value={role} onChange={(e) => { setRole(e.target.value); setPage(1) }}>
          {Object.entries(libellesRole).map(([valeur, libelle]) => <option key={valeur} value={valeur}>{libelle}</option>)}
        </select>
        <select aria-label="Niveau" value={filtres.niveau} onChange={(e) => changerFiltre('niveau', e.target.value)}>
          <option value="">Tous les niveaux</option>
          {NIVEAUX.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <select aria-label="Parcours" value={filtres.parcours_id} onChange={(e) => changerFiltre('parcours_id', e.target.value)}>
          <option value="">Tous les parcours</option>
          {parcours.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </select>
        <select aria-label="Statut" value={filtres.statut} onChange={(e) => changerFiltre('statut', e.target.value)}>
          <option value="">Tous les statuts</option>
          <option value="actif">Actifs</option>
          <option value="desactive">Désactivés</option>
          <option value="sans_promotion">Sans promotion</option>
        </select>
        <button className="bouton-secondaire" type="button" onClick={exporter}>Exporter (CSV)</button>
      </div>

      {edition && <ModifierCompte compte={edition} onFin={finEdition} />}
      {liste.chargement && <p className="discret">Chargement…</p>}
      {liste.donnees && (
        <Carte className="sans-marge">
          <p className="discret">{total} compte(s) · page {page} sur {pages}</p>
          <table className="tableau">
            <thead><tr><th>Nom</th><th>Email</th><th>Rôle</th><th>Niveau · parcours</th><th>Statut</th><th>Actions</th></tr></thead>
            <tbody>
              {liste.donnees.elements.map((c) => (
                <tr key={c.id}>
                  <td>{c.prenom} {c.nom}{c.matricule ? ` · ${c.matricule}` : ''}</td>
                  <td>{c.email}</td>
                  <td>{libellesRole[c.role]}</td>
                  <td>{c.niveau ? `${c.niveau} · ${c.parcours}` : '—'}</td>
                  <td>{statutCompte(c)}</td>
                  <td>
                    <button className="mini" onClick={() => setEdition(c)}>Modifier</button>
                    <button className="mini" onClick={() => action(`/administration/comptes/${c.id}/reinitialiser-mot-de-passe`, 'POST', 'Code de réinitialisation envoyé.')}>Réinitialiser</button>
                    {c.verrouille && <button className="mini" onClick={() => action(`/administration/comptes/${c.id}/deverrouiller`, 'POST', 'Compte déverrouillé.')}>Déverrouiller</button>}
                    {c.statut !== 'desactive'
                      ? <button className="mini" onClick={() => action(`/administration/comptes/${c.id}/desactiver`, 'POST', 'Compte désactivé.')}>Désactiver</button>
                      : <button className="mini" onClick={() => action(`/administration/comptes/${c.id}/reactiver`, 'POST', 'Compte réactivé.')}>Réactiver</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="pagination">
            <button className="mini" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Précédent</button>
            <span className="discret">Page {page} sur {pages}</span>
            <button className="mini" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Suivant</button>
          </div>
        </Carte>
      )}

      <Carte>
        <h2 className="petit-titre">Ajouter des comptes</h2>
        <div className="formulaire-ligne">
          <button type="button" className={mode === 'une' ? 'bouton-principal' : 'bouton-secondaire'} onClick={() => setMode('une')}>Une personne</button>
          <button type="button" className={mode === 'plusieurs' ? 'bouton-principal' : 'bouton-secondaire'} onClick={() => setMode('plusieurs')}>Plusieurs (fichier CSV)</button>
        </div>
        {mode === 'une' ? (
          <>
            <p className="discret">Les étudiants n'ont pas besoin d'être créés : ils s'inscrivent et choisissent leur promotion.</p>
            <form className="formulaire-ligne" onSubmit={creer}>
              <input placeholder="Email" type="email" value={nouveau.email} onChange={(e) => setNouveau({ ...nouveau, email: e.target.value })} required />
              <input placeholder="Nom" value={nouveau.nom} onChange={(e) => setNouveau({ ...nouveau, nom: e.target.value })} required />
              <input placeholder="Prénom" value={nouveau.prenom} onChange={(e) => setNouveau({ ...nouveau, prenom: e.target.value })} required />
              <input placeholder="Matricule (facultatif)" value={nouveau.matricule} onChange={(e) => setNouveau({ ...nouveau, matricule: e.target.value })} />
              <select value={nouveau.role} onChange={(e) => setNouveau({ ...nouveau, role: e.target.value })}>
                {Object.entries(libellesRole).filter(([valeur]) => valeur !== 'ETUDIANT').map(([valeur, libelle]) => <option key={valeur} value={valeur}>{libelle}</option>)}
              </select>
              <button className="bouton-principal" type="submit">Créer</button>
            </form>
          </>
        ) : (
          <ImporterComptes sansCarte />
        )}
      </Carte>
    </main>
  )
}

export function Structure() {
  const structure = useDonnees(() => requete('/administration/structure'))
  const enseignants = useDonnees(() => requete('/administration/comptes?role=ENSEIGNANT'))
  const enAttente = useDonnees(() => requete('/administration/inscriptions/en-attente'))
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [parcours, setParcours] = useState({ code: '', nom: '' })
  const [promotion, setPromotion] = useState({ parcours_id: '', niveau: 'L1', annee_academique: '2026-2027' })
  const [matiere, setMatiere] = useState({ promotion_id: '', code: '', nom: '' })
  const [affectation, setAffectation] = useState({ utilisateur_id: '', matiere_id: '' })
  const [rattachement, setRattachement] = useState({ utilisateur_id: '', promotion_id: '' })

  const arbre = structure.donnees || []
  const promotions = arbre.flatMap((p) => p.promotions.map((x) => ({ id: x.id, label: `${p.code} · ${x.niveau} · ${x.annee_academique}` })))
  const matieres = arbre.flatMap((p) => p.promotions.flatMap((x) => x.matieres.map((m) => ({ id: m.id, label: `${p.code} ${x.niveau} · ${m.code} · ${m.nom}` }))))

  async function envoyer(chemin, corps, message) {
    setErreur('')
    setSucces('')
    try {
      await requete(chemin, { method: 'POST', body: JSON.stringify(corps) })
      setSucces(message)
      structure.recharger()
      enseignants.recharger()
      enAttente.recharger()
    } catch (e) {
      setErreur(e.message)
    }
  }

  if (structure.chargement) return <main className="page discret">Chargement…</main>
  if (structure.erreur) return <main className="page"><Alerte>{structure.erreur}</Alerte></main>

  return (
    <main className="page">
      <Titre titre="Structure académique" sous="Un parcours, un niveau et une année forment une promotion. Les étudiants s'inscrivent eux-mêmes ; la scolarité les rattache à leur promotion." />
      {erreur && <Alerte>{erreur}</Alerte>}
      {succes && <Badge ton="vert">{succes}</Badge>}
      <div className="deux-colonnes">
        <Carte>
          <h2 className="petit-titre">Parcours et promotions</h2>
          {arbre.map((p) => (
            <div key={p.id}>
              <div className="noeud"><strong>{p.code}</strong> · {p.nom}</div>
              {p.promotions.map((x) => (
                <div key={x.id} className="noeud niv1">{x.niveau} · {x.annee_academique} · {x.effectif} étudiant(s)</div>
              ))}
            </div>
          ))}
        </Carte>
        <Carte>
          <h2 className="petit-titre">Matières et enseignants</h2>
          {matieres.map((m) => <div key={m.id} className="ligne"><span>{m.label}</span></div>)}
        </Carte>
      </div>
      <div className="grille-form">
        <Carte>
          <h2 className="petit-titre">Ajouter un parcours</h2>
          <form className="colonne" onSubmit={(e) => { e.preventDefault(); envoyer('/administration/parcours', parcours, 'Parcours ajouté.') }}>
            <input placeholder="Code (ex. INFO)" value={parcours.code} onChange={(e) => setParcours({ ...parcours, code: e.target.value })} required />
            <input placeholder="Nom (ex. Informatique)" value={parcours.nom} onChange={(e) => setParcours({ ...parcours, nom: e.target.value })} required />
            <button className="bouton-secondaire" type="submit">Ajouter</button>
          </form>
        </Carte>
        <Carte>
          <h2 className="petit-titre">Ajouter une promotion</h2>
          <form className="colonne" onSubmit={(e) => { e.preventDefault(); envoyer('/administration/promotions', promotion, 'Promotion ajoutée.') }}>
            <select value={promotion.parcours_id} onChange={(e) => setPromotion({ ...promotion, parcours_id: e.target.value })} required>
              <option value="">Parcours</option>
              {arbre.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
            </select>
            <select value={promotion.niveau} onChange={(e) => setPromotion({ ...promotion, niveau: e.target.value })}>
              {['L1', 'L2', 'L3', 'M1', 'M2'].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <input placeholder="Année (2026-2027)" value={promotion.annee_academique} onChange={(e) => setPromotion({ ...promotion, annee_academique: e.target.value })} required />
            <button className="bouton-secondaire" type="submit">Ajouter</button>
          </form>
        </Carte>
        <Carte>
          <h2 className="petit-titre">Ajouter une matière</h2>
          <form className="colonne" onSubmit={(e) => { e.preventDefault(); envoyer('/administration/matieres', matiere, 'Matière ajoutée.') }}>
            <select value={matiere.promotion_id} onChange={(e) => setMatiere({ ...matiere, promotion_id: e.target.value })} required>
              <option value="">Promotion</option>
              {promotions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <input placeholder="Code" value={matiere.code} onChange={(e) => setMatiere({ ...matiere, code: e.target.value })} required />
            <input placeholder="Nom" value={matiere.nom} onChange={(e) => setMatiere({ ...matiere, nom: e.target.value })} required />
            <button className="bouton-secondaire" type="submit">Ajouter</button>
          </form>
        </Carte>
        <Carte>
          <h2 className="petit-titre">Affecter un enseignant</h2>
          <form className="colonne" onSubmit={(e) => { e.preventDefault(); envoyer('/administration/affectations', affectation, 'Affectation enregistrée.') }}>
            <select value={affectation.utilisateur_id} onChange={(e) => setAffectation({ ...affectation, utilisateur_id: e.target.value })} required>
              <option value="">Enseignant</option>
              {(enseignants.donnees || []).map((e) => <option key={e.id} value={e.id}>{e.prenom} {e.nom}</option>)}
            </select>
            <select value={affectation.matiere_id} onChange={(e) => setAffectation({ ...affectation, matiere_id: e.target.value })} required>
              <option value="">Matière</option>
              {matieres.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            <button className="bouton-secondaire" type="submit">Affecter</button>
          </form>
        </Carte>
        <Carte>
          <h2 className="petit-titre">Rattacher un étudiant à une promotion</h2>
          <p className="discret">{(enAttente.donnees || []).length} étudiant(s) sans promotion.</p>
          <form className="colonne" onSubmit={(e) => { e.preventDefault(); envoyer('/administration/inscriptions', rattachement, 'Étudiant rattaché à la promotion.') }}>
            <select value={rattachement.utilisateur_id} onChange={(e) => setRattachement({ ...rattachement, utilisateur_id: e.target.value })} required>
              <option value="">Étudiant</option>
              {(enAttente.donnees || []).map((e) => <option key={e.id} value={e.id}>{e.prenom} {e.nom}</option>)}
            </select>
            <select value={rattachement.promotion_id} onChange={(e) => setRattachement({ ...rattachement, promotion_id: e.target.value })} required>
              <option value="">Promotion</option>
              {promotions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <button className="bouton-secondaire" type="submit">Rattacher</button>
          </form>
        </Carte>
      </div>
    </main>
  )
}

export function Parametres() {
  const donnees = useDonnees(() => requete('/administration/parametres'))
  const [reglages, setReglages] = useState(null)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')

  useEffect(() => {
    if (donnees.donnees) setReglages(donnees.donnees.reglages)
  }, [donnees.donnees])

  if (donnees.chargement || !reglages) return <main className="page discret">Chargement…</main>
  if (donnees.erreur) return <main className="page"><Alerte>{donnees.erreur}</Alerte></main>

  const champ = (cle, libelle, unite) => (
    <Champ id={cle} label={`${libelle} (${unite})`}>
      <input id={cle} type="number" value={reglages[cle]} onChange={(e) => setReglages({ ...reglages, [cle]: Number(e.target.value) })} />
    </Champ>
  )

  async function enregistrer(e) {
    e.preventDefault()
    setErreur('')
    setSucces('')
    try {
      const reponse = await requete('/administration/parametres', { method: 'PUT', body: JSON.stringify(reglages) })
      setReglages(reponse.reglages)
      setSucces('Paramètres enregistrés. Ils s\'appliquent immédiatement à toute la plateforme.')
    } catch (err) {
      setErreur(err.message)
    }
  }

  return (
    <main className="page">
      <Titre titre="Paramètres de la plateforme" sous="Ces réglages s'appliquent à toute la plateforme." />
      {erreur && <Alerte>{erreur}</Alerte>}
      {succes && <Badge ton="vert">{succes}</Badge>}
      <form onSubmit={enregistrer}>
        <div className="deux-colonnes">
          <Carte>
            <h2 className="petit-titre">Fichiers</h2>
            {champ('taille_max_document_mo', 'Taille maximale d\'un document', 'Mo')}
            {champ('taille_max_video_mo', 'Taille maximale d\'une vidéo', 'Mo')}
            <Champ id="types_fichiers" label="Types de fichiers autorisés (séparés par des virgules)">
              <input id="types_fichiers" value={reglages.types_fichiers} onChange={(e) => setReglages({ ...reglages, types_fichiers: e.target.value.toLowerCase().replace(/\s/g, '') })} />
            </Champ>
          </Carte>
          <Carte>
            <h2 className="petit-titre">Sessions</h2>
            {champ('duree_jeton_acces_minutes', 'Durée d\'une session active', 'minutes')}
            {champ('duree_jeton_rafraichissement_jours', 'Durée de reconnexion sans mot de passe', 'jours')}
          </Carte>
          <Carte>
            <h2 className="petit-titre">Conservation</h2>
            {champ('conservation_publications_ans', 'Conservation des publications', 'ans')}
            {champ('conservation_notifications_jours', 'Conservation des notifications', 'jours')}
            {champ('conservation_journaux_jours', 'Conservation des journaux de connexion', 'jours')}
          </Carte>
        </div>
        <button className="bouton-principal" type="submit">Enregistrer les paramètres</button>
      </form>
    </main>
  )
}

