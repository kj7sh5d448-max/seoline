// Le lexique de Séoline : chargement unique du fichier de départ, recherche, ajout, modification,
// sauvegarde automatique, export et import avec fusion. Aucune suppression de mot n'est proposée.
import { lire, lireTous, ecrireAtomiquement } from "./db.js";

const FICHIER_DEPART = "seoline_seed.json";
const EMPREINTE_DEPART = "d4db7c0d85f64135f3b2816bb01d0f415d81238a2904d88f44cf09bd38ce9275";
const NOMBRE_DEPART = 164;
const SAUVEGARDES_MAX = 5;
const CHAMPS_EDITABLES = ["francais", "hangul", "romanisation", "groupe"];
const CHAMPS_PROTEGES = ["francais", "hangul", "groupe"]; // romanisation reste libre

// Groupes, dans l'ordre d'affichage. Les intitulés sont ceux du fichier de départ.
export const GROUPES = {
  "semaine-1": { libelle: "Semaine 1 · Salutations, politesse et questions", intitule: "Semaine 1 — Salutations, politesse et questions" },
  "semaine-2": { libelle: "Semaine 2 · Réactions, temps et nourriture", intitule: "Semaine 2 — Réactions, temps et nourriture" },
  "semaine-3": { libelle: "Semaine 3 · Personnes, famille et métiers", intitule: "Semaine 3 — Personnes, famille et métiers" },
  "semaine-4": { libelle: "Semaine 4 · Verbes et phrases utiles", intitule: "Semaine 4 — Verbes et phrases utiles" },
  "semaine-5": { libelle: "Semaine 5 · Maison, objets, vêtements et nombres", intitule: "Semaine 5 — Maison, objets, vêtements et nombres" },
  "expressions-kdrama": { libelle: "Expressions K-drama", intitule: "Nouveaux mots et expressions — section distincte" },
};
const ORDRE_GROUPES = Object.keys(GROUPES);

const maintenant = () => new Date().toISOString();

function normaliser(texte) {
  return String(texte ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

async function empreinte(texte) {
  const octets = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
  return [...new Uint8Array(octets)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function verifierMot(m) {
  return typeof m.id === "string" && m.id &&
    typeof m.francais === "string" && m.francais.trim() &&
    typeof m.hangul === "string" && m.hangul.trim() &&
    GROUPES[m.groupe] !== undefined;
}

// ---------- Chargement initial (une seule fois) ----------
export async function initialiserLexique() {
  const deja = await lire("meta", "seed_charge");
  if (deja) return { ...deja, deja: true };

  const reponse = await fetch(FICHIER_DEPART, { cache: "no-cache" });
  if (!reponse.ok) throw new Error("Le fichier de départ est introuvable.");
  const texte = await reponse.text();
  if ((await empreinte(texte)) !== EMPREINTE_DEPART) {
    throw new Error("Le fichier de départ ne correspond pas à la version validée. Rien n'a été chargé.");
  }
  const depart = JSON.parse(texte);
  const entrees = depart.entries;
  if (!Array.isArray(entrees) || entrees.length !== NOMBRE_DEPART) {
    throw new Error(`Le fichier de départ doit contenir ${NOMBRE_DEPART} entrées.`);
  }
  if (new Set(entrees.map((e) => e.id)).size !== NOMBRE_DEPART) throw new Error("Identifiants en double dans le fichier de départ.");
  if (!entrees.every(verifierMot)) throw new Error("Une entrée du fichier de départ est incomplète.");

  const mots = entrees.map((e) => ({
    id: e.id,
    groupe: e.groupe,
    intitule_source: e.intitule_source,
    francais: e.francais,
    hangul: e.hangul,
    romanisation: "",            // jamais généré : à compléter par vous
    protege: true,
    champs_confirmes: [],
    cree_le: null,
    modifie_le: null,
    ligne_source: e.ligne_source,
  }));
  const originel = entrees.map((e) => ({ ...e }));   // copie de référence, intacte
  const info = { cle: "seed_charge", date: maintenant(), empreinte: EMPREINTE_DEPART, nombre: mots.length };

  // Tout ou rien : les trois magasins sont écrits dans la même transaction.
  await ecrireAtomiquement({ ecritures: { mots, originel, meta: [info] } });
  return { ...info, deja: false };
}

// ---------- Lecture et recherche ----------
export async function listerMots({ groupe } = {}) {
  const mots = await lireTous("mots");
  return mots
    .filter((m) => !groupe || m.groupe === groupe)
    .sort((a, b) => ORDRE_GROUPES.indexOf(a.groupe) - ORDRE_GROUPES.indexOf(b.groupe) ||
      (a.ligne_source ?? Infinity) - (b.ligne_source ?? Infinity) ||
      String(a.cree_le).localeCompare(String(b.cree_le)));
}

export async function rechercherMots(texte, { groupe } = {}) {
  const mots = await listerMots({ groupe });
  const q = normaliser(texte);
  const brut = String(texte ?? "").trim();
  if (!q && !brut) return mots;
  return mots.filter((m) =>
    normaliser(m.francais).includes(q) ||
    normaliser(m.romanisation).includes(q) ||
    (brut && m.hangul.includes(brut))
  );
}

// ---------- Ajout ----------
export async function ajouterMot({ francais, hangul, romanisation = "", groupe }) {
  const f = String(francais ?? "").trim();
  const h = String(hangul ?? "").trim();
  if (!f || !h) throw new Error("Le français et le Hangul sont obligatoires.");
  if (!GROUPES[groupe]) throw new Error("Choisissez un groupe existant.");
  const existants = await listerMots({ groupe });
  if (existants.some((m) => m.francais === f && m.hangul === h)) {
    throw new Error("Ce mot existe déjà dans ce groupe.");
  }
  const id = `ajout-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const mot = {
    id, groupe, intitule_source: GROUPES[groupe].intitule,
    francais: f, hangul: h, romanisation: String(romanisation ?? "").trim(),
    protege: false, champs_confirmes: [], cree_le: maintenant(), modifie_le: null, ligne_source: null,
  };
  await ecrireAtomiquement({ ecritures: { mots: [mot] } });
  await sauvegarderAutomatiquement();
  return mot;
}

// ---------- Modification ----------
// Un mot initial ne change son français, son Hangul ou son groupe qu'avec confirmation explicite.
// La romanisation reste toujours modifiable. Les mots ajoutés sont entièrement modifiables.
export async function modifierMot(id, changements, { confirme = false } = {}) {
  const actuel = await lire("mots", id);
  if (!actuel) throw new Error("Mot introuvable.");

  const modifs = {};
  for (const champ of CHAMPS_EDITABLES) {
    if (!(champ in changements)) continue;
    const valeur = champ === "groupe" ? changements[champ] : String(changements[champ] ?? "").trim();
    if (champ === "groupe" && !GROUPES[valeur]) throw new Error("Groupe inconnu.");
    if ((champ === "francais" || champ === "hangul") && !valeur) throw new Error("Ce champ ne peut pas être vide.");
    if (valeur !== actuel[champ]) modifs[champ] = valeur;
  }
  const changes = Object.keys(modifs);
  if (changes.length === 0) return actuel;

  const proteges = actuel.protege ? changes.filter((c) => CHAMPS_PROTEGES.includes(c)) : [];
  if (proteges.length > 0 && !confirme) {
    const erreur = new Error("Confirmation requise pour modifier une entrée initiale.");
    erreur.code = "CONFIRMATION_REQUISE";
    erreur.champs = proteges;
    throw erreur;
  }

  const suivant = {
    ...actuel,
    ...modifs,
    modifie_le: maintenant(),
    champs_confirmes: [...new Set([...(actuel.champs_confirmes ?? []), ...proteges])],
  };
  if (!actuel.protege) suivant.intitule_source = GROUPES[suivant.groupe].intitule;
  await ecrireAtomiquement({ ecritures: { mots: [suivant] } });
  await sauvegarderAutomatiquement();
  return suivant;
}

// ---------- Sauvegarde automatique (5 instantanés au maximum) ----------
export async function sauvegarderAutomatiquement() {
  const mots = await lireTous("mots");
  const anciennes = (await lireTous("sauvegardes")).sort((a, b) => a.id - b.id);
  const aSupprimer = anciennes.slice(0, Math.max(0, anciennes.length + 1 - SAUVEGARDES_MAX)).map((s) => s.id);
  await ecrireAtomiquement({
    ecritures: { sauvegardes: [{ date: maintenant(), nombre: mots.length, contenu: mots }] },
    suppressions: { sauvegardes: aSupprimer },   // seules les plus anciennes sauvegardes automatiques sont retirées
  });
}

// ---------- Export et import ----------
export async function exporterDonnees() {
  const [mots, originel, meta] = await Promise.all([lireTous("mots"), lireTous("originel"), lireTous("meta")]);
  return { application: "Séoline", format: 1, date: maintenant(), nombre: mots.length, mots, originel, meta };
}

function memeContenu(a, b) {
  return CHAMPS_EDITABLES.every((c) => a[c] === b[c]);
}

// Compare le fichier importé à l'existant, sans rien écrire.
export async function preparerFusion(objet) {
  if (!objet || objet.application !== "Séoline" || objet.format !== 1 || !Array.isArray(objet.mots)) {
    throw new Error("Ce fichier n'est pas une sauvegarde de Séoline.");
  }
  if (!objet.mots.every(verifierMot)) throw new Error("Le fichier contient une entrée incomplète. Rien n'a été importé.");
  const actuels = new Map((await lireTous("mots")).map((m) => [m.id, m]));
  const rapport = { ajouts: [], identiques: 0, conflits: [], absentsDuFichier: 0 };
  const idsFichier = new Set();
  for (const m of objet.mots) {
    idsFichier.add(m.id);
    const a = actuels.get(m.id);
    if (!a) rapport.ajouts.push(m);
    else if (memeContenu(a, m)) rapport.identiques++;
    else rapport.conflits.push({ id: m.id, actuel: a, importe: m });
  }
  rapport.absentsDuFichier = [...actuels.keys()].filter((id) => !idsFichier.has(id)).length;
  return rapport;
}

// Applique la fusion. Rien n'est supprimé. Un conflit est remplacé seulement si vous le décidez.
export async function appliquerFusion(rapport, decisions = {}) {
  await sauvegarderAutomatiquement();
  const aEcrire = [...rapport.ajouts];
  let remplaces = 0;
  for (const c of rapport.conflits) {
    if (decisions[c.id] === "importe") { aEcrire.push(c.importe); remplaces++; }
  }
  if (aEcrire.length) await ecrireAtomiquement({ ecritures: { mots: aEcrire } });
  await sauvegarderAutomatiquement();
  return { ajoutes: rapport.ajouts.length, remplaces, gardes: rapport.conflits.length - remplaces };
}

// ---------- Contrôle ----------
// Compare le dictionnaire vivant à la copie de référence.
export async function verifierIntegrite() {
  const [mots, originel] = await Promise.all([lireTous("mots"), lireTous("originel")]);
  const orig = new Map(originel.map((o) => [o.id, o]));
  const problemes = [];
  const initiaux = mots.filter((m) => m.protege);
  if (originel.length !== NOMBRE_DEPART) problemes.push(`copie de référence : ${originel.length} entrées au lieu de ${NOMBRE_DEPART}`);
  if (initiaux.length !== NOMBRE_DEPART) problemes.push(`entrées initiales : ${initiaux.length} au lieu de ${NOMBRE_DEPART}`);
  for (const m of initiaux) {
    const o = orig.get(m.id);
    if (!o) { problemes.push(`${m.id} absent de la copie de référence`); continue; }
    for (const champ of CHAMPS_PROTEGES) {
      if (m[champ] !== o[champ] && !(m.champs_confirmes ?? []).includes(champ)) {
        problemes.push(`${m.id} : ${champ} modifié sans confirmation`);
      }
    }
  }
  return { nombre: mots.length, initiaux: initiaux.length, problemes };
}
