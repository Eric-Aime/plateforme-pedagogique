import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { requete } from '../api'
import { useAuth } from '../AuthContext'
import { Bouton, Carte, Champ, Erreur, Lien, Puce, Succes, T, Titre } from '../composants'
import { couleurs as c, polices } from '../theme'

// Écran de connexion tel que dessiné : bandeau bleu marine, carte qui le chevauche
export function Connexion({ navigation }) {
  const { connecter } = useAuth()
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [voir, setVoir] = useState(false)
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)

  async function valider() {
    setErreur('')
    setOccupe(true)
    try {
      await connecter(email.trim(), motDePasse)
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  return (
    <ScrollView style={{ backgroundColor: c.sable }} contentContainerStyle={{ paddingBottom: 24 }}>
      <View style={estilos.bandeau}>
        <T style={estilos.bandeauTitre}>On va tous réussir.</T>
        <T style={estilos.bandeauTexte}>Cours, devoirs et annonces, même en connexion limitée.</T>
      </View>
      <View style={estilos.carte}>
        <T style={estilos.titreCarte}>Connexion</T>
        <Erreur texte={erreur} />
        <Champ label="Adresse électronique" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="prenom.nom@etablissement.mg" />
        <Champ label="Mot de passe" value={motDePasse} onChangeText={setMotDePasse} secureTextEntry={!voir} placeholder="Votre mot de passe" />
        <Pressable onPress={() => setVoir(!voir)} accessibilityRole="button" style={{ alignSelf: 'flex-end' }}>
          <T style={estilos.afficher}>{voir ? 'Masquer' : 'Afficher'}</T>
        </Pressable>
        <Bouton titre={occupe ? 'Connexion…' : 'Se connecter'} onPress={valider} desactive={occupe} />
        <Lien texte="Créer mon compte" onPress={() => navigation.navigate('Inscription')} />
        <Lien texte="Mot de passe oublié ?" onPress={() => navigation.navigate('MotDePasseOublie')} />
      </View>
      <View style={estilos.info}>
        <T style={estilos.infoTexte}>Pas de connexion ? Ouvrez votre session existante : vos données synchronisées restent consultables.</T>
      </View>
    </ScrollView>
  )
}

const conteneur = { padding: 16, flexGrow: 1, justifyContent: 'center', backgroundColor: c.sable }

export function Inscription({ navigation }) {
  const [etape, setEtape] = useState('formulaire')
  const [donnees, setDonnees] = useState({ email: '', nom: '', prenom: '', numero_inscription: '', mot_de_passe: '', promotion_id: '' })
  const [promotions, setPromotions] = useState([])
  const [code, setCode] = useState('')
  const [erreur, setErreur] = useState('')
  const [info, setInfo] = useState('')
  const [occupe, setOccupe] = useState(false)

  useEffect(() => {
    requete('/auth/promotions').then(setPromotions).catch(() => setErreur('Impossible de charger les promotions.'))
  }, [])

  async function envoyer() {
    if (!donnees.promotion_id) {
      setErreur('Choisissez votre promotion.')
      return
    }
    setErreur('')
    setOccupe(true)
    try {
      await requete('/auth/inscription', { methode: 'POST', corps: donnees })
      setInfo(`Un code à 6 chiffres vient d'être envoyé à ${donnees.email}.`)
      setEtape('code')
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  async function verifier() {
    setErreur('')
    setOccupe(true)
    try {
      await requete('/auth/inscription/verifier', { methode: 'POST', corps: { email: donnees.email, code } })
      setEtape('termine')
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  if (etape === 'termine') {
    return (
      <View style={{ flex: 1, backgroundColor: c.sable, padding: 16 }}>
        <Carte>
          <T style={{ fontFamily: polices.bold, fontSize: 18, color: c.encre, marginBottom: 6 }}>Compte activé</T>
          <T style={{ fontSize: 14, color: c.discret, marginBottom: 12 }}>Vous pouvez maintenant vous connecter.</T>
          <Bouton titre="Se connecter" onPress={() => navigation.navigate('Connexion')} />
        </Carte>
      </View>
    )
  }

  if (etape === 'code') {
    return (
      <View style={{ flex: 1, backgroundColor: c.sable, padding: 16 }}>
        <Carte>
          <Titre texte="Vérifiez votre adresse" />
          {info ? <Succes texte={info} /> : null}
          <Erreur texte={erreur} />
          <Champ label="Code à 6 chiffres" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
          <Bouton titre={occupe ? 'Vérification…' : 'Valider mon compte'} onPress={verifier} desactive={occupe} />
          <Lien texte="Renvoyer le code" onPress={envoyer} />
        </Carte>
      </View>
    )
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.sable, padding: 16 }}>
      <Carte>
        <Titre texte="Créer mon compte" />
        <Erreur texte={erreur} />
        <Champ label="Adresse électronique" value={donnees.email} onChangeText={(v) => setDonnees({ ...donnees, email: v })} keyboardType="email-address" autoCapitalize="none" />
        <Champ label="Nom" value={donnees.nom} onChangeText={(v) => setDonnees({ ...donnees, nom: v })} />
        <Champ label="Prénom" value={donnees.prenom} onChangeText={(v) => setDonnees({ ...donnees, prenom: v })} />
        <Champ label="Numéro d'inscription" value={donnees.numero_inscription} onChangeText={(v) => setDonnees({ ...donnees, numero_inscription: v })} autoCapitalize="characters" />
        <T style={{ fontFamily: polices.semi, fontSize: 13, color: c.discret, marginBottom: 6 }}>Ma promotion</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {promotions.map((p) => (
            <Puce key={p.id} texte={p.label} actif={donnees.promotion_id === p.id} onPress={() => setDonnees({ ...donnees, promotion_id: p.id })} />
          ))}
        </View>
        <Champ label="Mot de passe" value={donnees.mot_de_passe} onChangeText={(v) => setDonnees({ ...donnees, mot_de_passe: v })} secureTextEntry />
        <Bouton titre={occupe ? 'Envoi…' : 'Recevoir mon code'} onPress={envoyer} desactive={occupe} />
        <Lien texte="Déjà inscrit ? Se connecter" onPress={() => navigation.navigate('Connexion')} />
      </Carte>
    </View>
  )
}

export function MotDePasseOublie({ navigation }) {
  const [etape, setEtape] = useState('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [nouveau, setNouveau] = useState('')
  const [erreur, setErreur] = useState('')
  const [occupe, setOccupe] = useState(false)

  async function demander() {
    setErreur('')
    setOccupe(true)
    try {
      await requete('/auth/mot-de-passe/oublie', { methode: 'POST', corps: { email: email.trim() } })
      setEtape('code')
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  async function reinitialiser() {
    setErreur('')
    setOccupe(true)
    try {
      await requete('/auth/mot-de-passe/reinitialiser', { methode: 'POST', corps: { email: email.trim(), code, nouveau_mot_de_passe: nouveau } })
      setEtape('termine')
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }

  if (etape === 'termine') {
    return (
      <ScrollView contentContainerStyle={conteneur}>
        <Carte>
          <Succes texte="Mot de passe modifié. Reconnectez-vous." />
          <Bouton titre="Se connecter" onPress={() => navigation.navigate('Connexion')} />
        </Carte>
      </ScrollView>
    )
  }

  if (etape === 'code') {
    return (
      <ScrollView contentContainerStyle={conteneur}>
        <Carte>
          <Erreur texte={erreur} />
          <Champ label="Code à 6 chiffres" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} />
          <Champ label="Nouveau mot de passe" value={nouveau} onChangeText={setNouveau} secureTextEntry />
          <Bouton titre={occupe ? 'Enregistrement…' : 'Enregistrer'} onPress={reinitialiser} desactive={occupe} />
        </Carte>
      </ScrollView>
    )
  }

  return (
    <ScrollView contentContainerStyle={conteneur}>
      <Titre texte="Mot de passe oublié" sous="Un code à 6 chiffres vous sera envoyé par courriel." />
      <Carte>
        <Erreur texte={erreur} />
        <Champ label="Adresse électronique" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Bouton titre={occupe ? 'Envoi…' : 'Envoyer le code'} onPress={demander} desactive={occupe} />
      </Carte>
    </ScrollView>
  )
}

const estilos = StyleSheet.create({
  bandeau: { backgroundColor: c.encre, paddingTop: 48, paddingHorizontal: 24, paddingBottom: 72 },
  bandeauTitre: { fontFamily: polices.bold, fontSize: 26, color: c.blanc, lineHeight: 30, marginBottom: 8 },
  bandeauTexte: { fontFamily: polices.regular, fontSize: 14, color: '#D5DCE6', lineHeight: 21 },
  carte: { backgroundColor: c.blanc, borderWidth: 1, borderColor: c.bordure, borderRadius: 16, marginTop: -48, marginHorizontal: 20, padding: 22, gap: 8 },
  titreCarte: { fontFamily: polices.bold, fontSize: 22, color: c.encre, marginBottom: 4 },
  afficher: { fontFamily: polices.semi, fontSize: 13, color: c.teal, paddingVertical: 4 },
  info: { marginTop: 24, marginHorizontal: 20, backgroundColor: c.tealClair, borderWidth: 1, borderColor: c.tealBordure, borderRadius: 10, padding: 12 },
  infoTexte: { fontSize: 13, color: '#1F3A36', lineHeight: 19 },
})
