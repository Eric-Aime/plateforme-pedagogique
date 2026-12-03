import { useCallback, useEffect, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import * as FileSystem from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { API_URL } from '../config'
import { jetonFrais, requete } from '../api'
import { Badge, Bouton, Carte, Champ, Erreur, Puce, Succes, T } from '../composants'
import { couleurs as c, polices } from '../theme'

const NIVEAUX = ['L1', 'L2', 'L3', 'M1', 'M2']
const TAILLE = 25
const LIBELLE = { actif: 'Actif', desactive: 'Désactivé', sans_promotion: 'Sans promotion' }
const TON = { actif: 'ok', desactive: 'neutre', sans_promotion: 'neutre' }

// Comptes des étudiants : recherche, filtres, pages de 25 et export (scolarité et administration)
export default function Comptes() {
  const [filtres, setFiltres] = useState({ niveau: '', parcours_id: '', statut: '', q: '' })
  const [texte, setTexte] = useState('')
  const [parcours, setParcours] = useState([])
  const [compteurs, setCompteurs] = useState(null)
  const [elements, setElements] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState('')

  const filtresUrl = useCallback(() => {
    const morceaux = ['role=ETUDIANT']
    Object.entries(filtres).forEach(([cle, valeur]) => {
      if (valeur) morceaux.push(`${cle}=${encodeURIComponent(valeur)}`)
    })
    return morceaux.join('&')
  }, [filtres])

  const charger = useCallback(async (pageDemandee, remplacer) => {
    setOccupe(true)
    setErreur('')
    try {
      const reponse = await requete(`/administration/comptes/recherche?${filtresUrl()}&page=${pageDemandee}&taille=${TAILLE}`)
      setTotal(reponse.total)
      setPage(pageDemandee)
      setElements((anciens) => (remplacer ? reponse.elements : [...anciens, ...reponse.elements]))
    } catch (e) {
      setErreur(e.message)
    } finally {
      setOccupe(false)
    }
  }, [filtresUrl])

  useEffect(() => {
    charger(1, true)
  }, [charger])

  useEffect(() => {
    requete('/administration/comptes/compteurs').then(setCompteurs).catch(() => {})
    requete('/administration/structure')
      .then((structure) => setParcours(structure.map((p) => ({ id: p.id, nom: p.nom }))))
      .catch(() => {})
  }, [])

  function changer(cle, valeur) {
    setFiltres((f) => ({ ...f, [cle]: valeur }))
  }

  async function exporter() {
    setErreur('')
    setSucces('')
    try {
      const jeton = await jetonFrais()
      const destination = `${FileSystem.cacheDirectory}comptes.csv`
      const reponse = await FileSystem.downloadAsync(`${API_URL}/administration/comptes/export?${filtresUrl()}`, destination, {
        headers: { Authorization: `Bearer ${jeton}` },
      })
      if (reponse.status !== 200) throw new Error('Export impossible pour le moment.')
      await Sharing.shareAsync(reponse.uri, { mimeType: 'text/csv', dialogTitle: 'Exporter les comptes' })
      setSucces('Export prêt à partager.')
    } catch (e) {
      setErreur(e.message)
    }
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.sable }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
      data={elements}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={
        <View style={{ gap: 12 }}>
          {compteurs ? (
            <Carte>
              <T style={estilos.titre}>{compteurs.etudiants} étudiant(s) · {compteurs.inscrits} inscrit(s) cette année</T>
              <T style={estilos.discret}>Sans promotion : {compteurs.sans_promotion}</T>
              <View style={estilos.puces}>
                {NIVEAUX.map((n) => (
                  <Puce
                    key={n}
                    texte={`${n} · ${compteurs.par_niveau[n] || 0}`}
                    actif={filtres.niveau === n}
                    onPress={() => changer('niveau', filtres.niveau === n ? '' : n)}
                  />
                ))}
              </View>
            </Carte>
          ) : null}
          <Carte>
            <Champ label="Nom, email ou matricule" value={texte} onChangeText={setTexte} />
            <Bouton titre="Rechercher" variante="secondaire" onPress={() => changer('q', texte.trim())} />
            <T style={estilos.label}>Parcours</T>
            <View style={estilos.puces}>
              <Puce texte="Tous" actif={!filtres.parcours_id} onPress={() => changer('parcours_id', '')} />
              {parcours.map((p) => (
                <Puce key={p.id} texte={p.nom} actif={filtres.parcours_id === p.id} onPress={() => changer('parcours_id', p.id)} />
              ))}
            </View>
            <T style={estilos.label}>Statut</T>
            <View style={estilos.puces}>
              {[['', 'Tous'], ['actif', 'Actifs'], ['desactive', 'Désactivés'], ['sans_promotion', 'Sans promotion']].map(([valeur, libelle]) => (
                <Puce key={valeur || 'tous'} texte={libelle} actif={filtres.statut === valeur} onPress={() => changer('statut', valeur)} />
              ))}
            </View>
            <Bouton titre="Exporter (CSV)" variante="secondaire" onPress={exporter} />
          </Carte>
          <Erreur texte={erreur} />
          <Succes texte={succes} />
          <T style={estilos.discret}>{total} compte(s) correspondent aux filtres.</T>
        </View>
      }
      renderItem={({ item }) => (
        <Carte>
          <T style={estilos.nom}>{item.prenom} {item.nom}</T>
          <T style={estilos.discret}>{item.email}{item.matricule ? ` · ${item.matricule}` : ''}</T>
          <View style={estilos.ligne}>
            <T style={estilos.discret}>{item.niveau ? `${item.niveau} · ${item.parcours}` : 'Aucune promotion'}</T>
            <Badge texte={LIBELLE[item.statut]} ton={TON[item.statut]} />
          </View>
        </Carte>
      )}
      ListFooterComponent={
        page * TAILLE < total ? (
          <Bouton titre={occupe ? 'Chargement…' : 'Charger plus'} variante="secondaire" onPress={() => charger(page + 1, false)} desactive={occupe} />
        ) : null
      }
      ListEmptyComponent={occupe ? null : <T style={estilos.discret}>Aucun compte pour ces filtres.</T>}
    />
  )
}

const estilos = StyleSheet.create({
  titre: { fontFamily: polices.bold, fontSize: 15, color: c.encre, marginBottom: 4 },
  discret: { fontSize: 13, color: c.discret, marginTop: 2 },
  label: { fontFamily: polices.semi, fontSize: 13, color: c.discret, marginTop: 4, marginBottom: 6 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  nom: { fontFamily: polices.semi, fontSize: 15, color: c.encre },
  ligne: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
})
