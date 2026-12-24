// Écriture : reconstruction du Hangul par sélection de composants, au toucher.
// Aucun tracé, aucune zone de dessin : Séoryne (tablette) reste l'outil de l'écriture manuscrite.
// 1 · Reconstruction guidée (modèle affiché) · 2 · Reconstruction autonome (sans modèle)
// 3 · Contrôle mélangé (plusieurs mots, correction à la fin).
import { listerMots, GROUPES } from "./lexique.js";
import { commencerSession, terminerSession, enregistrerResultat } from "./suivi.js";
import { enTete, echapper, melanger, echantillon, reponseJuste } from "./ui.js";

const ORDRE = Object.keys(GROUPES);
const CONSONNES = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const VOYELLES = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
// Index de finale : 0 = pas de finale ; les autres suivent l'ordre Unicode des syllabes.
const FINALES = " ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
const BASE = 0xac00;

// Décompose une syllabe en composants (caractères de jamo de compatibilité).
export function decomposer(ch) {
  const c = ch.codePointAt(0) - BASE;
  const L = Math.floor(c / 588);
  const V = Math.floor((c % 588) / 28);
  const T = c % 28;
  return { L: CONSONNES[L], V: VOYELLES[V], T: T ? FINALES[T] : "" };
}

// Assemble des composants en syllabe Hangul.
export function assembler(L, V, T = "") {
  if (!L || !V) return "";
  const li = CONSONNES.indexOf(L);
  const vi = VOYELLES.indexOf(V);
  const ti = T ? FINALES.indexOf(T) : 0;
  if (li < 0 || vi < 0 || ti < 0) return "";
  return String.fromCodePoint(BASE + (li * 21 + vi) * 28 + ti);
}

const estSyllabe = (ch) => /[\uac00-\ud7a3]/.test(ch);

// Un mot devient une suite de blocs à reconstruire ; la ponctuation reste affichée telle quelle.
function decouper(hangul) {
  return [...hangul].map((ch) => (estSyllabe(ch) ? { cible: ch, ...decomposer(ch), fixe: false } : { texte: ch, fixe: true }));
}

function composantsPour(mot, tous) {
  const blocs = decouper(mot.hangul).filter((b) => !b.fixe);
  const consonnes = new Set();
  const voyelles = new Set();
  for (const b of blocs) { consonnes.add(b.L); voyelles.add(b.V); if (b.T) consonnes.add(b.T); }
  // Composants de distraction, pris dans l'ensemble du lexique.
  const autresC = [...CONSONNES].filter((c) => !consonnes.has(c));
  const autresV = [...VOYELLES].filter((v) => !voyelles.has(v));
  return {
    consonnes: melanger([...consonnes, ...melanger(autresC).slice(0, 4)]),
    voyelles: melanger([...voyelles, ...melanger(autresV).slice(0, 3)]),
  };
}

let etat = null;

function nouvelEtatMot(mot, tous) {
  const blocs = decouper(mot.hangul);
  return {
    mot, blocs,
    composants: composantsPour(mot, tous),
    k: blocs.findIndex((b) => !b.fixe),
    sel: { L: "", V: "", T: "" },
    construits: blocs.map((b) => (b.fixe ? b.texte : "")),
    bonBloc: blocs.map(() => null),
    message: "",
    termine: false,
  };
}

export async function arreter() {
  if (!etat || !etat.sessionId) { etat = null; return; }
  const s = etat;
  etat = null;
  await terminerSession(s.sessionId, Date.now() - s.debut, s.resultats.length);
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
  // Les mots à reconstruire sont tirés du lexique réel ; les expressions avec ponctuation restent possibles.
  const mots = echantillon(pool, etape === 3 ? 10 : 8);
  const activite = { 1: "ecriture-1", 2: "ecriture-2", 3: "ecriture-3" }[etape];
  const session = await commencerSession(activite);
  etat = {
    etape, groupe, activite, tous, mots, i: 0, resultats: [], saisies: [],
    fini: false, sessionId: session.id, debut: Date.now(),
    courant: nouvelEtatMot(mots[0], tous),
  };
  await rendre();
}

function titreEtape(e) {
  return { 1: "Reconstruction guidée", 2: "Reconstruction autonome", 3: "Contrôle mélangé" }[e];
}

function blocsHtml(c) {
  return `<div class="blocs" aria-label="Syllabes à reconstruire">${c.blocs.map((b, k) => {
    if (b.fixe) return `<span class="bloc-fixe" aria-hidden="true">${echapper(b.texte)}</span>`;
    const fait = c.construits[k];
    const actif = k === c.k;
    const modele = etat.etape === 1 && !fait ? `<span class="modele-bloc" aria-hidden="true">${echapper(b.cible)}</span>` : "";
    return `<span class="bloc ${actif ? "actif" : ""} ${fait ? "fait" : ""}" lang="ko">${fait ? echapper(fait) : modele}</span>`;
  }).join("")}</div>`;
}

function slotsHtml(c) {
  const s = c.sel;
  const slot = (nom, val, libelle) => `<button class="slot ${val ? "plein" : ""}" data-slot="${nom}" aria-label="${libelle} : ${val ? "retirer" : "vide"}">${val ? echapper(val) : libelle}</button>`;
  return `<div class="slots">${slot("L", s.L, "Initiale")}${slot("V", s.V, "Voyelle")}${slot("T", s.T, "Finale")}</div>`;
}

async function rendre() {
  const vue = document.getElementById("view");
  if (!vue) return;
  if (!etat) return menu(vue);
  if (etat.fini) return bilan(vue);
  const c = etat.courant;
  const total = etat.mots.length;
  const reste = c.blocs.filter((b, k) => !b.fixe && !c.construits[k]).length;
  const aidePourTous = etat.etape === 1
    ? `<p class="petit">Le modèle gris indique la forme : touchez les composants dans l'ordre (initiale, voyelle, finale si elle existe).</p>`
    : `<p class="petit">Retrouvez les composants sans modèle : initiale, voyelle, puis finale si le bloc en comporte une.</p>`;

  const boutons = `
    <p class="petit" style="margin-top:12px">Consonnes</p>
    <div class="composants">${c.composants.consonnes.map((x) => `<button class="comp" data-comp="${x}" lang="ko">${x}</button>`).join("")}</div>
    <p class="petit" style="margin-top:10px">Voyelles</p>
    <div class="composants">${c.composants.voyelles.map((x) => `<button class="comp" data-comp="${x}" lang="ko">${x}</button>`).join("")}</div>`;

  const apercu = assembler(c.sel.L, c.sel.V, c.sel.T);
  const pasDeFinale = `<button class="bouton petit-bouton" data-sans-finale="1">Pas de finale</button>`;

  vue.innerHTML = `${enTete("Écriture", titreEtape(etat.etape), "")}
    <section class="carte">
      <p class="petit">Étape ${etat.etape} sur 3 · mot ${etat.i + 1} sur ${total}</p>
      <h2 class="francais-cible">${echapper(c.mot.francais)}</h2>
      ${blocsHtml(c)}
      <p class="petit" style="margin-top:6px">${reste} bloc(s) restant(s)</p>
      ${aidePourTous}
      <div class="apercu-bloc" lang="ko" aria-live="polite">${apercu ? echapper(apercu) : "·"}</div>
      ${slotsHtml(c)}
      <div class="mot-actions" style="margin-top:10px">
        <button class="bouton" data-valider-bloc="1" ${c.sel.L && c.sel.V ? "" : "disabled"}>Valider ce bloc</button>
        ${c.sel.L && c.sel.V && !c.sel.T ? pasDeFinale : ""}
        <button class="bouton petit-bouton" data-retirer-dernier="1">Retirer le dernier</button>
        <button class="bouton petit-bouton" data-recommencer="1">Recommencer ce mot</button>
      </div>
      ${c.message ? `<p class="retour faux" role="status">${echapper(c.message)}</p>` : ""}
    </section>
    <section class="carte">${boutons}</section>
    <section class="carte"><button class="bouton" data-arreter="1">Arrêter et voir le bilan</button>
      <p class="petit" style="margin-top:8px">Vos résultats sont enregistrés au fur et à mesure.</p></section>`;
  brancher(vue);
}

function ajouterComposant(valeur) {
  const c = etat.courant;
  const s = c.sel;
  c.message = "";
  if (VOYELLES.includes(valeur)) { s.V = valeur; return; }
  // Une consonne va d'abord en initiale, puis en finale.
  if (!s.L) s.L = valeur;
  else s.T = valeur;
}

async function validerBloc() {
  const c = etat.courant;
  const k = c.k;
  const b = c.blocs[k];
  const produit = assembler(c.sel.L, c.sel.V, c.sel.T);
  const juste = produit === b.cible;
  c.bonBloc[k] = juste;
  if (etat.etape === 1 && !juste) {
    c.message = "Ce bloc n'est pas le bon. Retirez un composant et recommencez ce bloc.";
    return rendre();
  }
  c.construits[k] = produit;
  c.sel = { L: "", V: "", T: "" };
  c.message = "";
  const suivant = c.blocs.findIndex((x, j) => j > k && !x.fixe);
  if (suivant !== -1) { c.k = suivant; return rendre(); }
  // Mot terminé : vérification de l'ensemble.
  const mot = c.blocs.map((x, j) => (x.fixe ? x.texte : c.construits[j])).join("");
  const attendu = c.mot.hangul;
  const ok = reponseJuste(mot, attendu, "ko");
  etat.saisies.push({ mot: c.mot, reponse: mot, juste: ok });
  etat.resultats.push({ juste: ok });
  await enregistrerResultat({ motId: c.mot.id, activite: etat.activite, correct: ok, reponse: mot, attendu, sessionId: etat.sessionId });
  if (etat.etape === 1 || etat.etape === 2) {
    etat.courant.termine = true;
    return rendre_fin_mot(ok, attendu);
  }
  return passerAuSuivant();
}

async function rendre_fin_mot(ok, attendu) {
  const vue = document.getElementById("view");
  const c = etat.courant;
  vue.innerHTML = `${enTete("Écriture", titreEtape(etat.etape), "")}
    <section class="carte">
      <div class="retour ${ok ? "juste" : "faux"}" role="status">
        <p><strong>${ok ? "Juste" : "À revoir"} ${ok ? "✨" : "🌷"}</strong></p>
        <p class="mot-ko" lang="ko" style="font-size:26px">${echapper(attendu)}</p>
        <p class="petit">${echapper(c.mot.francais)}</p>
      </div>
      <div class="mot-actions" style="margin-top:14px"><button class="bouton" data-suivant="1">${etat.i + 1 >= etat.mots.length ? "Voir le bilan" : "Mot suivant"}</button></div>
    </section>`;
  brancher(vue);
}

async function passerAuSuivant() {
  etat.i += 1;
  if (etat.i >= etat.mots.length) { etat.fini = true; return rendre(); }
  etat.courant = nouvelEtatMot(etat.mots[etat.i], etat.tous);
  return rendre();
}

function brancher(vue) {
  vue.onclick = async (e) => {
    const t = e.target.closest("button");
    if (!t || !etat) return;
    if (t.dataset.comp !== undefined) {
      ajouterComposant(t.dataset.comp);
      return rendre();
    }
    if (t.dataset.slot) {
      etat.courant.sel[t.dataset.slot] = "";
      return rendre();
    }
    if (t.dataset.sansFinale) { etat.courant.sel.T = ""; etat.courant.message = ""; return rendre(); }
    if (t.dataset.validerBloc !== undefined) return validerBloc();
    if (t.dataset.retirerDernier !== undefined) {
      const s = etat.courant.sel;
      if (s.T) s.T = ""; else if (s.V) s.V = ""; else s.L = "";
      return rendre();
    }
    if (t.dataset.recommencer !== undefined) { etat.courant = nouvelEtatMot(etat.mots[etat.i], etat.tous); return rendre(); }
    if (t.dataset.suivant !== undefined) return passerAuSuivant();
    if (t.dataset.arreter !== undefined) { etat.fini = true; return rendre(); }
  };
  vue.onsubmit = (e) => e.preventDefault();
}

async function bilan(vue) {
  const bons = etat.resultats.filter((r) => r.juste).length;
  const total = etat.resultats.length;
  const lignes = etat.saisies.map((s) => `
    <li class="mot"><div class="mot-texte"><p class="mot-fr">${echapper(s.mot.francais)}</p>
      <p class="mot-ko" lang="ko">${echapper(s.mot.hangul)}</p>
      <p class="petit">${s.juste ? "Juste" : `Votre reconstruction : <span lang="ko">${echapper(s.reponse)}</span> · attendu : <span lang="ko">${echapper(s.mot.hangul)}</span>`}</p></div></li>`).join("");
  vue.innerHTML = `${enTete("Écriture", "Bilan 🌷", "")}
    <section class="carte">
      <h2>${bons} juste(s) sur ${total}</h2>
      <p class="petit" style="margin-top:6px">Résultats enregistrés et transmis au Professeur.</p>
      ${etat.etape === 3 ? `<p class="petit">Les corrections sont données ci-dessous.</p>` : ""}
      <ul class="liste-mots" style="margin-top:12px">${lignes || "<li class='petit'>Aucun mot n'a été terminé.</li>"}</ul>
      <div class="mot-actions" style="margin-top:14px"><button class="bouton" data-fin="1">Retour à Écriture</button></div>
    </section>`;
  const s = etat;
  if (s.sessionId) await terminerSession(s.sessionId, Date.now() - s.debut, s.resultats.length);
  s.sessionId = null;
  vue.onclick = async (e) => {
    if (!e.target.closest("button[data-fin]")) return;
    etat = null;
    await rendre();
  };
}

function menu(vue) {
  const carte = (n, titre, texte) => `
    <section class="carte">
      <h2>${n} · ${titre}</h2>
      <p class="petit">${texte}</p>
      <button class="bouton petit-bouton" style="margin-top:10px" data-etape="${n}">Commencer</button>
    </section>`;
  vue.innerHTML = `${enTete("Méthode", "Écriture 📝", "Reconstruire le Hangul en sélectionnant ses composants : initiales, voyelles, finales. Tout se fait au toucher, sans tracé.")}
    <section class="carte"><label>Semaine ou groupe ${choixSemaine()}</label></section>
    ${carte(1, "Reconstruction guidée", "Le modèle gris est visible. Touchez les composants dans l'ordre, Séoline vérifie chaque bloc.")}
    ${carte(2, "Reconstruction autonome", "Plus de modèle : retrouvez les composants seul. Correction à la fin de chaque mot.")}
    ${carte(3, "Contrôle mélangé", "Plusieurs mots sans aide. Les corrections sont données à la fin.")}`;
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
