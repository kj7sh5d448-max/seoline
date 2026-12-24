// Le lexique de Séoline : chargement unique du fichier de départ, recherche, ajout, modification,
// suppression des mots ajoutés (après confirmation), variantes validées, sauvegarde automatique,
// export et import avec fusion. Aucun mot initial ne peut être supprimé.
import { lire, lireTous, ecrireAtomiquement } from "./db.js";

const FICHIER_DEPART = "seoline_seed.json";
const EMPREINTE_DEPART = "d4db7c0d85f64135f3b2816bb01d0f415d81238a2904d88f44cf09bd38ce9275";
const NOMBRE_DEPART = 164;
const SAUVEGARDES_MAX = 5;
const CHAMPS_EDITABLES = ["francais", "hangul", "romanisation", "groupe"];
const CHAMPS_PROTEGES = ["francais", "hangul", "groupe"]; // la romanisation reste libre
// Données de suivi copiées dans chaque sauvegarde et dans chaque export.
const MAGASINS_SUIVI = ["resultats", "sessions", "controles", "variantes"];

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

export function normaliser(texte) {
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

  // Tout ou rien : les magasins sont écrits dans la même transaction.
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

export async function trouverOriginel(id) {
  return lire("originel", id);
}

// Propose un groupe existant pour un nouveau mot, d'après les mots proches. Ce n'est qu'une proposition.
export async function suggererGroupe(francais) {
  const mots = await lireTous("mots");
  const termes = normaliser(francais).split(/[^a-z]+/).filter((t) => t.length >= 4);
  const score = {};
  for (const g of ORDRE_GROUPES) score[g] = 0;
  for (const m of mots) {
    const f = normaliser(m.francais);
    if (termes.some((t) => f.includes(t))) score[m.groupe] += 1;
  }
  const meilleur = ORDRE_GROUPES.reduce((a, g) => (score[g] > score[a] ? g : a), ORDRE_GROUPES[0]);
  return score[meilleur] > 0 ? meilleur : null;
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

// ---------- Suppression (mots ajoutés uniquement, après confirmation) ----------
export async function supprimerMot(id, { confirme = false } = {}) {
  const actuel = await lire("mots", id);
  if (!actuel) throw new Error("Mot introuvable.");
  if (actuel.protege) throw new Error("Un mot initial ne peut pas être supprimé.");
  if (!confirme) {
    const erreur = new Error("Confirmation requise pour supprimer ce mot.");
    erreur.code = "CONFIRMATION_REQUISE";
    throw erreur;
  }
  // Les réponses déjà données restent dans l'historique : seul le mot disparaît de la liste.
  await ecrireAtomiquement({ suppressions: { mots: [id] } });
  await sauvegarderAutomatiquement();
}

// ---------- Variantes validées (jamais ajoutées automatiquement) ----------
export async function lireVariantes() {
  return lireTous("variantes");
}

export async function ajouterVariante(motId, texte) {
  const t = String(texte ?? "").trim();
  if (!t) throw new Error("La réponse est vide.");
  const variante = { id: `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, mot_id: motId, texte: t, validee: true, date: maintenant() };
  await ecrireAtomiquement({ ecritures: { variantes: [variante] } });
  await sauvegarderAutomatiquement();
  return variante;
}

// ---------- Sauvegarde automatique (5 instantanés au maximum) ----------
export async function sauvegarderAutomatiquement() {
  const contenu = {};
  contenu.mots = await lireTous("mots");
  for (const magasin of MAGASINS_SUIVI) contenu[magasin] = await lireTous(magasin);
  const anciennes = (await lireTous("sauvegardes")).sort((a, b) => a.id - b.id);
  const aSupprimer = anciennes.slice(0, Math.max(0, anciennes.length + 1 - SAUVEGARDES_MAX)).map((s) => s.id);
  await ecrireAtomiquement({
    ecritures: { sauvegardes: [{ date: maintenant(), nombre: contenu.mots.length, contenu }] },
    suppressions: { sauvegardes: aSupprimer },   // seules les plus anciennes copies automatiques sont retirées
  });
}

// ---------- Export et import ----------
export async function exporterDonnees() {
  const [mots, originel, meta] = await Promise.all([lireTous("mots"), lireTous("originel"), lireTous("meta")]);
  const suivi = {};
  for (const magasin of MAGASINS_SUIVI) suivi[magasin] = await lireTous(magasin);
  return { application: "Séoline", format: 2, date: maintenant(), nombre: mots.length, mots, originel, meta, ...suivi };
}

function memeContenu(a, b) {
  return CHAMPS_EDITABLES.every((c) => a[c] === b[c]);
}

// Compare le fichier importé à l'existant, sans rien écrire.
export async function preparerFusion(objet) {
  const formatOk = objet && objet.application === "Séoline" && (objet.format === 1 || objet.format === 2) && Array.isArray(objet.mots);
  if (!formatOk) throw new Error("Ce fichier n'est pas une sauvegarde de Séoline.");
  if (!objet.mots.every(verifierMot)) throw new Error("Le fichier contient une entrée incomplète. Rien n'a été importé.");
  const actuels = new Map((await lireTous("mots")).map((m) => [m.id, m]));
  const rapport = { ajouts: [], identiques: 0, conflits: [], absentsDuFichier: 0, suivi: {} };
  const idsFichier = new Set();
  for (const m of objet.mots) {
    idsFichier.add(m.id);
    const a = actuels.get(m.id);
    if (!a) rapport.ajouts.push(m);
    else if (memeContenu(a, m)) rapport.identiques++;
    else rapport.conflits.push({ id: m.id, actuel: a, importe: m });
  }
  rapport.absentsDuFichier = [...actuels.keys()].filter((id) => !idsFichier.has(id)).length;
  // Le suivi est immuable (chaque réponse a son identifiant) : on ajoute ce qui manque, on ne remplace rien.
  for (const magasin of MAGASINS_SUIVI) {
    const locaux = new Set((await lireTous(magasin)).map((x) => x.id));
    rapport.suivi[magasin] = (Array.isArray(objet[magasin]) ? objet[magasin] : []).filter((x) => x && x.id && !locaux.has(x.id));
  }
  return rapport;
}

// Applique la fusion. Rien n'est supprimé. Un conflit est remplacé seulement si vous le décidez.
export async function appliquerFusion(rapport, decisions = {}) {
  await sauvegarderAutomatiquement();
  const aEcrire = { mots: [...rapport.ajouts] };
  let remplaces = 0;
  for (const c of rapport.conflits) {
    if (decisions[c.id] === "importe") { aEcrire.mots.push(c.importe); remplaces++; }
  }
  for (const magasin of MAGASINS_SUIVI) {
    if (rapport.suivi?.[magasin]?.length) aEcrire[magasin] = rapport.suivi[magasin];
  }
  await ecrireAtomiquement({ ecritures: aEcrire });
  await sauvegarderAutomatiquement();
  return { ajoutes: rapport.ajouts.length, remplaces, gardes: rapport.conflits.length - remplaces,
    suivi: MAGASINS_SUIVI.reduce((s, m) => s + (rapport.suivi?.[m]?.length ?? 0), 0) };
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
