// Réviser : onze activités, toutes fondées sur le lexique réel et sur les réponses enregistrées.
// Chaque réponse est enregistrée aussitôt ; quitter ou arrêter n'efface rien.
import { listerMots, normaliser, ajouterVariante, lireVariantes } from "./lexique.js";
import { analyserMots, commencerSession, terminerSession, enregistrerResultat, enregistrerControle, ACTIVITES } from "./suivi.js";
import { prononcer, voixCoreenneDisponible } from "./audio.js";
import { Chrono, enTete, echapper, reponseJuste, melanger, echantillon, formaterDuree } from "./ui.js";

const DUREES = { courte: { nom: "Courte · 5 à 10 min", n: 8 }, moyenne: { nom: "Moyenne · 15 à 20 min", n: 18 }, longue: { nom: "Longue · 30 min et plus", n: 35 } };
const DESCRIPTIONS = {
  "revision-jour": "Une séance mélangée, préparée à partir de vos résultats.",
  "fr-ko": "Lisez le français, écrivez le coréen en Hangul.",
  "ko-fr": "Lisez le coréen, donnez le sens en français.",
  "hangul-rom": "Lisez le Hangul et écrivez la romanisation que vous avez complétée.",
  dictee: "Écoutez le mot coréen, puis écrivez-le au clavier.",
  quiz: "Quatre propositions, une seule juste. Correction après chaque réponse.",
  controle: "Dix mots au hasard. La note est donnée à la fin, avec les corrections.",
  lecture: "Lisez une phrase coréenne, écoutez-la, trouvez son sens.",
  association: "Soixante secondes pour répondre le plus possible. Bilan à la fin.",
  phrase: "Remettez les mots d'une phrase déjà présente dans votre lexique dans le bon ordre.",
  retravailler: "Vos mots en difficulté, ceux que le Professeur vous recommande de revoir.",
};

let pendant = null;      // séance en cours
let demande = null;      // activité proposée par le Professeur

// Le Professeur peut ouvrir directement une activité.
export function preparerSeance(activite) { demande = activite; }

// Appelé quand on quitte la rubrique : la séance est arrêtée, les réponses restent enregistrées.
export async function arreter() {
  if (!pendant) return;
  const s = pendant;
  pendant = null;
  s.chrono.arreter();
  await terminerSession(s.sessionId, s.chrono.ms, s.reponses);
}

function melangeParPriorite(analyses) {
  const a = analyses.filter((x) => x.aRetravailler);
  const b = analyses.filter((x) => !x.aRetravailler && !x.maitrise);
  const c = analyses.filter((x) => x.maitrise);
  return [...melanger(a), ...melanger(b), ...melanger(c)];
}

// ---------- Construction des questions ----------
function saisie(mot, sens, audio = false) {
  if (sens === "fr-ko") return { type: "saisie", sens, mot, prompt: mot.francais, promptLangue: "fr", attendu: mot.hangul, langue: "ko", consigne: "Écrivez le mot en coréen (Hangul)." };
  if (sens === "ko-fr") return { type: "saisie", sens, mot, prompt: mot.hangul, promptLangue: "ko", attendu: mot.francais, langue: "fr", consigne: "Donnez le sens en français." };
  if (sens === "rom") return { type: "saisie", sens, mot, prompt: mot.hangul, promptLangue: "ko", attendu: mot.romanisation, langue: "fr", consigne: "Écrivez la romanisation de ce mot." };
  if (sens === "dictee") {
    return audio
      ? { type: "saisie", sens, mot, prompt: null, attendu: mot.hangul, langue: "ko", consigne: "Écoutez, puis écrivez le mot au clavier." }
      : { type: "saisie", sens, mot, prompt: mot.francais, promptLangue: "fr", attendu: mot.hangul, langue: "ko", consigne: "Pas de voix coréenne sur cet appareil : écrivez le mot coréen d'après le français." };
  }
  throw new Error("sens inconnu");
}

function qcm(mot, tous, sens) {
  const autres = melanger(tous.filter((m) => m.francais !== mot.francais && m.francais)).slice(0, 3);
  const options = melanger([mot.francais, ...autres.map((m) => m.francais)]);
  return { type: "qcm", sens, mot, prompt: mot.hangul, promptLangue: "ko", options, attendu: mot.francais, consigne: sens === "lecture" ? "Lisez, écoutez, puis choisissez le sens." : "Choisissez le sens juste." };
}

function phrase(mot) {
  const morceaux = mot.hangul.split(/\s+/).filter(Boolean);
  return { type: "phrase", sens: "phrase", mot, morceaux: melanger(morceaux.map((t, i) => ({ id: i, t }))), attendu: morceaux.join(" "), construit: [], consigne: "Touchez les mots dans le bon ordre." };
}

async function construire(activite) {
  const analyses = await analyserMots();
  const tous = await listerMots();
  const multi = tous.filter((m) => /\s/.test(m.hangul));
  const variantes = await lireVariantes();
  const pool = melangeParPriorite(analyses).map((a) => a.mot);
  const pick = (n, liste = pool) => liste.slice(0, n);
  const alterne = (liste, sensA, sensB) => liste.map((m, i) => saisie(m, i % 2 ? sensB : sensA));
  let questions = [];
  let message = "";

  switch (activite) {
    case "revision-jour": {
      const n = pendant?.n ?? DUREES.moyenne.n;
      const mots = pick(n);
      questions = mots.map((m, i) => {
        const cycle = i % 4;
        if (cycle === 1) return qcm(m, tous, "quiz");
        if (cycle === 2 && m.romanisation) return saisie(m, "rom");
        if (cycle === 3 && /\s/.test(m.hangul) && multi.length) return phrase(m);
        return saisie(m, i % 2 ? "ko-fr" : "fr-ko");
      });
      break;
    }
    case "fr-ko": questions = pick(10).map((m) => saisie(m, "fr-ko")); break;
    case "ko-fr": questions = pick(10).map((m) => saisie(m, "ko-fr")); break;
    case "hangul-rom": {
      const avec = pool.filter((m) => m.romanisation);
      if (!avec.length) message = "Aucun mot n'a encore de romanisation. Complétez-la vous-même dans Mes mots : Séoline ne la génère jamais à votre place.";
      questions = pick(10, avec).map((m) => saisie(m, "rom"));
      break;
    }
    case "dictee": {
      const voix = await voixCoreenneDisponible();
      if (!voix) message = "Aucune voix coréenne n'est installée : la dictée se fera à partir du français.";
      questions = pick(10).map((m) => saisie(m, "dictee", voix));
      break;
    }
    case "quiz": questions = pick(10).map((m) => qcm(m, tous, "quiz")); break;
    case "controle": questions = echantillon(tous, 10).map((m, i) => saisie(m, i % 2 ? "ko-fr" : "fr-ko")); break;
    case "lecture": {
      const liste = multi.length ? multi : tous;
      questions = echantillon(liste, 8).map((m) => qcm(m, tous, "lecture"));
      break;
    }
    case "association": questions = melanger(tous).slice(0, 60).map((m, i) => saisie(m, i % 2 ? "ko-fr" : "fr-ko")); break;
    case "phrase": {
      if (!multi.length) message = "Aucune phrase de plusieurs mots n'est disponible dans le lexique.";
      questions = echantillon(multi, 8).map(phrase);
      break;
    }
    case "retravailler": {
      const liste = analyses.filter((a) => a.aRetravailler).map((a) => a.mot);
      if (!liste.length) message = "Aucun mot à retravailler pour l'instant. Répondez à quelques activités : Séoline repère vos difficultés.";
      questions = melanger(liste).slice(0, 15).map((m, i) => saisie(m, i % 2 ? "ko-fr" : "fr-ko"));
      break;
    }
    default: throw new Error("Activité inconnue");
  }
  return { questions, message, variantes };
}

// ---------- Séance ----------
async function lancer(activite, duree = "moyenne") {
  if (pendant) await arreter();
  const nDuree = DUREES[duree]?.n ?? DUREES.moyenne.n;
  pendant = { activite, n: nDuree, questions: [], i: 0, reponses: 0, bonnes: 0, details: [], feedback: null, phase: "chargement", message: "", variantes: new Map(), sessionId: null, chrono: null, debutAssoc: 0 };
  const cadre = pendant;
  const { questions, message, variantes } = await construire(activite);
  if (pendant !== cadre) return;
  for (const v of variantes) {
    if (!cadre.variantes.has(v.mot_id)) cadre.variantes.set(v.mot_id, []);
    cadre.variantes.get(v.mot_id).push(normaliser(v.texte));
  }
  const session = await commencerSession(activite);
  cadre.sessionId = session.id;
  cadre.questions = questions;
  cadre.message = message;
  cadre.phase = questions.length ? "question" : "vide";
  cadre.chrono = new Chrono(miseAJourChrono);
  cadre.chrono.demarrer();
  if (activite === "association") cadre.debutAssoc = 1;
  await rendre();
}

function miseAJourChrono() {
  const s = pendant;
  if (!s) return;
  if (s.debutAssoc && s.chrono.ms >= 60000 && s.phase === "question") { finir(); return; }
  const el = document.getElementById("chrono");
  if (el) el.textContent = `Temps : ${formaterDuree(s.chrono.ms)}${s.chrono.enCours ? "" : " · en pause"}${s.chrono.motifPause && !s.chrono.enCours ? " — " + s.chrono.motifPause : ""}`;
}

async function finir() {
  const s = pendant;
  if (!s || s.phase === "bilan") return;
  s.chrono.arreter();
  s.phase = "bilan";
  if (s.activite === "controle") {
    await enregistrerControle({ note: s.bonnes, details: s.details, sessionId: s.sessionId });
  }
  await terminerSession(s.sessionId, s.chrono.ms, s.reponses);
  await rendre();
}

async function enregistrer(q, reponse, juste) {
  const s = pendant;
  s.reponses += 1;
  if (juste) s.bonnes += 1;
  s.details.push({ mot: q.mot.francais, hangul: q.mot.hangul, reponse, attendu: q.attendu, correct: juste });
  await enregistrerResultat({ motId: q.mot.id, activite: s.activite, correct: juste, reponse, attendu: q.attendu, sessionId: s.sessionId });
}

function estJuste(q, saisieUtilisateur) {
  if (reponseJuste(saisieUtilisateur, q.attendu, q.langue === "ko" ? "ko" : "fr")) return true;
  const vs = pendant?.variantes.get(q.mot.id) ?? [];
  return vs.includes(normaliser(saisieUtilisateur));
}

function ceQuiAffiche(q) {
  if (q.type === "phrase") {
    const built = q.construit.map((i) => q.morceaux.find((m) => m.id === i)?.t ?? "").join(" ");
    return `
      <p class="phrase-construite" lang="ko" aria-live="polite">${echapper(built) || "…"}</p>
      <div class="morceaux">${q.morceaux.map((m) => `<button class="bouton petit-bouton" data-morceau="${m.id}" ${q.construit.includes(m.id) ? "disabled" : ""} lang="ko">${echapper(m.t)}</button>`).join("")}</div>
      <div class="mot-actions" style="margin-top:12px">
        <button class="bouton" data-verifier-phrase="1">Vérifier</button>
        <button class="bouton" data-effacer-phrase="1">Effacer</button>
      </div>`;
  }
  return "";
}

async function rendre() {
  const vue = document.getElementById("view");
  if (!vue) return;
  const s = pendant;
  if (!s) { return afficherMenu(vue); }
  if (s.phase === "bilan") return afficherBilan(vue);
  const nom = ACTIVITES[s.activite] ?? s.activite;

  if (s.phase === "vide") {
    vue.innerHTML = `${enTete("Réviser", nom, "")}
      <section class="carte"><p>${echapper(s.message || "Aucune question n'est disponible.")}</p>
      <div class="mot-actions" style="margin-top:14px"><button class="bouton" data-retour="1">Retour aux activités</button></div></section>`;
    brancher(vue);
    return;
  }

  const q = s.questions[s.i];
  const total = s.questions.length;
  const aAffiche = s.feedback;
  const audio = q.sens === "dictee" || q.sens === "lecture"
    ? `<button class="bouton" data-son="${echapper(q.mot.hangul)}">🔊 Écouter</button> <span class="petit" id="message-son" role="status"></span>`
    : "";
  const prompt = q.prompt
    ? `<p class="question ${q.promptLangue === "ko" ? "ko" : ""}" ${q.promptLangue === "ko" ? 'lang="ko"' : ""}>${echapper(q.prompt)}</p>`
    : `<p class="question">🔊</p>`;

  let zone = "";
  if (q.type === "qcm") {
    zone = `<div class="choix">${q.options.map((o, k) => `<button class="bouton choix-bouton" data-choix="${echapper(o)}" ${aAffiche ? "disabled" : ""}>${echapper(o)}</button>`).join("")}</div>`;
  } else if (q.type === "phrase") {
    zone = ceQuiAffiche(q);
  } else {
    zone = `<form data-form="saisie" class="formulaire">
      <label>${echapper(q.consigne)}<input class="champ" name="reponse" ${q.langue === "ko" ? 'lang="ko"' : ""} autocomplete="off" autocapitalize="off" ${aAffiche ? "disabled" : ""} autofocus></label>
      ${aAffiche ? "" : `<button class="bouton" type="submit">Valider</button>`}
    </form>`;
  }

  let retour = "";
  if (aAffiche) {
    const f = s.feedback;
    const montrer = !["controle", "association"].includes(s.activite);
    if (montrer) {
      retour = `<div class="retour ${f.juste ? "juste" : "faux"}" role="status">
        <p><strong>${f.juste ? "Juste" : "À revoir"} ${f.juste ? "✨" : "🌷"}</strong></p>
        ${f.juste ? "" : `<p>Réponse attendue : <span ${q.langue === "ko" || q.attendu === q.mot.hangul ? 'lang="ko"' : ""}>${echapper(f.attendu)}</span></p>`}
        ${!f.juste && q.type === "saisie" ? `<button class="bouton petit-bouton" data-variante="1">Ma réponse est une variante validée</button>` : ""}
      </div>`;
    }
    retour += `<div class="mot-actions" style="margin-top:14px"><button class="bouton" data-suivant="1">${s.i + 1 >= total ? "Voir le bilan" : "Suivant"}</button></div>`;
  }

  vue.innerHTML = `
    ${enTete("Réviser", nom, "")}
    <section class="carte">
      <p class="petit" id="chrono">Temps : ${formaterDuree(s.chrono.ms)}${s.chrono.enCours ? "" : " · en pause"}</p>
      <p class="petit">Question ${Math.min(s.i + 1, total)} sur ${total} · ${echapper(q.consigne ?? "")}</p>
      ${prompt}
      ${audio}
      ${zone}
      ${retour}
    </section>
    <section class="carte">
      <div class="mot-actions">
        ${s.chrono.enCours ? `<button class="bouton" data-pause="1">Pause</button>` : `<button class="bouton" data-reprendre="1">Reprendre</button>`}
        <button class="bouton" data-arreter="1">Arrêter et voir le bilan</button>
      </div>
      <p class="petit" style="margin-top:10px">Vos réponses sont enregistrées au fur et à mesure : arrêter ne supprime rien.</p>
    </section>`;
  brancher(vue, q);
  if (q.sens === "dictee" && q.prompt === null) prononcer(q.mot.hangul);
  setTimeout(() => vue.querySelector("input[name=reponse]:not([disabled])")?.focus(), 50);
}

function brancher(vue, q) {
  vue.onclick = async (e) => {
    const t = e.target.closest("button");
    if (!t || !pendant) return;
    const s = pendant;
    if (t.dataset.retour) { await rendre(); return; }
    if (t.dataset.pause) { s.chrono.pause("Pause manuelle"); await rendre(); return; }
    if (t.dataset.reprendre) { s.chrono.reprendre(""); await rendre(); return; }
    if (t.dataset.arreter) { await finir(); return; }
    if (t.dataset.son !== undefined) {
      const r = await prononcer(t.dataset.son);
      const m = document.getElementById("message-son");
      if (m) m.textContent = r.ok ? "" : r.message;
      return;
    }
    if (t.dataset.suivant) { s.i += 1; s.feedback = null; if (s.i >= s.questions.length) await finir(); else await rendre(); return; }
    if (t.dataset.choix !== undefined) {
      const cur = s.questions[s.i];
      if (s.feedback) return;
      const juste = normaliser(t.dataset.choix) === normaliser(cur.attendu);
      s.feedback = { juste, attendu: cur.attendu };
      await enregistrer(cur, t.dataset.choix, juste);
      if (s.activite === "association") { s.i += 1; s.feedback = null; if (s.i >= s.questions.length) await finir(); else await rendre(); return; }
      await rendre();
      return;
    }
    if (t.dataset.morceau !== undefined) {
      const cur = s.questions[s.i];
      if (cur.type !== "phrase") return;
      cur.construit.push(Number(t.dataset.morceau));
      await rendre();
      return;
    }
    if (t.dataset.effacerPhrase) { const cur = s.questions[s.i]; cur.construit = []; await rendre(); return; }
    if (t.dataset.verifierPhrase) {
      const cur = s.questions[s.i];
      const built = cur.construit.map((i) => cur.morceaux.find((m) => m.id === i)?.t ?? "").join(" ");
      const juste = reponseJuste(built, cur.attendu, "ko");
      s.feedback = { juste, attendu: cur.attendu };
      await enregistrer(cur, built, juste);
      await rendre();
      return;
    }
    if (t.dataset.variante) {
      const cur = s.questions[s.i];
      const texte = cur.feedbackTexte ?? "";
      const saisieFormulaire = document.querySelector("input[name=reponse]")?.value ?? "";
      const v = (saisieFormulaire || texte).trim();
      if (!v) { alert("Aucune réponse à valider."); return; }
      await ajouterVariante(cur.mot.id, v);
      if (!s.variantes.has(cur.mot.id)) s.variantes.set(cur.mot.id, []);
      s.variantes.get(cur.mot.id).push(normaliser(v));
      s.feedback.juste = true;
      await rendre();
    }
  };

  vue.onsubmit = async (e) => {
    e.preventDefault();
    if (!pendant || e.target.dataset.form !== "saisie") return;
    const s = pendant;
    const cur = s.questions[s.i];
    if (s.feedback) return;
    const valeur = e.target.elements.reponse.value;
    cur.feedbackTexte = valeur;
    const juste = estJuste(cur, valeur);
    s.feedback = { juste, attendu: cur.attendu };
    await enregistrer(cur, valeur, juste);
    if (s.activite === "controle" || s.activite === "association") {
      s.i += 1; s.feedback = null;
      if (s.i >= s.questions.length) { await finir(); return; }
    }
    await rendre();
  };
}

function afficherMenu(vue) {
  const boutons = Object.entries(ACTIVITES)
    .filter(([k]) => !k.startsWith("ecriture") && k !== "conversation")
    .map(([k, nom]) => {
      if (k === "revision-jour") {
        return `<section class="carte">
          <h2>${echapper(nom)} <span class="emoji" aria-hidden="true">🌸</span></h2>
          <p class="petit">${echapper(DESCRIPTIONS[k])}</p>
          <div class="mot-actions" style="margin-top:12px">
            ${Object.entries(DUREES).map(([d, v]) => `<button class="bouton petit-bouton" data-lancer="revision-jour" data-duree="${d}">${echapper(v.nom)}</button>`).join("")}
          </div></section>`;
      }
      const description = DESCRIPTIONS[k] ?? "";
      return `<section class="carte activite">
        <h2>${echapper(nom)}</h2>
        <p class="petit">${echapper(description)}</p>
        <button class="bouton petit-bouton" style="margin-top:10px" data-lancer="${k}" data-duree="moyenne">Commencer</button>
      </section>`;
    }).join("");

  vue.innerHTML = `
    ${enTete("Révision", "Réviser 📖", "Onze activités, dont une séance du jour. Le temps réel est mesuré pendant l'activité ; ouvrir l'application ne compte pas.")}
    ${demande ? `<p class="petit">Le Professeur vous propose : ${echapper(ACTIVITES[demande] ?? demande)}.</p>` : ""}
    ${boutons}`;

  vue.onclick = async (e) => {
    const t = e.target.closest("button[data-lancer]");
    if (!t) return;
    demande = null;
    await lancer(t.dataset.lancer, t.dataset.duree);
  };
  vue.onsubmit = null;
  vue.oninput = null;
  vue.onchange = null;
}

function afficherBilan(vue) {
  const s = pendant;
  const total = s.reponses;
  const note = total ? Math.round((s.bonnes / total) * 100) : 0;
  const erreurs = s.details.filter((d) => !d.correct);
  const titre = s.activite === "controle" ? `Note : ${s.bonnes} / ${s.questions.length}` : `${s.bonnes} bonne(s) sur ${total}`;
  const corrections = s.activite === "controle"
    ? `<h2 style="margin-top:14px">Corrections</h2><ul class="liste-mots">${s.details.map((d) => `<li class="mot"><div class="mot-texte"><p class="mot-fr">${echapper(d.mot)}</p><p class="mot-ko" lang="ko">${echapper(d.hangul)}</p><p class="petit">Votre réponse : ${echapper(d.reponse)} · ${d.correct ? "juste" : "attendu : " + echapper(d.attendu)}</p></div></li>`).join("")}</ul>`
    : "";
  vue.innerHTML = `
    ${enTete("Bilan", ACTIVITES[s.activite] ?? s.activite, "")}
    <section class="carte">
      <h2>${echapper(titre)} <span class="emoji" aria-hidden="true">🌷</span></h2>
      <p class="petit">Temps passé : ${formaterDuree(s.chrono.ms)} · taux de réussite : ${total ? note : 0} %</p>
      <p class="petit" style="margin-top:8px">${erreurs.length ? `${erreurs.length} erreur(s) ont été notées : le Professeur en tiendra compte.` : total ? "Aucune erreur sur cette séance." : "Aucune réponse n'a été donnée."}</p>
      ${corrections}
      <div class="mot-actions" style="margin-top:14px"><button class="bouton" data-fin="1">Retour aux activités</button></div>
    </section>`;
  vue.onclick = async (e) => {
    if (!e.target.closest("button[data-fin]")) return;
    pendant = null;
    await rendre();
  };
  vue.onsubmit = null;
}

// Point d'entrée de la rubrique.
export async function afficher(vue) {
  if (pendant) { await rendre(); return; }
  afficherMenu(vue);
}
