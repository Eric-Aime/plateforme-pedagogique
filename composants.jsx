import { useEffect, useState } from 'react'
import { obtenirUrlBlob } from './api.js'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { libellesRole, navigationParRole } from './donnees.js'

const tons = { vert: 'badge-vert', gris: 'badge-gris', rouge: 'badge-rouge', orange: 'badge-orange', ambre: 'badge-ambre', bleu: 'badge-bleu' }

export function Badge({ ton = 'gris', className = '', children }) {
  return <span className={`badge ${tons[ton]} ${className}`}>{children}</span>
}

export function Carte({ className = '', children }) {
  return <section className={`carte ${className}`}>{children}</section>
}

export function Alerte({ ton = 'erreur', children }) {
  return <div className={`alerte alerte-${ton}`} role="alert">{children}</div>
}

export function Progression({ valeur }) {
  return (
    <div className="barre" role="progressbar" aria-valuenow={valeur} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${valeur}%` }} />
    </div>
  )
}

export function Segment({ nom, options, valeur, onChange }) {
  return (
    <div className="segment" role="group" aria-label={nom}>
      {options.map((option) => (
        <button key={option} type="button" aria-pressed={option === valeur} className={option === valeur ? 'on' : ''} onClick={() => onChange(option)}>
          {option}
        </button>
      ))}
    </div>
  )
}

export function Champ({ id, label, children }) {
  return (
    <div className="champ">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  )
}

export function Titre({ titre, sous, children }) {
  return (
    <div className="titre-page">
      <div>
        <h1>{titre}</h1>
        {sous && <p className="discret">{sous}</p>}
      </div>
      {children}
    </div>
  )
}

// Compteur qui monte jusqu'à sa valeur ; sans animation si l'appareil demande de réduire les animations
export function Compteur({ valeur, suffixe = '' }) {
  const [affiche, setAffiche] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAffiche(valeur)
      return
    }
    const debut = performance.now()
    const duree = 900
    let cadre
    function etape(instant) {
      const t = Math.min((instant - debut) / duree, 1)
      setAffiche(Math.round(valeur * (1 - Math.pow(1 - t, 3))))
      if (t < 1) cadre = requestAnimationFrame(etape)
    }
    cadre = requestAnimationFrame(etape)
    return () => cancelAnimationFrame(cadre)
  }, [valeur])

  return <>{affiche}{suffixe}</>
}

export function MiseEnPage() {
  const { session, deconnecter } = useAuth()
  const naviguer = useNavigate()
  const localisation = useLocation()
  const liens = navigationParRole[session.role]

  function sortir() {
    deconnecter()
    naviguer('/connexion')
  }

  return (
    <>
      <header className="entete">
        <strong>Plateforme pédagogique</strong>
        <nav aria-label="Navigation principale">
          {liens.map(([chemin, libelle]) => (
            <NavLink key={chemin} to={chemin} end={chemin === '/'}>{libelle}</NavLink>
          ))}
        </nav>
        <span className="role">{libellesRole[session.role]}</span>
        <button className="bouton-secondaire" onClick={sortir}>Se déconnecter</button>
      </header>
      {/* La clé change à chaque page : l'animation d'entrée se rejoue à chaque navigation */}
      <div key={localisation.pathname} className="page-anim">
        <Outlet />
      </div>
    </>
  )
}

// Photo de profil si elle existe, sinon les initiales
export function Avatar({ utilisateurId, initiales, taille = 140, version = 0 }) {
  const [url, setUrl] = useState(null)

  useEffect(() => {
    if (!utilisateurId) return undefined
    let actif = true
    let urlCourante = null
    obtenirUrlBlob(`/profil/photo/${utilisateurId}`).then((u) => {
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
  }, [utilisateurId, version])

  if (url) {
    return <img className="avatar" src={url} alt="Photo de profil" style={{ width: taille, height: taille, borderRadius: '50%', objectFit: 'cover' }} />
  }
  return <div className="avatar" style={{ width: taille, height: taille, borderRadius: '50%' }}>{initiales}</div>
}
