// Écriture : une méthode en trois étapes. Pas d'outil de stylet : tout se fait au doigt ou au clavier.
// 1 · Repassage : tracer sur un Hangul gris clair. 2 · Autonome : écrire sans modèle.
// 3 · Contrôle mélangé : mots de plusieurs semaines, corrections à la fin.
import { listerMots, GROUPES } from "./lexique.js";
import { commencerSession, terminerSession, enregistrerResultat } from "./suivi.js";
import { enTete, echapper, melanger, echantillon, reponseJuste } from "./ui.js";

const ORDRE = Object.keys(GROUPES);
let etat = null; // { etape, mots, i, groupe, resultats:[], sessionId, debut, saisies }

// Une seule source de vérité : la rubrique reste en mémoire tant qu'on ne la quitte pas.
export async function arreter() {
  if (!etat || !etat.sessionId) { etat = null; return; }
  const s = etat;
  etat = null;
  await terminerSession(s.sessionId, Date.now() - s.debut, s.resultats.length);
}

function syllabes(hangul) {
  return [...hangul.replace(/\s+/g, "")];
}

function choixSemaine() {
  return `<select class="champ" id="semaine">
    <option value="tous">Toutes les semaines</option>
    ${ORDRE.map((g) => `<option value="${g}" ${etat?.groupe === g ? "selected" : ""}>${echapper(GROUPES[g].libelle)}</option>`).join("")}
  </select>`;
}

async function demarrer(etape, groupe) {
  const tous = await listerMots();
  const pool = groupe === "tous" ? tous : tous.filter((m) => m.groupe === groupe);
  const mots = echantillon(pool, etape === 1 ? 6 : 8);
  const nom = { 1: "ecriture-1", 2: "ecriture-2", 3: "ecriture-3" }[etape];
  const session = await commencerSession(nom);
  etat = { etape, mots, i: 0, groupe, resultats: [], sessionId: session.id, debut: Date.now(), activite: nom, saisies: [], fini: false, auto: null };
  await rendre();
}

function carteEtape(num, titre, texte) {
  return `<p class="petit" style="margin-bottom:8px">Étape ${num} sur 3 · ${echapper(titre)}</p><p class="petit">${echapper(texte)}</p>`;
}

async function rendre() {
  const vue = document.getElementById("view");
  if (!vue) return;
  if (!etat) return menu(vue);
  if (etat.fini) return bilan(vue);
  const m = etat.mots[etat.i];
  const total = etat.mots.length;
  const numero = `Mot ${etat.i + 1} sur ${total}`;

  if (etat.etape === 1) {
    vue.innerHTML = `${enTete("Écriture", "Repassage 📝", "")}
      <section class="carte">
        ${carteEtape(1, "Repassage", "Tracez le mot avec le doigt, en suivant le Hangul gris clair.")}
        <p class="petit" style="margin-top:10px">${numero} · ${echapper(m.francais)}</p>
        <div class="tracage" id="zone-tracage">
          <span class="modele" lang="ko" aria-hidden="true">${echapper(m.hangul)}</span>
          <canvas id="trace" aria-label="Zone de tracé"></canvas>
        </div>
        <div class="mot-actions" style="margin-top:12px">
          <button class="bouton petit-bouton" data-effacer-trace="1">Effacer le tracé</button>
        </div>
        <p class="petit" style="margin-top:14px">Auto-évaluation : le tracé vous semble-t-il bien fait ?</p>
        <div class="mot-actions" style="margin-top:8px">
          <button class="bouton" data-auto="oui">Oui, bien tracé</button>
          <button class="bouton" data-auto="non">À revoir</button>
        </div>
      </section>`;
    initialiserTrace();
  } else {
    const cases = syllabes(m.hangul);
    const fini = etat.saisies[etat.i];
    const titre = etat.etape === 2 ? "Écriture autonome" : "Contrôle mélangé";
    const texte = etat.etape === 2
      ? "Écrivez le mot en coréen, sans modèle, dans les cases vides, puis vérifiez."
      : "Mots mélangés de plusieurs semaines. Les corrections seront données à la fin.";
    const bloc = `<div class="cases" aria-label="Cases à remplir">${cases.map((_, k) =>
      `<input class="case" lang="ko" maxlength="1" name="c${k}" autocomplete="off" autocapitalize="off">`).join("")}</div>`;
    const correction = (etat.etape === 2 && fini)
      ? `<div class="retour ${fini.juste ? "juste" : "faux"}" role="status"><p><strong>${fini.juste ? "Juste" : "À revoir"}</strong></p>${fini.juste ? "" : `<p>Attendu : <span lang="ko">${echapper(m.hangul)}</span></p>`}</div>
         <div class="mot-actions" style="margin-top:12px"><button class="bouton" data-suivant="1">${etat.i + 1 >= total ? "Voir le bilan" : "Suivant"}</button></div>`
      : `<div class="mot-actions" style="margin-top:12px"><button class="bouton" data-verifier="1">Valider ce mot</button></div>`;
    vue.innerHTML = `${enTete("Écriture", titre, "")}
      <section class="carte">
        ${carteEtape(etat.etape, etat.etape === 2 ? "Autonome" : "Contrôle", texte)}
        <p class="petit" style="margin-top:10px">${numero} · <strong>${echapper(m.francais)}</strong></p>
        <form data-form="ecrire">${bloc}</form>
        ${correction}
      </section>`;
  }
  brancher(vue);
  setTimeout(() => vue.querySelector("input.case:not([disabled])")?.focus(), 50);
}

// Zone de tracé : pointeur doigt ou souris, sans stylet.
function initialiserTrace() {
  const c = document.getElementById("trace");
  if (!c) return;
  const zone = document.getElementById("zone-tracage");
  const ratio = window.devicePixelRatio || 1;
  c.width = zone.clientWidth * ratio;
  c.height = zone.clientHeight * ratio;
  c.style.width = zone.clientWidth + "px";
  c.style.height = zone.clientHeight + "px";
  const ctx = c.getContext("2d");
  ctx.scale(ratio, ratio);
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#4A3B52";
  let trace = false;
  let dernier = null;
  const pos = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  c.addEventListener("pointerdown", (e) => { trace = true; dernier = pos(e); c.setPointerCapture(e.pointerId); });
  c.addEventListener("pointermove", (e) => {
    if (!trace) return;
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(dernier.x, dernier.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    dernier = p;
  });
  const fin = () => { trace = false; };
  c.addEventListener("pointerup", fin);
  c.addEventListener("pointercancel", fin);
  c.dataset.ctx = "ok";
  etat.effacerTrace = () => ctx.clearRect(0, 0, c.width, c.height);
}

async function repondre(juste, reponse, attendu) {
  const s = etat;
  s.resultats.push({ juste });
  await enregistrerResultat({ motId: s.mots[s.i].id, activite: s.activite, correct: juste, reponse, attendu, sessionId: s.sessionId });
}

function brancher(vue) {
  vue.onclick = async (e) => {
    const t = e.target.closest("button");
    if (!t || !etat) return;
    if (t.dataset.effacerTrace) { etat.effacerTrace?.(); return; }
    if (t.dataset.auto) {
      const m = etat.mots[etat.i];
      await repondre(t.dataset.auto === "oui", "auto-évaluation", m.hangul);
      etat.i += 1;
      if (etat.i >= etat.mots.length) etat.fini = true;
      await rendre();
      return;
    }
    if (t.dataset.verifier) {
      const m = etat.mots[etat.i];
      const cases = [...vue.querySelectorAll("input.case")].map((i) => i.value).join("");
      const juste = reponseJuste(cases, m.hangul, "ko");
      etat.saisies[etat.i] = { juste, reponse: cases };
      await repondre(juste, cases, m.hangul);
      if (etat.etape === 3) {
        // Contrôle : pas de correction pendant l'épreuve.
        etat.i += 1;
        if (etat.i >= etat.mots.length) etat.fini = true;
      }
      await rendre();
      return;
    }
    if (t.dataset.suivant) {
      etat.i += 1;
      if (etat.i >= etat.mots.length) etat.fini = true;
      await rendre();
    }
  };
  vue.onsubmit = (e) => e.preventDefault();
}

async function bilan(vue) {
  const bons = etat.resultats.filter((r) => r.juste).length;
  const total = etat.resultats.length;
  const lignes = etat.mots.map((m, k) => {
    const r = etat.saisies[k];
    return `<li class="mot"><div class="mot-texte"><p class="mot-fr">${echapper(m.francais)}</p><p class="mot-ko" lang="ko">${echapper(m.hangul)}</p>
      <p class="petit">${r ? (r.juste ? "Juste" : `Votre écriture : ${echapper(r.reponse)}`) : "Non vérifié"}</p></div></li>`;
  }).join("");
  vue.innerHTML = `${enTete("Écriture", "Bilan 🌷", "")}
    <section class="carte">
      <h2>${bons} juste(s) sur ${total}</h2>
      <p class="petit" style="margin-top:6px">Ces résultats sont enregistrés et transmis au Professeur. Pour la repassage, l'évaluation reste une auto-évaluation.</p>
      <ul class="liste-mots" style="margin-top:12px">${lignes}</ul>
      <div class="mot-actions" style="margin-top:14px"><button class="bouton" data-fin="1">Retour à Écriture</button></div>
    </section>`;
  const s = etat;
  await terminerSession(s.sessionId, Date.now() - s.debut, s.resultats.length);
  s.sessionId = null;
  vue.onclick = async (e) => {
    if (!e.target.closest("button[data-fin]")) return;
    etat = null;
    await rendre();
  };
}

function menu(vue) {
  vue.innerHTML = `${enTete("Méthode", "Écriture 📝", "Trois étapes pour apprendre la forme des mots : repasser, écrire seul, contrôler. Cela se fait au doigt ou au clavier de l'iPhone.")}
    <section class="carte">
      <label>Semaine ou groupe
        ${choixSemaine()}
      </label>
    </section>
    <section class="carte">
      <h2>1 · Repassage</h2>
      <p class="petit">Tracez le Hangul gris clair, puis faites votre auto-évaluation.</p>
      <button class="bouton petit-bouton" style="margin-top:10px" data-etape="1">Commencer</button>
    </section>
    <section class="carte">
      <h2>2 · Écriture autonome</h2>
      <p class="petit">Écrivez le mot sans modèle, dans les cases vides, puis vérifiez.</p>
      <button class="bouton petit-bouton" style="margin-top:10px" data-etape="2">Commencer</button>
    </section>
    <section class="carte">
      <h2>3 · Contrôle mélangé</h2>
      <p class="petit">Mots de plusieurs semaines. Corrections à la fin, résultats enregistrés.</p>
      <button class="bouton petit-bouton" style="margin-top:10px" data-etape="3">Commencer</button>
    </section>`;
  vue.onclick = async (e) => {
    const t = e.target.closest("button[data-etape]");
    if (!t) return;
    const groupe = document.getElementById("semaine")?.value || "tous";
    await demarrer(Number(t.dataset.etape), groupe);
  };
  vue.onsubmit = null;
}

export async function afficher(vue) {
  if (etat) { await rendre(); return; }
  menu(vue);
}
