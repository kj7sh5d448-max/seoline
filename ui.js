// Outils communs aux rubriques : affichage sûr, en-têtes, chronomètre de révision et vérification des réponses.
import { normaliser } from "./lexique.js";

export function echapper(texte) {
  return String(texte ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function enTete(sur, titre, texte = "") {
  return `
    <header class="entete">
      <p class="eyebrow">${echapper(sur)}</p>
      <h1>${titre} <span class="coeur emoji" aria-hidden="true">🩷</span></h1>
      ${texte ? `<p>${echapper(texte)}</p>` : ""}
    </header>`;
}

// Vérifie une réponse en français (casse et accents ignorés) ou en coréen (espaces ignorés).
export function reponseJuste(saisie, attendu, langue = "fr") {
  if (langue === "ko") {
    return String(saisie ?? "").replace(/\s+/g, "") === String(attendu ?? "").replace(/\s+/g, "");
  }
  return normaliser(saisie) === normaliser(attendu);
}

export function melanger(liste) {
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie;
}

export function echantillon(liste, n) {
  return melanger(liste).slice(0, n);
}

// Chronomètre : démarre au début de l'activité, s'arrête à la fin, se met en pause
// à la demande ou après 3 minutes sans action. Ouvrir l'application ne compte pas.
const PAUSE_INACTIVITE_MS = 3 * 60 * 1000;

export class Chrono {
  constructor(surChangement = () => {}) {
    this.cumul = 0;
    this.depart = null;
    this.derniereAction = Date.now();
    this.surChangement = surChangement;
    this.minuteur = null;
    this.actif = false;
    this.motifPause = "";
    this._action = () => { this.derniereAction = Date.now(); };
  }

  get ms() {
    return this.cumul + (this.depart !== null ? Date.now() - this.depart : 0);
  }

  get enCours() { return this.depart !== null; }

  demarrer() {
    this.actif = true;
    this.reprendre("");
    for (const e of ["pointerdown", "keydown", "touchstart"]) document.addEventListener(e, this._action, { passive: true });
    this.minuteur = setInterval(() => {
      if (this.enCours && Date.now() - this.derniereAction > PAUSE_INACTIVITE_MS) {
        this.pause("Pause automatique après 3 minutes sans action.");
      }
      this.surChangement();
    }, 1000);
  }

  pause(motif = "Pause") {
    if (this.depart === null) return;
    this.cumul += Date.now() - this.depart;
    this.depart = null;
    this.motifPause = motif;
    this.surChangement();
  }

  reprendre(motif = "") {
    if (this.depart !== null) return;
    this.depart = Date.now();
    this.derniereAction = Date.now();
    this.motifPause = motif;
    this.surChangement();
  }

  arreter() {
    this.pause("Terminé");
    this.actif = false;
    clearInterval(this.minuteur);
    for (const e of ["pointerdown", "keydown", "touchstart"]) document.removeEventListener(e, this._action);
  }
}

export function formaterDuree(ms) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h} h ${mm} min` : `${m} min ${ss} s`;
}
