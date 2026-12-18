import { useState } from 'react'
import { Alerte, Carte, Champ } from '../composants.jsx'
import { requete, useDonnees } from '../api.js'

// Corrections faites par la personne elle-même : nom, prénom, numéro (étudiant) ou matricule, promotion (étudiant), adresse électronique (avec code)
export default function ModifierProfil() {
  const moi = useDonnees(() => requete('/auth/moi'))
  const promotions = useDonnees(() => requete('/auth/promotions'))
  const estEtudiant = moi.donnees?.role === 'ETUDIANT'
  const promotionActuelle = moi.donnees?.promotion
  const libelleNumero = estEtudiant ? "Numéro d'inscription" : 'Matricule'
  const [ouvert, setOuvert] = useState(false)
  const [forme, setForme] = useState(null)
  const [nouveau, setNouveau] = useState('')
  const [code, setCode] = useState('')
  const [etapeCourriel, setEtapeCourriel] = useState('saisie')
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')

  const valeurs = forme ?? {
    nom: moi.donnees?.nom ?? '',
    prenom: moi.donnees?.prenom ?? '',
    matricule: moi.donnees?.matricule ?? '',
    promotion_id: promotionActuelle?.id ?? '',
  }
  const modifier = (cle) => (e) => setForme({ ...valeurs, [cle]: e.target.value })

  async function enregistrer(e) {
    e.preventDefault()
    setErreur('')
    setSucces('')
    try {
      await requete('/auth/moi', {
        method: 'PATCH',
        body: JSON.stringify({
          nom: valeurs.nom,
          prenom: valeurs.prenom,
          matricule: valeurs.matricule || null,
          promotion_id: estEtudiant && valeurs.promotion_id ? valeurs.promotion_id : undefined,
        }),
      })
      setSucces('Informations enregistrées. Actualisez la page pour voir le nouveau nom dans le bandeau.')
      setForme(null)
      moi.recharger()
    } catch (err) {
      setErreur(err.message)
    }
  }

  async function demanderCode() {
    setErreur('')
    setSucces('')
    try {
      await requete('/auth/moi/courriel/demander', { method: 'POST', body: JSON.stringify({ email: nouveau }) })
      setEtapeCourriel('code')
      setSucces(`Un code a été envoyé à ${nouveau}.`)
    } catch (err) {
      setErreur(err.message)
    }
  }

  async function confirmerCode() {
    setErreur('')
    setSucces('')
    try {
      await requete('/auth/moi/courriel/confirmer', { method: 'POST', body: JSON.stringify({ email: nouveau, code }) })
      setSucces('Adresse électronique mise à jour.')
      setEtapeCourriel('saisie')
      setNouveau('')
      setCode('')
      moi.recharger()
    } catch (err) {
      setErreur(err.message)
    }
  }

  return (
    <Carte>
      <h2 className="petit-titre">Mes informations</h2>
      <p className="discret">{moi.donnees?.prenom} {moi.donnees?.nom}{moi.donnees?.matricule ? ` · ${estEtudiant ? 'numéro' : 'matricule'} ${moi.donnees.matricule}` : ''}</p>
      {estEtudiant && (
        <p className="discret">
          Promotion : {promotionActuelle ? `${promotionActuelle.parcours} · ${promotionActuelle.niveau} · ${promotionActuelle.annee_academique}` : 'aucune pour cette année'}
        </p>
      )}
      <p className="discret">Adresse électronique : {moi.donnees?.email}</p>
      {succes && <Alerte ton="succes">{succes}</Alerte>}
      {!ouvert ? (
        <button className="bouton-principal" type="button" onClick={() => { setOuvert(true); setSucces(''); setErreur('') }}>
          Modifier mes informations
        </button>
      ) : (
        <>
          {erreur && <Alerte>{erreur}</Alerte>}
          <form className="colonne" onSubmit={enregistrer}>
            <Champ id="pm-nom" label="Nom">
              <input id="pm-nom" value={valeurs.nom} onChange={modifier('nom')} required />
            </Champ>
            <Champ id="pm-prenom" label="Prénom">
              <input id="pm-prenom" value={valeurs.prenom} onChange={modifier('prenom')} required />
            </Champ>
            <Champ id="pm-numero" label={libelleNumero}>
              <input id="pm-numero" value={valeurs.matricule} onChange={modifier('matricule')} minLength={3} maxLength={20} />
            </Champ>
            {estEtudiant && (
              <Champ id="pm-promotion" label="Promotion (année courante)">
                <select id="pm-promotion" value={valeurs.promotion_id} onChange={modifier('promotion_id')}>
                  <option value="">Choisir une promotion</option>
                  {(promotions.donnees ?? []).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </Champ>
            )}
            <button className="bouton-principal" type="submit">Enregistrer</button>
          </form>
          <h3 className="petit-titre">Changer d'adresse électronique</h3>
          <p className="discret">Un code à 6 chiffres est envoyé à la nouvelle adresse pour la confirmer.</p>
          {etapeCourriel === 'saisie' ? (
            <form className="formulaire-ligne" onSubmit={(e) => { e.preventDefault(); demanderCode() }}>
              <input type="email" placeholder="Nouvelle adresse" value={nouveau} onChange={(e) => setNouveau(e.target.value)} required />
              <button className="bouton-secondaire" type="submit">Recevoir un code</button>
            </form>
          ) : (
            <form className="formulaire-ligne" onSubmit={(e) => { e.preventDefault(); confirmerCode() }}>
              <input inputMode="numeric" maxLength={6} placeholder="Code à 6 chiffres" value={code} onChange={(e) => setCode(e.target.value)} required />
              <button className="bouton-principal" type="submit">Confirmer</button>
            </form>
          )}
          <button className="bouton-secondaire" type="button" onClick={() => { setOuvert(false); setForme(null) }}>Fermer</button>
        </>
      )}
    </Carte>
  )
}
