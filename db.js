// Accès à IndexedDB, le stockage local de Séoline sur l'iPhone.
// Toutes les écritures multiples passent par une seule transaction : tout réussit ou rien n'est écrit.

const NOM_BASE = "seoline";
// Version 2 : ajoute les magasins de suivi. La version 1 (lexique, sauvegardes) n'est pas modifiée.
const VERSION_BASE = 2;
// Magasin -> champ d'identifiant. « sauvegardes » reçoit des clés automatiques.
const MAGASINS = {
  mots: "id",          // le dictionnaire vivant
  originel: "id",      // copie de référence des 164 entrées initiales, jamais modifiée par l'interface
  meta: "cle",         // informations de chargement (seed) et réglages
  sauvegardes: "id",   // instantanés automatiques (5 au maximum)
  resultats: "id",     // chaque réponse donnée (bonne ou fausse), jamais effacée
  sessions: "id",      // chaque séance : début, durée active, activité
  controles: "id",     // chaque contrôle de dix mots, avec sa note
  variantes: "id",     // réponses alternatives validées par vous, mot par mot
};

let base = null;

export function ouvrirBase() {
  if (base) return base;
  base = new Promise((resolve, reject) => {
    if (!("indexedDB" in self)) {
      reject(new Error("Le stockage de cet appareil n'est pas disponible."));
      return;
    }
    const requete = indexedDB.open(NOM_BASE, VERSION_BASE);
    requete.onupgradeneeded = () => {
      const db = requete.result;
      for (const [nom, cle] of Object.entries(MAGASINS)) {
        if (!db.objectStoreNames.contains(nom)) {
          db.createObjectStore(nom, { keyPath: cle, autoIncrement: nom === "sauvegardes" });
        }
      }
    };
    requete.onsuccess = () => resolve(requete.result);
    requete.onerror = () => { base = null; reject(requete.error); };
    requete.onblocked = () => reject(new Error("La base de Séoline est bloquée par une autre fenêtre."));
  });
  return base;
}

export async function lireTous(nom) {
  const db = await ouvrirBase();
  return new Promise((resolve, reject) => {
    const requete = db.transaction(nom, "readonly").objectStore(nom).getAll();
    requete.onsuccess = () => resolve(requete.result);
    requete.onerror = () => reject(requete.error);
  });
}

export async function lire(nom, cle) {
  const db = await ouvrirBase();
  return new Promise((resolve, reject) => {
    const requete = db.transaction(nom, "readonly").objectStore(nom).get(cle);
    requete.onsuccess = () => resolve(requete.result);
    requete.onerror = () => reject(requete.error);
  });
}

// écritures : { magasin: [valeurs à enregistrer] }
// suppressions : { magasin: [clés] }  (réservé à la rotation des sauvegardes automatiques)
export async function ecrireAtomiquement({ ecritures = {}, suppressions = {} } = {}) {
  const db = await ouvrirBase();
  const noms = [...new Set([...Object.keys(ecritures), ...Object.keys(suppressions)])];
  if (noms.length === 0) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(noms, "readwrite");
    for (const [nom, valeurs] of Object.entries(ecritures)) {
      const magasin = tx.objectStore(nom);
      for (const valeur of valeurs) magasin.put(valeur);
    }
    for (const [nom, cles] of Object.entries(suppressions)) {
      const magasin = tx.objectStore(nom);
      for (const cle of cles) magasin.delete(cle);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Écriture annulée : aucune donnée n'a été modifiée."));
  });
}
