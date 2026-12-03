// Base locale IndexedDB : publications, cours, accusés en attente, fichiers hors ligne (conception, 7.1)
const NOM = 'plateforme-hors-ligne'
const VERSION = 1
let dbPromise = null

function ouvrir() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const requete = indexedDB.open(NOM, VERSION)
      requete.onupgradeneeded = () => {
        const db = requete.result
        db.createObjectStore('publications', { keyPath: 'id' })
        db.createObjectStore('cours', { keyPath: 'id' })
        db.createObjectStore('accuses', { keyPath: 'id', autoIncrement: true })
        db.createObjectStore('fichiers', { keyPath: 'id' })
        db.createObjectStore('meta', { keyPath: 'cle' })
      }
      requete.onsuccess = () => resolve(requete.result)
      requete.onerror = () => reject(requete.error)
    })
  }
  return dbPromise
}

function attendre(requete) {
  return new Promise((resolve, reject) => {
    requete.onsuccess = () => resolve(requete.result)
    requete.onerror = () => reject(requete.error)
  })
}

function terminer(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error || new Error('Transaction annulée'))
  })
}

export async function lire(nom, cle) {
  const db = await ouvrir()
  return attendre(db.transaction(nom, 'readonly').objectStore(nom).get(cle))
}

export async function lireTout(nom) {
  const db = await ouvrir()
  return attendre(db.transaction(nom, 'readonly').objectStore(nom).getAll())
}

export async function ecrire(nom, valeur) {
  const db = await ouvrir()
  const transaction = db.transaction(nom, 'readwrite')
  transaction.objectStore(nom).put(valeur)
  await terminer(transaction)
}

// Le statut de réception ne régresse jamais : on garde le plus avancé
const RANG = { ENVOYE: 1, LIVRE: 2, LU: 3 }
export function plusAvance(local, serveur) {
  if (!local) return serveur ?? null
  if (!serveur) return local
  return (RANG[local] || 0) >= (RANG[serveur] || 0) ? local : serveur
}

// Applique un lot de changements et avance le curseur dans la même transaction
// Renvoie les identifiants des publications reçues pour la première fois (accusé LIVRE)
export async function appliquerPublications(liste, curseurNouveau) {
  const anciennes = await Promise.all(liste.map((p) => lire('publications', p.id)))
  const db = await ouvrir()
  const transaction = db.transaction(['publications', 'meta'], 'readwrite')
  const publications = transaction.objectStore('publications')
  const meta = transaction.objectStore('meta')
  const nouvelles = []
  liste.forEach((p, i) => {
    if (p.statut === 'RETIRE') {
      publications.delete(p.id)
      return
    }
    const ancienne = anciennes[i]
    if (!ancienne) nouvelles.push(p.id)
    publications.put({ ...p, statut_reception: plusAvance(ancienne ? ancienne.statut_reception : null, p.statut_reception) })
  })
  meta.put({ cle: 'curseur', valeur: curseurNouveau })
  await terminer(transaction)
  return nouvelles
}

export async function enregistrerCours(liste) {
  const db = await ouvrir()
  const transaction = db.transaction('cours', 'readwrite')
  const cours = transaction.objectStore('cours')
  cours.clear()
  liste.forEach((c) => cours.put(c))
  await terminer(transaction)
}

export async function lireMeta(cle, defaut) {
  const ligne = await lire('meta', cle)
  return ligne ? ligne.valeur : defaut
}

export async function ecrireMeta(cle, valeur) {
  await ecrire('meta', { cle, valeur })
}

export async function supprimerAccuses(ids) {
  const db = await ouvrir()
  const transaction = db.transaction('accuses', 'readwrite')
  const accuses = transaction.objectStore('accuses')
  ids.forEach((id) => accuses.delete(id))
  await terminer(transaction)
}

// Déconnexion : efface toutes les données personnelles du navigateur
export async function viderBase() {
  const db = await ouvrir()
  const noms = ['publications', 'cours', 'accuses', 'fichiers', 'meta']
  const transaction = db.transaction(noms, 'readwrite')
  noms.forEach((nom) => transaction.objectStore(nom).clear())
  await terminer(transaction)
}
