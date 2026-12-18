import ModifierProfil from './ModifierProfil.jsx'
import HistoriqueConnexions from './HistoriqueConnexions.jsx'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { Alerte, Avatar, Badge, Carte, Titre } from '../composants.jsx'
import { formatDate, requete, telecharger, useDonnees } from '../api.js'
import { libellesRole } from '../donnees.js'

export default function Profil() {
  const { session } = useAuth()
  const appareils = useDonnees(() => requete('/appareils'))
  const apk = useDonnees(() => requete('/telechargements/application-android', {}, false))
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [version, setVersion] = useState(0)
  const initiales = `${session.prenom?.[0] ?? ''}${session.nom?.[0] ?? ''}`.toUpperCase()

  async function televerser(evenement) {
    const fichier = evenement.target.files[0]
    if (!fichier) return
    setErreur('')
    setSucces('')
    const formulaire = new FormData()
    formulaire.append('fichier', fichier)
    try {
      await requete('/profil/photo', { method: 'POST', body: formulaire })
      setVersion((v) => v + 1)
      setSucces('Photo mise à jour.')
    } catch (e) {
      setErreur(e.message)
    } finally {
      evenement.target.value = ''
    }
  }

  async function supprimerPhoto() {
    setErreur('')
    setSucces('')
    try {
      await requete('/profil/photo', { method: 'DELETE' })
      setVersion((v) => v + 1)
      setSucces('Photo supprimée.')
    } catch (e) {
      setErreur(e.message)
    }
  }

  async function revoquer(id) {
    setErreur('')
    try {
      await requete(`/appareils/${id}/revoquer`, { method: 'POST' })
      appareils.recharger()
    } catch (e) {
      setErreur(e.message)
    }
  }

  async function telechargerApk() {
    setErreur('')
    try {
      await telecharger('/telechargements/application-android/fichier', 'plateforme.apk')
    } catch (e) {
      setErreur(e.message)
    }
  }

  return (
    <main className="page">
      <Titre titre="Mon profil" sous="Photo facultative : sans photo, vos initiales s'affichent." />
      {erreur && <Alerte>{erreur}</Alerte>}
      {succes && <Alerte ton="succes">{succes}</Alerte>}
      <div className="deux-colonnes">
        <Carte className="centre">
          <Avatar utilisateurId={session.id} initiales={initiales} taille={140} version={version} />
          <h2 className="petit-titre">{session.prenom} {session.nom}</h2>
          <Badge>{libellesRole[session.role]}</Badge>
          {session.matricule && <p className="discret">Matricule {session.matricule}</p>}
          <p className="discret">{session.email}</p>
          <label className="bouton-secondaire lien-fichier">
            Changer la photo
            <input type="file" accept="image/jpeg,image/png" onChange={televerser} hidden />
          </label>
          <button className="lien" onClick={supprimerPhoto}>Supprimer la photo</button>
        </Carte>
        <div className="colonne">
          <ModifierProfil />
          <Carte>
            <h2 className="petit-titre">Application Android</h2>
            <div className="ligne">
              <div>
                <strong>{apk.donnees ? `Version ${apk.donnees.version}` : 'Bientôt disponible'}</strong>
                {apk.donnees && <p className="discret">{Math.round(apk.donnees.taille_octets / 1048576)} Mo · SHA-256 : {apk.donnees.sha256.slice(0, 12)}…</p>}
              </div>
              {apk.donnees && <button className="bouton-principal" onClick={telechargerApk}>Télécharger l'APK</button>}
            </div>
          </Carte>
          <Carte>
            <h2 className="petit-titre">Mot de passe</h2>
            <p className="discret">Pour changer votre mot de passe, un code à 6 chiffres vous sera envoyé par courriel.</p>
            <Link className="bouton-secondaire" to="/mot-de-passe-oublie">Changer le mot de passe</Link>
          </Carte>
          <Carte>
            <h2 className="petit-titre">Appareils actuellement connectés</h2>
            {appareils.chargement && <p className="discret">Chargement…</p>}
            {appareils.erreur && <Alerte>{appareils.erreur}</Alerte>}
            {(appareils.donnees || []).filter((a) => a.session_active).map((a) => (
              <div key={a.id} className="ligne">
                <div>
                  <strong>{a.libelle || 'Appareil'} ({a.plateforme})</strong>
                  <p className="discret">Dernière connexion le {formatDate(a.enregistre_le)}</p>
                </div>
                {a.session_active
                  ? <button className="bouton-secondaire" onClick={() => revoquer(a.id)}>Révoquer</button>
                  : <Badge>Session fermée</Badge>}
              </div>
            ))}
            <p className="discret">Révoquer un appareil met fin à sa session.</p>
          </Carte>
        </div>
      </div>
      <HistoriqueConnexions />
    </main>
  )
}
