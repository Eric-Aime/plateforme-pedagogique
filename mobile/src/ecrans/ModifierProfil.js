import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { useAuth } from '../AuthContext'
import { requete } from '../api'
import { Bouton, Carte, Champ, Erreur, Succes, T } from '../composants'
import { couleurs as c, polices } from '../theme'

// Corrections faites par la personne elle-même : nom, prénom, numéro d'inscription, adresse électronique (avec code)
export default function ModifierProfil() {
  const { session } = useAuth()
  const [nom, setNom] = useState(session.nom || '')
  const [prenom, setPrenom] = useState(session.prenom || '')
  const [numero, setNumero] = useState(session.matricule || '')
  const [courriel, setCourriel] = useState('')
  const [code, setCode] = useState('')
  const [etapeCourriel, setEtapeCourriel] = useState('saisie')
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')
  const [occupe, setOccupe] = useState(false)

  async function enregistrer() {
    setErreur('')
    setSucces('')
    setOccupe(true)
    try {
      await requete('/auth/moi', { methode: 'PATCH', corps: { nom, prenom, matricule: numero || null } })
      setSucces('Informations enregistrées. Relancez l\'application pour voir le nouveau nom partout.')
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  async function demanderCode() {
    setErreur('')
    setSucces('')
    try {
      await requete('/auth/moi/courriel/demander', { methode: 'POST', corps: { email: courriel.trim() } })
      setEtapeCourriel('code')
      setSucces(`Un code a été envoyé à ${courriel.trim()}.`)
    } catch (e) {
      setErreur(e.message)
    }
  }

  async function confirmerCode() {
    setErreur('')
    setSucces('')
    try {
      await requete('/auth/moi/courriel/confirmer', { methode: 'POST', corps: { email: courriel.trim(), code } })
      setSucces('Adresse électronique mise à jour.')
      setEtapeCourriel('saisie')
      setCourriel('')
      setCode('')
    } catch (e) {
      setErreur(e.message)
    }
  }

  return (
    <Carte>
      <T style={estilos.titre}>Mes informations</T>
      <T style={estilos.discret}>Corrigez une faute de frappe ou un changement de situation. Une nouvelle adresse doit être confirmée par un code.</T>
      <Erreur texte={erreur} />
      <Succes texte={succes} />
      <Champ label="Nom" value={nom} onChangeText={setNom} />
      <Champ label="Prénom" value={prenom} onChangeText={setPrenom} />
      <Champ label="Numéro d'inscription" value={numero} onChangeText={setNumero} autoCapitalize="characters" />
      <Bouton titre={occupe ? 'Enregistrement…' : 'Enregistrer'} onPress={enregistrer} desactive={occupe} />
      <T style={estilos.label}>Adresse actuelle : {session.email}</T>
      {etapeCourriel === 'saisie' ? (
        <>
          <Champ label="Nouvelle adresse électronique" value={courriel} onChangeText={setCourriel} keyboardType="email-address" autoCapitalize="none" />
          <Bouton titre="Recevoir un code" variante="secondaire" onPress={demanderCode} />
        </>
      ) : (
        <>
          <Champ label="Code à 6 chiffres" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
          <Bouton titre="Confirmer la nouvelle adresse" onPress={confirmerCode} />
        </>
      )}
    </Carte>
  )
}

const estilos = StyleSheet.create({
  titre: { fontFamily: polices.bold, fontSize: 16, color: c.encre, marginBottom: 4 },
  discret: { fontSize: 13, color: c.discret, marginBottom: 10 },
  label: { fontSize: 13, color: c.discret, marginVertical: 8 },
})
