import { useEffect, useRef } from 'react'
import { Animated, Easing, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { couleurs as c, polices } from './theme'

// Texte de base : police Inter et couleur du design
export function T({ style, ...props }) {
  return <Text maxFontSizeMultiplier={1.15} style={[estilos.texte, style]} {...props} />
}

export function formatDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  const deux = (n) => String(n).padStart(2, '0')
  return `${deux(d.getDate())}/${deux(d.getMonth() + 1)} ${deux(d.getHours())}:${deux(d.getMinutes())}`
}

// Écran de chargement animé aux couleurs de l'application : capuchon qui flotte, barre de progression, points
export function Chargement() {
  const flottement = useRef(new Animated.Value(0)).current
  const remplissage = useRef(new Animated.Value(0)).current
  const points = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current

  useEffect(() => {
    const boucleFlottement = Animated.loop(
      Animated.sequence([
        Animated.timing(flottement, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(flottement, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    )
    const boucleBarre = Animated.loop(
      Animated.sequence([
        Animated.timing(remplissage, { toValue: 1, duration: 2200, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        Animated.timing(remplissage, { toValue: 0, duration: 250, useNativeDriver: false }),
      ]),
    )
    const boucleDots = points.map((valeur, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 200),
          Animated.timing(valeur, { toValue: 1, duration: 350, useNativeDriver: true }),
          Animated.timing(valeur, { toValue: 0, duration: 350, useNativeDriver: true }),
          Animated.delay(500 - i * 200),
        ]),
      ),
    )
    boucleFlottement.start()
    boucleBarre.start()
    boucleDots.forEach((b) => b.start())
    return () => {
      boucleFlottement.stop()
      boucleBarre.stop()
      boucleDots.forEach((b) => b.stop())
    }
  }, [])

  const monte = flottement.interpolate({ inputRange: [0, 1], outputRange: [6, -10] })
  const grossit = flottement.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] })
  const largeur = remplissage.interpolate({ inputRange: [0, 1], outputRange: ['4%', '96%'] })

  return (
    <View style={estilosChargement.racine}>
      <Animated.View style={{ transform: [{ translateY: monte }, { scale: grossit }], marginBottom: 28 }}>
        <Image source={require('../assets/logo-teal.png')} style={estilosChargement.logo} resizeMode="contain" />
      </Animated.View>
      <T style={estilosChargement.titre}>Plateforme pédagogique</T>
      <View style={estilosChargement.barre}>
        <Animated.View style={[estilosChargement.barreRemplie, { width: largeur }]} />
      </View>
      <View style={estilosChargement.ligneDots}>
        {points.map((valeur, i) => (
          <Animated.View
            key={i}
            style={[
              estilosChargement.dot,
              {
                opacity: valeur.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
                transform: [{ translateY: valeur.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }],
              },
            ]}
          />
        ))}
      </View>
    </View>
  )
}

const estilosChargement = StyleSheet.create({
  racine: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.sable, padding: 32 },
  logo: { width: 140, height: 140 },
  titre: { fontFamily: polices.bold, fontSize: 18, color: c.encre, marginBottom: 22 },
  barre: { width: 220, height: 10, borderRadius: 5, backgroundColor: c.tealClair, overflow: 'hidden' },
  barreRemplie: { height: '100%', borderRadius: 5, backgroundColor: c.teal },
  ligneDots: { flexDirection: 'row', marginTop: 18 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.teal, marginHorizontal: 4 },
})

export function Carte({ children, style }) {
  return <View style={[estilos.carte, style]}>{children}</View>
}

export function Titre({ texte, sous }) {
  return (
    <View style={estilos.titre}>
      <T style={estilos.titreTexte}>{texte}</T>
      {sous ? <T style={estilos.sous}>{sous}</T> : null}
    </View>
  )
}

export function Bouton({ titre, onPress, variante = 'principal', desactive = false }) {
  const secondaire = variante === 'secondaire'
  const danger = variante === 'danger'
  const couleurTexte = danger ? c.rouge : secondaire ? c.teal : c.blanc
  return (
    <Pressable
      onPress={onPress}
      disabled={desactive}
      accessibilityRole="button"
      style={({ pressed }) => [
        estilos.bouton,
        secondaire && estilos.boutonSecondaire,
        danger && estilos.boutonDanger,
        (desactive || pressed) && { opacity: 0.7 },
      ]}
    >
      <T style={[estilos.boutonTexte, { color: couleurTexte }]}>{titre}</T>
    </Pressable>
  )
}

export function Lien({ texte, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link">
      <T style={estilos.lien}>{texte}</T>
    </Pressable>
  )
}

const tonsBadge = {
  neutre: [c.tagNeutreBg, c.tagNeutreTexte],
  dev: [c.tagDevBg, c.tagDevTexte],
  plan: [c.tagPlanBg, c.tagPlanTexte],
  urg: [c.tagUrgBg, c.tagUrgTexte],
  sync: [c.syncBg, c.syncTexte],
  ok: [c.okBg, c.okTexte],
}
const alias = { gris: 'neutre', vert: 'dev', bleu: 'plan', rouge: 'urg', ambre: 'sync', orange: 'sync' }

export function Badge({ texte, ton = 'neutre', className }) {
  const [fond, couleur] = tonsBadge[alias[ton] || ton]
  return (
    <View style={[estilos.badge, { backgroundColor: fond }]}>
      <T style={[estilos.badgeTexte, { color: couleur }]}>{texte}</T>
    </View>
  )
}

export function Point() {
  return <View style={estilos.point} accessibilityLabel="Non lu" />
}

export function Champ({ label, ...props }) {
  return (
    <View style={estilos.champ}>
      <T style={estilos.label}>{label}</T>
      <TextInput style={estilos.input} placeholderTextColor="#9CA3AF" {...props} />
    </View>
  )
}

export function Erreur({ texte }) {
  if (!texte) return null
  return (
    <View style={estilos.alerte} accessibilityRole="alert">
      <T style={estilos.alerteTexte}>{texte}</T>
    </View>
  )
}

export function Succes({ texte }) {
  if (!texte) return null
  return (
    <View style={estilos.succes}>
      <T style={estilos.succesTexte}>{texte}</T>
    </View>
  )
}

export function Barre({ valeur }) {
  const largeur = Math.max(0, Math.min(100, valeur))
  return (
    <View style={estilos.barre}>
      <View style={[estilos.barreRemplie, { width: `${largeur}%` }]} />
    </View>
  )
}

export function Puce({ texte, actif, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[estilos.puce, actif && estilos.puceActive]}>
      <T style={[estilos.puceTexte, actif && { color: c.blanc }]}>{texte}</T>
    </Pressable>
  )
}

export function Segment({ options, valeur, onChange }) {
  return (
    <View style={estilos.segment}>
      {options.map((option) => {
        const actif = option === valeur
        return (
          <Pressable key={option} onPress={() => onChange(option)} accessibilityRole="button" style={[estilos.segmentItem, actif && estilos.segmentActif]}>
            <T style={[estilos.segmentTexte, actif && { color: c.blanc, fontFamily: polices.semi }]}>{option}</T>
          </Pressable>
        )
      })}
    </View>
  )
}

const estilos = StyleSheet.create({
  texte: { fontFamily: polices.regular, color: c.encre, fontSize: 15 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.sable },
  carte: { backgroundColor: c.blanc, borderRadius: 12, borderWidth: 1, borderColor: c.bordure, padding: 14, marginBottom: 12, gap: 8 },
  titre: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, gap: 4 },
  titreTexte: { fontFamily: polices.bold, fontSize: 20, color: c.encre },
  sous: { fontFamily: polices.regular, fontSize: 13, color: c.discret },
  bouton: { backgroundColor: c.teal, borderRadius: 10, minHeight: 50, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  boutonSecondaire: { backgroundColor: c.blanc, borderWidth: 1, borderColor: c.teal },
  boutonDanger: { backgroundColor: c.blanc, borderWidth: 1, borderColor: c.rouge },
  boutonTexte: { fontFamily: polices.semi, fontSize: 16 },
  lien: { fontFamily: polices.semi, color: c.teal, textAlign: 'center', paddingVertical: 6, fontSize: 14 },
  badge: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeTexte: { fontFamily: polices.semi, fontSize: 12 },
  point: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.teal },
  champ: { gap: 6 },
  label: { fontFamily: polices.semi, fontSize: 14, color: c.encre },
  input: { height: 48, borderWidth: 1, borderColor: '#6B7280', borderRadius: 8, paddingHorizontal: 12, fontSize: 15, fontFamily: polices.regular, backgroundColor: c.blanc, color: c.encre },
  alerte: { backgroundColor: c.rougeClair, borderWidth: 1, borderColor: c.rougeBordure, borderRadius: 8, padding: 10, marginBottom: 8 },
  alerteTexte: { fontSize: 14, color: c.rougeTexte },
  succes: { backgroundColor: c.okBg, borderRadius: 8, padding: 10, marginBottom: 8 },
  succesTexte: { fontSize: 14, color: c.okTexte },
  barre: { height: 8, backgroundColor: '#E5E7EB', borderRadius: 4, overflow: 'hidden' },
  barreRemplie: { height: 8, backgroundColor: c.teal },
  puce: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: c.teal, backgroundColor: c.blanc, marginRight: 8 },
  puceActive: { backgroundColor: c.teal },
  puceTexte: { fontFamily: polices.semi, fontSize: 13, color: c.teal },
  segment: { flexDirection: 'row', borderWidth: 1, borderColor: c.teal, borderRadius: 8, overflow: 'hidden' },
  segmentItem: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  segmentActif: { backgroundColor: c.teal },
  segmentTexte: { fontSize: 13, color: c.teal },
})
