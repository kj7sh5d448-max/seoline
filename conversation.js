// Conversation avec mon Professeur : un professeur guidé par règles, sans intelligence artificielle.
// Il lit Mes mots à chaque exercice, enseigne les notions une à une et corrige ce que vous construisez.
// Il ne comprend pas des phrases libres : il travaille sur les modèles prévus et sur vos saisies.
import { listerMots, ajouterMot } from "./lexique.js";
import { lireTous } from "./db.js";
import { commencerSession, terminerSession, enregistrerResultat, analyserMots } from "./suivi.js";
import { enTete, echapper } from "./ui.js";
import { NOTIONS, ORDRE_NOTIONS, notion, construireExercice, evaluerChoix, evaluerSaisie, verifierQuestion, assemblerPhrase, PROPOSITIONS, VERBES } from "./grammaire.js";

const SITUATIONS = [
  { id: "se-presenter", nom: "Se présenter", notions: ["theme", "copule"] },
  { id: "faire-connaissance", nom: "Faire connaissance", notions: ["theme", "copule", "aussi"] },
  { id: "cafe", nom: "Commander dans un café", notions: ["commande", "lieu-aller", "et-avec"] },
  { id: "journee", nom: "Parler de sa journée", notions: ["passe", "lieu-aller", "lieu-action"] },
  { id: "activites", nom: "Parler de ses activités", notions: ["lieu-action", "objet"] },
  { id: "chemin", nom: "Demander son chemin", notions: ["lieu-aller", "sujet-existence"] },
  { id: "gouts", nom: "Parler de ses goûts", notions: ["objet"], besoin: "좋아하다" },
];
const PAS_ENCORE = [
  "Commander au restaurant", "Faire des achats", "Situations inspirées des K-dramas",
];

let conv = null;

// ---------- État pédagogique, lu dans les résultats réels ----------
export async function etatNotions() {
  const resultats = await lireTous("resultats");
  const out = {};
  for (const id of ORDRE_NOTIONS) {
    const rs = resultats.filter((r) => r.activite === `grammaire:${id}`).sort((a, b) => a.date.localeCompare(b.date));
    const bonnes = rs.filter((r) => r.correct).length;
    const jours = new Set(rs.filter((r) => r.correct).map((r) => r.date.slice(0, 10))).size;
    const dernieresBonnes = rs.slice(-2).every((r) => r.correct);
    const erreurs = rs.filter((r) => !r.correct).length;
    let statut = "à venir";
    if (rs.length) statut = "en cours";
    if (bonnes >= 3 && jours >= 2 && rs.length >= 2 && dernieresBonnes) statut = "maîtrisée";
    else if (rs.length && rs.slice(-3).some((r) => !r.correct)) statut = "à retravailler";
    out[id] = { statut, bonnes, tentatives: rs.length, erreurs };
  }
  return out;
}

// Notion débloquée : la précédente a au moins deux bonnes réponses.
function debloquees(etat) {
  return ORDRE_NOTIONS.filter((id, i) => i === 0 || etat[ORDRE_NOTIONS[i - 1]].bonnes >= 2);
}

async function lexiqueActuel() {
  return listerMots();
}

// Syllabes connues : lexique entier + particules et formes enseignées.
async function syllabesConnues() {
  const lex = await lexiqueActuel();
  const s = new Set();
  for (const m of lex) for (const c of m.hangul) if (/[\uac00-\ud7a3]/.test(c)) s.add(c);
  const formes = [...NOTIONS.map((n) => n.id), "이", "가", "은", "는", "을", "를", "에", "에서", "도", "와", "과", "이에요", "예요", "있어요", "없어요", "저", "갔어요", "먹었어요", "가요", "먹어요", "주세요"];
  for (const f of formes) for (const c of f) if (/[\uac00-\ud7a3]/.test(c)) s.add(c);
  // Les formes conjuguées ne comptent comme connues que si le verbe est dans le lexique.
  for (const m of lex) {
    const v = VERBES[m.hangul];
    if (v) for (const f of [v.present, v.passe]) for (const c of f) s.add(c);
  }
  return s;
}

// ---------- Messages ----------
function msg(auteur, html) { conv.messages.push({ auteur, html }); }
const prof = (texte) => msg("prof", echapper(texte));
const profHtml = (html) => msg("prof", html);

function intro() {
  prof("Bonjour. Je suis votre Professeur guidé. Je ne suis pas une intelligence artificielle : je m'appuie sur vos mots de Mes mots et sur des notions de grammaire enseignées une à une, avec des exercices et des corrections préparés à l'avance. Je ne comprends pas des phrases libres ; je corrige ce que vous construisez.");
}

// ---------- Choix de la prochaine étape ----------
async function prochaineNotion() {
  const etat = await etatNotions();
  if (conv.revoir) { const r = conv.revoir; conv.revoir = null; return r; }
  const ouvertes = debloquees(etat).filter((id) => !conv.situation || conv.situation.notions.includes(id));
  const pasMaitrisees = ouvertes.filter((id) => etat[id].statut !== "maîtrisée");
  return (pasMaitrisees[0] ?? ouvertes[0] ?? null);
}

async function presenterNotion(id) {
  const n = notion(id);
  const etat = await etatNotions();
  if (!etat[id].tentatives) {
    profHtml(`<p><strong>Nouvelle notion : ${echapper(n.nom)}</strong></p>
      <p><em>À quoi ça sert :</em> ${echapper(n.utilite)}</p>
      <p><em>Comment l'utiliser :</em> ${echapper(n.mode)}</p>
      <p><em>Exemple :</em> ${echapper(n.exemple)}</p>
      <p>À vous de construire une phrase avec cette notion.</p>`);
  } else {
    prof(`Reprenons la notion : ${n.nom}.`);
  }
}

async function nouvelExercice() {
  conv.phase = "exo";
  conv.choisis = [];
  conv.essais = 0;
  const lex = await lexiqueActuel();
  let id = await prochaineNotion();
  if (!id) { prof("Je n'ai pas de notion disponible pour l'instant. Commencez par une situation ou ajoutez des mots dans Mes mots."); conv.phase = "libre"; return; }
  const exo = construireExercice(id, lex);
  if (!exo) {
    prof(`Je ne peux pas construire d'exercice pour « ${notion(id).nom} » : il manque des mots dans Mes mots. Je vous propose de les ajouter ci-dessous, ou de choisir une autre situation.`);
    conv.phase = "libre";
    conv.propositionsManquantes = true;
    return;
  }
  if (conv.notionCourante !== id) { conv.notionCourante = id; await presenterNotion(id); }
  conv.exo = exo;
  profHtml(`<p>${echapper(exo.consigne)}</p>`);
}

// ---------- Actions ----------
async function verifierChoix() {
  const exo = conv.exo;
  const verdict = evaluerChoix(exo, conv.choisis);
  await enregistrer(verdict.categorie === "juste", conv.choisis.join(" "));
  conv.essais += 1;
  if (verdict.categorie === "juste") {
    profHtml(`<p>${echapper(verdict.message)} <strong>${echapper(exo.phrase)}</strong></p>`);
    await questionDeComprehension();
    return;
  }
  if (conv.essais === 1) {
    prof(`${verdict.message} Indice : ${notion(exo.notion).mode}`);
    conv.choisis = [];
    return;
  }
  profHtml(`<p>${echapper(verdict.message)}</p><p>Correction : <strong>${echapper(exo.phrase)}</strong></p><p>Essayez encore cette même phrase, puis je passerai à une autre.</p>`);
  conv.choisis = [];
}

async function verifierTexte(texte) {
  const exo = conv.exo;
  const verdict = evaluerSaisie(exo, texte, await syllabesConnues());
  msg("moi", echapper(texte));
  if (verdict.categorie === "juste") {
    await enregistrer(true, texte);
    profHtml(`<p>Correct. <strong>${echapper(exo.phrase)}</strong></p>`);
    await questionDeComprehension();
    return;
  }
  await enregistrer(false, texte);
  if (verdict.categorie === "vocabulaire") {
    const norme = texte.replace(/\s+/g, "");
    const proposition = PROPOSITIONS.find((p) => (p.formes || [p.hangul]).some((f) => norme.includes(f)));
    prof(verdict.message);
    if (proposition && !(await dejaDansLexique(proposition.hangul))) propositionAjout(proposition);
    return;
  }
  prof(verdict.message);
  conv.essais += 1;
  if (conv.essais >= 2) profHtml(`<p>Correction : <strong>${echapper(exo.phrase)}</strong></p>`);
}

async function dejaDansLexique(h) {
  return (await lexiqueActuel()).some((m) => m.hangul === h);
}

function propositionAjout(p) {
  conv.propositions = [p];
  profHtml(`<p>Je propose d'ajouter <strong>${echapper(p.hangul)}</strong> (${echapper(p.francais)}) à Mes mots, dans la Semaine 4 (verbes et phrases utiles). Vous confirmez ?</p>`);
}

async function enregistrer(juste, reponse) {
  const exo = conv.exo;
  const motId = exo.mots?.[0] ?? null;
  await enregistrerResultat({ motId, activite: `grammaire:${exo.notion}`, correct: juste, reponse, attendu: exo.phrase, sessionId: conv.sessionId });
}

async function questionDeComprehension() {
  const n = notion(conv.exo.notion);
  conv.phase = "question";
  profHtml(`<p><em>Vérifions que vous avez compris :</em> ${echapper(n.question.texte)}</p>`);
}

async function repondreQuestion(choix) {
  const n = notion(conv.exo.notion);
  if (verifierQuestion(n, choix)) {
    prof("Bien vu. Passons à la suite.");
    await nouvelExercice();
  } else {
    prof(`Ce n'est pas tout à fait cela. La bonne réponse est « ${n.question.reponse} ». ${n.mode}`);
    conv.revoir = n.id;
    conv.phase = "fin-notion";
    prof("Voulez-vous retravailler cette notion ? Je reviendrai dessus dans les prochains exercices.");
  }
}

function explication() {
  const n = notion(conv.exo?.notion ?? conv.notionCourante);
  if (!n) return prof("Choisissez d'abord une notion ou une situation.");
  profHtml(`<p><em>À quoi ça sert :</em> ${echapper(n.utilite)}</p><p><em>Comment l'utiliser :</em> ${echapper(n.mode)}</p><p><em>Exemple :</em> ${echapper(n.exemple)}</p>`);
}

async function choisirSituation(id) {
  const s = SITUATIONS.find((x) => x.id === id);
  if (!s) return;
  const lex = await lexiqueActuel();
  if (s.besoin && !lex.some((m) => m.hangul === s.besoin)) {
    const p = PROPOSITIONS.find((x) => x.hangul === s.besoin);
    conv.situation = null;
    prof(`Pour la situation « ${s.nom} », il me faut le mot ${s.besoin} dans Mes mots.`);
    if (p) propositionAjout(p);
    return;
  }
  conv.situation = s;
  conv.notionCourante = null;
  prof(`Très bien : situation « ${s.nom} ». Nous allons travailler les notions suivantes : ${s.notions.map((x) => notion(x).nom).join(" ; ")}.`);
  await nouvelExercice();
}

// ---------- Affichage ----------
function chipsHtml() {
  const exo = conv.exo;
  if (!exo || !(conv.phase === "exo")) return "";
  const choisis = conv.choisis.map((t, i) => `<button class="comp-mot" data-retirer="${i}" aria-label="Retirer ${echapper(t)}">${echapper(t)}</button>`).join("");
  const pool = exo.pool.map((t, i) => `<button class="comp-mot pool" data-pool="${i}">${echapper(t)}</button>`).join("");
  return `
    <p class="petit">Votre phrase :</p>
    <div class="phrase-chips" aria-live="polite">${choisis || '<span class="petit">touchez les éléments dans l\'ordre</span>'}</div>
    <p class="petit" style="margin-top:8px">Éléments à disposition :</p>
    <div class="morceaux">${pool}</div>`;
}

function zoneActions() {
  const boutons = [];
  if (conv.phase === "exo") {
    boutons.push(`<button class="bouton" data-verifier="1" ${conv.choisis.length ? "" : "disabled"}>Vérifier la phrase</button>`);
    boutons.push(`<button class="bouton petit-bouton" data-recommencer="1">Recommencer la phrase</button>`);
    if (conv.essais >= 2) boutons.push(`<button class="bouton petit-bouton" data-passer="1">Passer à une autre phrase</button>`);
  }
  if (conv.phase === "question" && conv.exo) {
    const n = notion(conv.exo.notion);
    boutons.push(n.question.options.map((o) => `<button class="bouton petit-bouton" data-question="${echapper(o)}">${echapper(o)}</button>`).join(""));
  }
  if (conv.propositions?.length) {
    boutons.push(`<button class="bouton" data-ajout="1">Confirmer l'ajout</button><button class="bouton petit-bouton" data-ajout-non="1">Non merci</button>`);
  }
  boutons.push(`<button class="bouton petit-bouton" data-explication="1">Demander une explication</button>`);
  if (conv.phase !== "exo") boutons.push(`<button class="bouton petit-bouton" data-continuer="1">Continuer</button>`);
  return boutons.join(" ");
}

function situationsHtml() {
  const liste = SITUATIONS.map((s) => `<button class="bouton petit-bouton" data-situation="${s.id}">${echapper(s.nom)}</button>`).join(" ");
  const attente = PAS_ENCORE.map((x) => `<li class="petit">${echapper(x)} : pas encore, il faut d'abord ajouter du vocabulaire et des notions.</li>`).join("");
  return `<p class="petit">Situations proposées :</p><div class="mot-actions">${liste}</div><ul class="liste-simple">${attente}</ul>`;
}

export async function afficherConversation(vue) {
  if (!conv) return;
  const fil = conv.messages.map((m) => `<div class="bulle ${m.auteur}">${m.html}</div>`).join("");
  vue.innerHTML = `${enTete("Conversation", "Conversation avec mon Professeur 💬", "")}
    <section class="carte conv">
      <p class="petit avertissement">Professeur guidé par règles : pas une intelligence artificielle. Les exercices viennent de votre lexique ; les réponses libres ne sont corrigées que sur les modèles prévus.</p>
      <div class="fil" id="fil">${fil}</div>
      <div class="zone-exo">${chipsHtml()}</div>
      <form data-form="texte" class="formulaire" style="margin-top:10px">
        <label>Ou écrivez la phrase en Hangul
          <input class="champ" name="texte" lang="ko" autocomplete="off" autocapitalize="off" ${conv.phase === "exo" ? "" : "disabled"}>
        </label>
        <button class="bouton petit-bouton" type="submit" ${conv.phase === "exo" ? "" : "disabled"}>Envoyer</button>
      </form>
      <div class="mot-actions" style="margin-top:10px">${zoneActions()}</div>
      ${situationsHtml()}
      <div class="mot-actions" style="margin-top:14px">
        <button class="bouton petit-bouton" data-situations="1">Choisir une situation</button>
        <button class="bouton petit-bouton" data-terminer="1">Terminer la conversation</button>
      </div>
    </section>`;
  const f = document.getElementById("fil");
  if (f) f.scrollTop = f.scrollHeight;
  brancherConv(vue);
}

function brancherConv(vue) {
  vue.onclick = async (e) => {
    const t = e.target.closest("button");
    if (!t || !conv) return;
    const d = t.dataset;
    if (d.pool !== undefined) {
      conv.choisis.push(conv.exo.pool[Number(d.pool)]);
      return rerendre();
    }
    if (d.retirer !== undefined) { conv.choisis.splice(Number(d.retirer), 1); return rerendre(); }
    if (d.verifier !== undefined) { await verifierChoix(); return rerendre(); }
    if (d.passer !== undefined) { await nouvelExercice(); return rerendre(); }
    if (d.recommencer !== undefined) { conv.choisis = []; return rerendre(); }
    if (d.question !== undefined) { await repondreQuestion(d.question); return rerendre(); }
    if (d.explication !== undefined) { explication(); return rerendre(); }
    if (d.continuer !== undefined) { await nouvelExercice(); return rerendre(); }
    if (d.situation !== undefined) { await choisirSituation(d.situation); return rerendre(); }
    if (d.situations !== undefined) { conv.situation = null; prof("Choisissez une situation ci-dessous."); return rerendre(); }
    if (d.ajout !== undefined) {
      const p = conv.propositions[0];
      const lex = await lexiqueActuel();
      if (!lex.some((m) => m.hangul === p.hangul)) await ajouterMot({ francais: p.francais, hangul: p.hangul, groupe: p.groupe });
      conv.propositions = [];
      prof(`${p.hangul} est ajouté à Mes mots. Il est disponible tout de suite dans les exercices.`);
      return rerendre();
    }
    if (d.ajoutNon !== undefined) { conv.propositions = []; prof("D'accord, rien n'est ajouté."); return rerendre(); }
    if (d.terminer !== undefined) { await fin(); return; }
  };
  vue.onsubmit = async (e) => {
    e.preventDefault();
    if (!conv || conv.phase !== "exo") return;
    const texte = e.target.elements.texte.value.trim();
    if (!texte) return;
    await verifierTexte(texte);
    return rerendre();
  };
}

async function rerendre() {
  const vue = document.getElementById("view");
  if (vue && conv) await afficherConversation(vue);
}

// ---------- Cycle de vie ----------
export async function commencer() {
  if (conv) return;
  const s = await commencerSession("conversation");
  conv = { sessionId: s.id, debut: Date.now(), messages: [], phase: "libre", exo: null, choisis: [], essais: 0, notionCourante: null, situation: null, revoir: null, propositions: [] };
  intro();
  await nouvelExercice();
}

export function estActive() { return !!conv; }

export async function fin() {
  if (!conv) return;
  const s = conv;
  conv = null;
  await terminerSession(s.sessionId, Date.now() - s.debut, 0);
  const vue = document.getElementById("view");
  if (vue) {
    vue.innerHTML = `${enTete("Conversation", "Conversation terminée 🌷", "")}
      <section class="carte"><p>Vos réponses sont enregistrées : le Professeur en tiendra compte dans vos prochaines révisions.</p>
      <div class="mot-actions" style="margin-top:12px"><button class="bouton" id="retour-prof">Retour au Professeur</button></div></section>`;
    document.getElementById("retour-prof")?.addEventListener("click", () => { window.location.hash = "professeur"; });
  }
}

// Appelé quand on quitte la rubrique Professeur.
// Quitter la rubrique arrête le chronomètre de la séance, mais le fil de conversation est conservé.
export async function arreter() {
  if (!conv || !conv.sessionId) return;
  const s = conv;
  await terminerSession(s.sessionId, Date.now() - s.debut, 0);
  s.sessionId = null;
}

// Revenir sur la rubrique reprend une nouvelle séance chronométrée.
export async function reprendre() {
  if (!conv || conv.sessionId) return;
  const session = await commencerSession("conversation");
  conv.sessionId = session.id;
  conv.debut = Date.now();
}

export async function resumeAnalyse() { return analyserMots(); }
