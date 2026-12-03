import * as SQLite from 'expo-sqlite'

// Base locale SQLite : publications, cours, accusés en attente, fichiers téléchargés (conception, 7.1)
// Les préférences et la session restent dans AsyncStorage (stockage.js)
let basePromise = null

function base() {
  if (!basePromise) {
    basePromise = (async () => {
      const db = await SQLite.openDatabaseAsync('plateforme.db')
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS publications (
          id TEXT PRIMARY KEY NOT NULL,
          numero_sync INTEGER NOT NULL,
          date_publication TEXT,
          contenu TEXT NOT NULL,
          statut_reception TEXT
        );
        CREATE TABLE IF NOT EXISTS cours (
          id TEXT PRIMARY KEY NOT NULL,
          debut TEXT,
          contenu TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS accuses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          publication_id TEXT NOT NULL,
          etat TEXT NOT NULL,
          horodatage TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS fichiers_locaux (
          fichier_id TEXT PRIMARY KEY NOT NULL,
          uri TEXT NOT NULL,
          telecharge_le TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS telechargements (
          fichier_id TEXT PRIMARY KEY NOT NULL,
          morceaux_faits INTEGER NOT NULL,
          total_morceaux INTEGER NOT NULL,
          taille INTEGER NOT NULL,
          empreinte TEXT
        );
        CREATE TABLE IF NOT EXISTS meta (
          cle TEXT PRIMARY KEY NOT NULL,
          valeur TEXT
        );
      `)
      return db
    })()
  }
  return basePromise
}

// Le statut de réception ne régresse jamais (RG16) : on garde le plus avancé
const RANG = { ENVOYE: 1, LIVRE: 2, LU: 3 }
function plusAvance(local, serveur) {
  if (!local) return serveur ?? null
  if (!serveur) return local
  return (RANG[local] || 0) >= (RANG[serveur] || 0) ? local : serveur
}

// ---- Méta-données (curseur de synchronisation, date de dernière synchronisation) ----
export async function lireMeta(cle, defaut) {
  const db = await base()
  const ligne = await db.getFirstAsync('SELECT valeur FROM meta WHERE cle = ?', [cle])
  return ligne && ligne.valeur !== null ? JSON.parse(ligne.valeur) : defaut
}

export async function ecrireMeta(cle, valeur) {
  const db = await base()
  await db.runAsync('INSERT OR REPLACE INTO meta (cle, valeur) VALUES (?, ?)', [cle, JSON.stringify(valeur)])
}

// ---- Publications ----
export async function lirePublications() {
  const db = await base()
  const lignes = await db.getAllAsync('SELECT contenu, statut_reception FROM publications ORDER BY date_publication DESC')
  return lignes.map((l) => ({ ...JSON.parse(l.contenu), statut_reception: l.statut_reception }))
}

export async function lirePublication(id) {
  const db = await base()
  const ligne = await db.getFirstAsync('SELECT contenu, statut_reception FROM publications WHERE id = ?', [id])
  return ligne ? { ...JSON.parse(ligne.contenu), statut_reception: ligne.statut_reception } : null
}

// Applique un lot de changements et avance le curseur dans la même transaction (RG20).
// Renvoie les identifiants des publications reçues pour la première fois (pour l'accusé LIVRE).
export async function appliquerPublications(liste, curseurNouveau) {
  const db = await base()
  const nouvelles = []
  await db.withTransactionAsync(async () => {
    for (const p of liste) {
      if (p.statut === 'RETIRE') {
        await db.runAsync('DELETE FROM publications WHERE id = ?', [p.id])
        continue
      }
      const existante = await db.getFirstAsync('SELECT statut_reception FROM publications WHERE id = ?', [p.id])
      if (!existante) nouvelles.push(p.id)
      const statut = plusAvance(existante ? existante.statut_reception : null, p.statut_reception)
      await db.runAsync(
        'INSERT OR REPLACE INTO publications (id, numero_sync, date_publication, contenu, statut_reception) VALUES (?, ?, ?, ?, ?)',
        [p.id, p.numero_sync ?? 0, p.date_publication ?? null, JSON.stringify(p), statut]
      )
    }
    await db.runAsync('INSERT OR REPLACE INTO meta (cle, valeur) VALUES (?, ?)', ['curseur', JSON.stringify(curseurNouveau)])
  })
  return nouvelles
}

// ---- Accusés (file d'attente, RG17 et RG22) ----
export async function ajouterAccuse(publicationId, etat) {
  const db = await base()
  await db.runAsync('INSERT INTO accuses (publication_id, etat, horodatage) VALUES (?, ?, ?)', [publicationId, etat, new Date().toISOString()])
}

// Lecture : une seule fois par publication, même si l'utilisateur rouvre l'écran (idempotence)
export async function marquerLue(publicationId) {
  const db = await base()
  await db.withTransactionAsync(async () => {
    const ligne = await db.getFirstAsync('SELECT statut_reception FROM publications WHERE id = ?', [publicationId])
    if (!ligne || ligne.statut_reception === 'LU') return
    await db.runAsync("UPDATE publications SET statut_reception = 'LU' WHERE id = ?", [publicationId])
    await db.runAsync('INSERT INTO accuses (publication_id, etat, horodatage) VALUES (?, ?, ?)', [publicationId, 'LU', new Date().toISOString()])
  })
}

export async function lireAccusesEnAttente() {
  const db = await base()
  return db.getAllAsync('SELECT id, publication_id, etat, horodatage FROM accuses ORDER BY id')
}

// Supprime seulement les accusés effectivement envoyés : ceux créés pendant l'envoi restent en file
export async function supprimerAccuses(ids) {
  if (ids.length === 0) return
  const db = await base()
  const marques = ids.map(() => '?').join(',')
  await db.runAsync(`DELETE FROM accuses WHERE id IN (${marques})`, ids)
}

// ---- Cours virtuels ----
export async function enregistrerCours(liste) {
  const db = await base()
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM cours')
    for (const c of liste) {
      await db.runAsync('INSERT INTO cours (id, debut, contenu) VALUES (?, ?, ?)', [c.id, c.debut_prevu ?? null, JSON.stringify(c)])
    }
  })
}

export async function lireCours() {
  const db = await base()
  const lignes = await db.getAllAsync('SELECT contenu FROM cours ORDER BY debut')
  return lignes.map((l) => JSON.parse(l.contenu))
}

// ---- Fichiers téléchargés ----
export async function enregistrerFichierLocal(fichierId, uri) {
  const db = await base()
  await db.runAsync(
    'INSERT OR REPLACE INTO fichiers_locaux (fichier_id, uri, telecharge_le) VALUES (?, ?, ?)',
    [fichierId, uri, new Date().toISOString()]
  )
}

export async function fichierLocalUri(fichierId) {
  const db = await base()
  const ligne = await db.getFirstAsync('SELECT uri FROM fichiers_locaux WHERE fichier_id = ?', [fichierId])
  return ligne ? ligne.uri : null
}

// Efface toutes les données personnelles de la base (déconnexion)
export async function viderBase() {
  const db = await base()
  await db.withTransactionAsync(async () => {
    for (const table of ['publications', 'cours', 'accuses', 'fichiers_locaux', 'telechargements', 'meta']) {
      await db.runAsync(`DELETE FROM ${table}`)
    }
  })
}

// ---- Progression d'un téléchargement par morceaux : elle survit à la fermeture de l'application (RG21) ----
export async function lireProgression(fichierId) {
  const db = await base()
  return db.getFirstAsync('SELECT morceaux_faits, total_morceaux, taille, empreinte FROM telechargements WHERE fichier_id = ?', [fichierId])
}

export async function enregistrerProgression(fichierId, { morceaux_faits, total_morceaux, taille, empreinte }) {
  const db = await base()
  await db.runAsync(
    'INSERT OR REPLACE INTO telechargements (fichier_id, morceaux_faits, total_morceaux, taille, empreinte) VALUES (?, ?, ?, ?, ?)',
    [fichierId, morceaux_faits, total_morceaux, taille, empreinte ?? null]
  )
}

export async function supprimerProgression(fichierId) {
  const db = await base()
  await db.runAsync('DELETE FROM telechargements WHERE fichier_id = ?', [fichierId])
}

