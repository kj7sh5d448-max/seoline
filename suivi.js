// Le suivi de Séoline : chaque réponse, chaque séance et chaque contrôle sont enregistrés.
// Le Professeur et la Progression lisent ces données. Rien n'est jamais effacé.
import { lire, lireTous, ecrireAtomiquement } from "./db.js";
import { listerMots } from "./lexique.js";

export const ACTIVITES = {
  "revision-jour": "Révision du jour",
  "fr-ko": "Français → Coréen",
  "ko-fr": "Coréen → Français",
  "hangul-rom": "Hangul et romanisation",
  "dictee": "Dictée clavier",
  "quiz": "Quiz",
  "controle": "Contrôle",
  "lecture": "Lecture",
  "association": "Association express",
  "phrase": "Phrase à construire",
  "retravailler": "Mots à retravailler",
  "ecriture-1": "Écriture · repassage",
  "ecriture-2": "Écriture · autonome",
  "ecriture-3": "Écriture · contrôle mélangé",
  "conversation": "Conversation avec mon Professeur",
};

// Nom affiché pour une activité, y compris les notions de grammaire (« grammaire:<notion> »).
export function nomActivite(k) {
  if (ACTIVITES[k]) return ACTIVITES[k];
  if (String(k).startsWith("grammaire:")) return `Grammaire · ${String(k).slice(10).replaceAll("-", " ")}`;
  return k;
}

const maintenant = () => new Date().toISOString();
const identifiant = (p) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// Jour local (fuseau de l'iPhone), au format AAAA-MM-JJ.
export function jourLocal(date = new Date()) {
  const d = typeof date === "string" ? new Date(date) : date;
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const jj = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${jj}`;
}

// ---------- Séances ----------
export async function commencerSession(activite) {
  const s = { id: identifiant("s"), debut: maintenant(), fin: null, activite, duree_ms: 0, reponses: 0 };
  await ecrireAtomiquement({ ecritures: { sessions: [s] } });
  return s;
}

export async function terminerSession(id, dureeMs, reponses) {
  const s = await lire("sessions", id);
  if (!s || s.fin) return;
  await ecrireAtomiquement({ ecritures: { sessions: [{ ...s, fin: maintenant(), duree_ms: Math.max(0, Math.round(dureeMs)), reponses }] } });
}

// ---------- Réponses ----------
export async function enregistrerResultat({ motId = null, activite, correct, reponse = "", attendu = "", sessionId = null }) {
  const r = {
    id: identifiant("r"), date: maintenant(), mot_id: motId, activite,
    correct: !!correct, reponse: String(reponse), attendu: String(attendu), session_id: sessionId,
  };
  await ecrireAtomiquement({ ecritures: { resultats: [r] } });
  return r;
}

export async function enregistrerControle({ note, details, sessionId = null }) {
  const c = { id: identifiant("c"), date: maintenant(), note, sur: 10, details, session_id: sessionId };
  await ecrireAtomiquement({ ecritures: { controles: [c] } });
  return c;
}

async function resultatsTries() {
  const r = await lireTous("resultats");
  return r.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- Analyse par mot ----------
// Maîtrisé : au moins 3 bonnes réponses, réparties sur 2 jours au moins, et les 2 dernières réponses justes.
// À retravailler : une erreur parmi les 3 dernières réponses, ou 2 erreurs ou plus sans maîtrise.
export async function analyserMots() {
  const [mots, resultats] = await Promise.all([listerMots(), resultatsTries()]);
  const parMot = new Map();
  for (const r of resultats) {
    if (!r.mot_id) continue;
    if (!parMot.has(r.mot_id)) parMot.set(r.mot_id, []);
    parMot.get(r.mot_id).push(r);
  }
  return mots.map((mot) => {
    const h = parMot.get(mot.id) ?? [];
    const bonnes = h.filter((x) => x.correct);
    const erreurs = h.length - bonnes.length;
    const joursBonnes = new Set(bonnes.map((x) => jourLocal(x.date))).size;
    const maitrise = bonnes.length >= 3 && joursBonnes >= 2 && h.length >= 2 && h.slice(-2).every((x) => x.correct);
    const aRetravailler = h.length > 0 && (h.slice(-3).some((x) => !x.correct) || (erreurs >= 2 && !maitrise));
    return { mot, tentatives: h.length, bonnes: bonnes.length, erreurs, maitrise, aRetravailler, historique: h };
  });
}

// ---------- Bilan du Professeur ----------
export async function bilanProfesseur() {
  const [analyses, resultats] = await Promise.all([analyserMots(), resultatsTries()]);
  const total = resultats.length;
  const parActivite = {};
  for (const r of resultats) {
    const a = (parActivite[r.activite] ??= { n: 0, bonnes: 0 });
    a.n += 1;
    if (r.correct) a.bonnes += 1;
  }
  const liste = Object.entries(parActivite)
    .filter(([, v]) => v.n >= 5)
    .map(([k, v]) => ({ activite: k, nom: ACTIVITES[k] ?? k, n: v.n, taux: v.bonnes / v.n }))
    .sort((a, b) => b.taux - a.taux);
  const forces = liste.filter((x) => x.taux >= 0.7).slice(0, 3);
  const difficultes = [...liste].reverse().filter((x) => x.taux < 0.7).slice(0, 3);

  const oublies = analyses.filter((a) => a.erreurs >= 2).sort((a, b) => b.erreurs - a.erreurs).slice(0, 5);

  const maintenantMs = Date.now();
  const sem = (debutJours, finJours) => {
    const rs = resultats.filter((r) => {
      const age = (maintenantMs - new Date(r.date).getTime()) / 86400000;
      return age >= debutJours && age < finJours;
    });
    const bonnes = rs.filter((r) => r.correct).length;
    return { n: rs.length, taux: rs.length ? bonnes / rs.length : null };
  };

  return {
    total,
    suffisant: total >= 20,
    maitrises: analyses.filter((a) => a.maitrise).length,
    aRetravailler: analyses.filter((a) => a.aRetravailler).length,
    forces, difficultes, oublies,
    semaine: sem(0, 7),
    semainePrecedente: sem(7, 14),
  };
}

// ---------- Statistiques et calendrier ----------
export async function statistiques() {
  const [resultats, sessions, controles, mots] = await Promise.all([
    resultatsTries(), lireTous("sessions"), lireTous("controles"), listerMots(),
  ]);
  const jours = new Map(); // jour -> { reponses, bonnes, duree, sessions }
  const entree = (j) => {
    if (!jours.has(j)) jours.set(j, { reponses: 0, bonnes: 0, duree: 0, sessions: 0 });
    return jours.get(j);
  };
  for (const r of resultats) {
    const e = entree(jourLocal(r.date));
    e.reponses += 1;
    if (r.correct) e.bonnes += 1;
  }
  for (const s of sessions) {
    const e = entree(jourLocal(s.debut));
    e.duree += s.duree_ms || 0;
    e.sessions += 1;
  }
  // Un jour compte comme travaillé seulement s'il a au moins une réponse enregistrée.
  const joursTravailles = [...jours.entries()].filter(([, v]) => v.reponses > 0).map(([j]) => j).sort();
  const serie = (() => {
    const set = new Set(joursTravailles);
    let d = new Date();
    if (!set.has(jourLocal(d))) d = new Date(Date.now() - 86400000);
    let n = 0;
    while (set.has(jourLocal(d))) { n++; d = new Date(d.getTime() - 86400000); }
    return n;
  })();
  const tempsTotal = sessions.reduce((s, x) => s + (x.duree_ms || 0), 0);
  const noteMoyenne = controles.length ? controles.reduce((s, c) => s + c.note, 0) / controles.length : null;
  const dernierControle = controles.length ? [...controles].sort((a, b) => a.date.localeCompare(b.date)).at(-1) : null;
  return {
    totalMots: mots.length, joursTravailles, serie, jours, tempsTotal,
    tauxControles: noteMoyenne === null ? null : noteMoyenne / 10,
    noteMoyenne, controles: [...controles].sort((a, b) => b.date.localeCompare(a.date)),
    sessions: [...sessions].sort((a, b) => b.debut.localeCompare(a.debut)),
    dernierControle, resultats,
  };
}

// Totaux d'une période : nombre de réponses, taux de réussite et durée.
export function resumePeriode(resultats, sessions, debutMs, finMs) {
  const rs = resultats.filter((r) => { const t = new Date(r.date).getTime(); return t >= debutMs && t < finMs; });
  const ss = sessions.filter((s) => { const t = new Date(s.debut).getTime(); return t >= debutMs && t < finMs; });
  const bonnes = rs.filter((r) => r.correct).length;
  return { reponses: rs.length, taux: rs.length ? bonnes / rs.length : null, duree: ss.reduce((a, s) => a + (s.duree_ms || 0), 0) };
}

// Retourne les sessions et réponses d'un jour donné (AAAA-MM-JJ).
export async function detailJour(jour) {
  const [resultats, sessions] = await Promise.all([resultatsTries(), lireTous("sessions")]);
  return {
    sessions: sessions.filter((s) => jourLocal(s.debut) === jour).sort((a, b) => a.debut.localeCompare(b.debut)),
    reponses: resultats.filter((r) => jourLocal(r.date) === jour).length,
  };
}
