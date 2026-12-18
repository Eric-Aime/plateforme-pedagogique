import { Link } from 'react-router-dom'
import { Alerte, Badge, Carte, Progression, Titre } from '../composants.jsx'

export function AccesRefuse() {
  return (
    <main className="page">
      <Titre titre="Accès refusé" sous="Vos droits sont contrôlés à chaque requête, selon votre rôle." />
      <Carte>
        <p>Cette page n'est pas accessible avec votre rôle.</p>
        <Link className="bouton-principal" to="/">Retour à l'accueil</Link>
      </Carte>
    </main>
  )
}

export default function Etats() {
  return (
    <main className="page">
      <Titre titre="États et cas particuliers" sous="Ce que l'utilisateur voit quand quelque chose ne se passe pas comme prévu." />
      <div className="grille">
        <Carte><Badge>Liste vide</Badge><h2 className="petit-titre">Aucune publication</h2><p className="etat-vide">Les publications apparaissent après la prochaine synchronisation.</p></Carte>
        <Carte><Badge ton="rouge">Fichier refusé</Badge><h2 className="petit-titre">Type non autorisé</h2><Alerte>demo_cart.avi n'est pas un type autorisé. Formats acceptés : PDF, DOCX, PPTX, MP4, JPG, PNG.</Alerte></Carte>
        <Carte><Badge ton="ambre">Téléversement interrompu</Badge><h2 className="petit-titre">Connexion perdue à 62 %</h2><Progression valeur={62} /><Alerte ton="avertissement">En attente du réseau. L'envoi reprendra au dernier bloc reçu.</Alerte></Carte>
        <Carte><Badge ton="ambre">Synchronisation partielle</Badge><h2 className="petit-titre">14 éléments reçus sur 20</h2><Alerte ton="avertissement">Les données déjà reçues restent consultables.</Alerte></Carte>
        <Carte><Badge ton="rouge">Empreinte différente</Badge><h2 className="petit-titre">Fichier rejeté</h2><Alerte>L'empreinte SHA-256 ne correspond pas. Le fichier sera téléchargé à nouveau.</Alerte></Carte>
        <Carte><Badge>Publication retirée</Badge><h2 className="petit-titre">Retirée par son auteur</h2><Alerte ton="info">Elle disparaîtra de votre appareil à la prochaine synchronisation.</Alerte></Carte>
      </div>
    </main>
  )
}
