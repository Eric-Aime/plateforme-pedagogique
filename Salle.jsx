import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alerte, Titre } from '../composants.jsx'
import { requete } from '../api.js'

export default function Salle() {
  const { id } = useParams()
  const [salle, setSalle] = useState(null)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    let actif = true
    requete(`/cours-virtuels/${id}/rejoindre`, { method: 'POST' })
      .then((donnees) => {
        if (actif) setSalle(donnees)
      })
      .catch((e) => {
        if (actif) setErreur(e.message)
      })
    return () => {
      actif = false
      // La présence est clôturée quand on quitte la salle
      requete(`/cours-virtuels/${id}/quitter`, { method: 'POST' }).catch(() => {})
    }
  }, [id])

  const adresse = salle ? (salle.jeton ? `${salle.url}?jwt=${salle.jeton}` : salle.url) : null

  return (
    <main className="page">
      <Titre titre="Salle de cours" sous="Votre présence est enregistrée automatiquement.">
        <Link className="bouton-secondaire" to="/cours-virtuels">Quitter</Link>
      </Titre>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!salle && !erreur && <p className="discret">Connexion à la salle…</p>}
      {adresse && (
        <iframe className="iframe-salle" title="Salle de cours" src={adresse} allow="camera; microphone; display-capture; fullscreen" />
      )}
    </main>
  )
}
