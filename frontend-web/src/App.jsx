import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth.jsx'
import { MiseEnPage } from './composants.jsx'
import Accueil from './pages/Accueil.jsx'
import Connexion from './pages/Connexion.jsx'
import Inscription from './pages/Inscription.jsx'
import MotDePasseOublie from './pages/MotDePasseOublie.jsx'
import CoursVirtuels from './pages/CoursVirtuels.jsx'
import Salle from './pages/Salle.jsx'
import Profil from './pages/Profil.jsx'
import Etats, { AccesRefuse } from './pages/Etats.jsx'
import { FicheEnseignant, Publications } from './pages/etudiant.jsx'
import { Animer, Diffusion, MesPublications, Planifier, Publier } from './pages/enseignant.jsx'
import { Annonce, Comptes, Parametres, Structure } from './pages/scolarite.jsx'

const ETUDIANT = ['ETUDIANT']
const ENSEIGNANT = ['ENSEIGNANT']
const GESTION = ['SCOLARITE', 'ADMIN']
const ADMIN = ['ADMIN']

function Autorise({ roles, children }) {
  const { session } = useAuth()
  return roles.includes(session.role) ? children : <Navigate to="/acces-refuse" replace />
}

function reserve(roles, element) {
  return <Autorise roles={roles}>{element}</Autorise>
}

export default function App() {
  const { session, chargement } = useAuth()

  if (chargement) return <p className="page discret">Chargement…</p>

  if (!session) {
    return (
      <Routes>
        <Route path="/connexion" element={<Connexion />} />
        <Route path="/inscription" element={<Inscription />} />
        <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
        <Route path="*" element={<Navigate to="/connexion" replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path="/connexion" element={<Navigate to="/" replace />} />
      <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
      <Route element={<MiseEnPage />}>
        <Route index element={<Accueil />} />
        <Route path="publications" element={reserve(ETUDIANT, <Publications />)} />
        <Route path="fiche/:id" element={reserve(ETUDIANT, <FicheEnseignant />)} />
        <Route path="mes-publications" element={reserve(ENSEIGNANT, <MesPublications />)} />
        <Route path="publier" element={reserve(ENSEIGNANT, <Publier />)} />
        <Route path="diffusion" element={reserve(ENSEIGNANT, <Diffusion />)} />
        <Route path="planifier" element={reserve(ENSEIGNANT, <Planifier />)} />
        <Route path="animer/:id" element={reserve(ENSEIGNANT, <Animer />)} />
        <Route path="cours-virtuels" element={<CoursVirtuels />} />
        <Route path="salle/:id" element={<Salle />} />
        <Route path="annonces" element={reserve(GESTION, <Annonce />)} />
        <Route path="comptes" element={reserve(GESTION, <Comptes />)} />
        <Route path="structure" element={reserve(GESTION, <Structure />)} />
        <Route path="parametres" element={reserve(ADMIN, <Parametres />)} />
        <Route path="profil" element={<Profil />} />
        <Route path="etats" element={<Etats />} />
        <Route path="acces-refuse" element={<AccesRefuse />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
