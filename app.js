// Séoline : étape 1 (socle). Aucune donnée d'apprentissage n'est encore créée ni modifiée.
import { SALUTATIONS } from "./lexicon.js";

const RUBRIQUES = [
  { id: "accueil", nom: "Accueil", etape: null },
  { id: "reviser", nom: "Réviser", etape: 4 },
  { id: "ecriture", nom: "Écriture", etape: 5 },
  { id: "mes-mots", nom: "Mes mots", etape: 3 },
  { id: "professeur", nom: "Professeur", etape: 7 },
  { id: "progression", nom: "Progression", etape: 7 },
];
const ACCES_PAR_DEFAUT = ["reviser", "mes-mots", "professeur", "progression"];
const ACCES_MAX = 4;

// Petit accès au stockage : l'étape 2 migrera ces réglages vers IndexedDB.
const stock = {
  lire(cle, defaut) {
    try {
      const v = window.localStorage.getItem(cle);
      return v === null ? defaut : JSON.parse(v);
    } catch (_) { return defaut; }
  },
  ecrire(cle, valeur) {
    try { window.localStorage.setItem(cle, JSON.stringify(valeur)); return true; }
    catch (_) { return false; }
  },
};

const vue = document.getElementById("view");
let accesOuvert = false; // le panneau « Choisir mes accès » reste ouvert après un choix

// Salutation du jour : tirée au sort par jour parmi les entrées du lexique.
function salutationDuJour(date = new Date()) {
  const debut = new Date(date.getFullYear(), 0, 0);
  const jour = Math.floor((date - debut) / 86400000);
  return SALUTATIONS[jour % SALUTATIONS.length];
}

function dateFrancaise(date = new Date()) {
  const s = date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function echapper(texte) {
  return String(texte).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function enTete(sur, titre, texte) {
  return `
    <header class="entete">
      <p class="eyebrow">${echapper(sur)}</p>
      <h1>${echapper(titre)} <span class="coeur" aria-hidden="true">♡</span></h1>
      ${texte ? `<p>${echapper(texte)}</p>` : ""}
    </header>`;
}

function pastilleEtape(n) {
  return n ? `<span class="pastille">Disponible à l'étape ${n}</span>` : "";
}

// ---------- Accueil ----------
function pageAccueil() {
  const sal = salutationDuJour();
  const phrase = stock.lire("seoline.phrase", "");
  const acces = stock.lire("seoline.acces", ACCES_PAR_DEFAUT).filter((id) => RUBRIQUES.some((r) => r.id === id && r.id !== "accueil"));
  const accesAffiches = acces.length ? acces : ACCES_PAR_DEFAUT;

  const liens = accesAffiches.map((id) => {
    const r = RUBRIQUES.find((x) => x.id === id);
    return `<a href="#${r.id}"><strong>${echapper(r.nom)}</strong><span>${r.etape ? `étape ${r.etape}` : "ouvrir"}</span></a>`;
  }).join("");

  const puces = RUBRIQUES.filter((r) => r.id !== "accueil").map((r) => {
    const actif = accesAffiches.includes(r.id);
    return `<button class="puce" type="button" data-acces="${r.id}" aria-pressed="${actif}">${echapper(r.nom)}</button>`;
  }).join("");

  return `
    ${enTete(dateFrancaise(), "Accueil", "")}

    <section class="carte salutation lavande" aria-label="Salutation du jour">
      <p class="eyebrow">Salutation du jour</p>
      <p class="hangul coreen">${echapper(sal.hangul)}</p>
      <p class="traduction">${echapper(sal.francais)}</p>
    </section>

    <section class="carte rose" aria-label="Phrase personnalisée">
      <p class="eyebrow">Ma phrase</p>
      <p id="phrase-affichee" class="phrase ${phrase ? "" : "vide"}">${phrase ? echapper(phrase) : "Écrivez ici une phrase qui vous accompagne."}</p>
      <form id="form-phrase" hidden>
        <textarea id="champ-phrase" class="champ" rows="2" maxlength="140" aria-label="Votre phrase">${echapper(phrase)}</textarea>
        <button class="bouton" type="submit">Enregistrer</button>
      </form>
      <button class="lien-discret" type="button" id="modifier-phrase">Modifier ma phrase</button>
    </section>

    <section aria-label="Accès rapides">
      <p class="eyebrow" style="margin:6px 4px 10px">Accès rapides</p>
      <div class="acces">${liens}</div>
      <button class="lien-discret" type="button" id="modifier-acces" style="margin:10px 4px 0">Choisir mes accès (${ACCES_MAX} maximum)</button>
      <div id="panneau-acces" class="puces" ${accesOuvert ? "" : "hidden"}>${puces}</div>
      <p class="petit" id="note-acces" style="margin-top:8px" hidden>Vous avez atteint le maximum de ${ACCES_MAX} accès. Retirez-en un pour en choisir un autre.</p>
    </section>

    <section class="carte" style="margin-top:18px" aria-label="Révision du jour">
      <h2>Révision du jour</h2>
      <p class="petit" style="margin-top:8px">Aucune séance pour l'instant. Votre séance personnalisée sera proposée ici.</p>
      <div class="disponible">${pastilleEtape(4)}</div>
    </section>

    <section class="carte lavande" aria-label="Progression">
      <h2>Ma progression</h2>
      <p class="petit" style="margin-top:8px">Vos statistiques apparaîtront après vos premières séances.</p>
      <div class="disponible">${pastilleEtape(7)}</div>
    </section>

    <section class="carte" aria-label="Calendrier de révision">
      <h2>Calendrier de révision</h2>
      <p class="petit" style="margin-top:8px">Les jours réellement travaillés et votre série apparaîtront ici.</p>
      <div class="disponible">${pastilleEtape(6)}</div>
    </section>`;
}

function brancherAccueil() {
  const bouton = document.getElementById("modifier-phrase");
  const form = document.getElementById("form-phrase");
  const affichee = document.getElementById("phrase-affichee");
  bouton?.addEventListener("click", () => {
    form.hidden = !form.hidden;
    affichee.hidden = !form.hidden;
    bouton.textContent = form.hidden ? "Modifier ma phrase" : "Annuler";
    if (!form.hidden) document.getElementById("champ-phrase").focus();
  });
  form?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const texte = document.getElementById("champ-phrase").value.trim();
    stock.ecrire("seoline.phrase", texte);
    render();
  });

  const btnAcces = document.getElementById("modifier-acces");
  const panneau = document.getElementById("panneau-acces");
  btnAcces?.addEventListener("click", () => {
    accesOuvert = !accesOuvert;
    panneau.hidden = !accesOuvert;
  });
  panneau?.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-acces]");
    if (!b) return;
    let acces = stock.lire("seoline.acces", ACCES_PAR_DEFAUT);
    const id = b.dataset.acces;
    if (acces.includes(id)) {
      acces = acces.filter((x) => x !== id);
    } else if (acces.length < ACCES_MAX) {
      acces = [...acces, id];
    } else {
      document.getElementById("note-acces").hidden = false; // limite atteinte, signalée à l'écran
      return;
    }
    if (acces.length === 0) return;
    stock.ecrire("seoline.acces", acces);
    render();
  });
}

// ---------- Rubriques non encore actives ----------
function pageRubrique(r) {
  const description = {
    reviser: "Onze activités de révision, adaptées à vos résultats.",
    ecriture: "Une méthode en trois étapes pour mémoriser la forme des mots.",
    "mes-mots": "Votre dictionnaire personnel, organisé en cinq semaines et une catégorie Expressions K-drama.",
    professeur: "Un accompagnateur qui analyse vos erreurs et prépare vos séances.",
    progression: "Vos statistiques, votre temps réel de révision et votre historique.",
  }[r.id];
  const note = {
    "mes-mots": "Votre lexique officiel est déjà prêt : il sera chargé dans le dictionnaire à l'étape 2 puis rendu consultable à l'étape 3.",
  }[r.id] || "";
  return `
    ${enTete("Rubrique", r.nom, description)}
    <section class="carte">
      <h2>Pas encore disponible</h2>
      <p class="petit" style="margin-top:8px">Cette rubrique sera activée à l'étape ${r.etape}. Rien n'y est factice : aucun bouton n'y fait semblant.</p>
      ${note ? `<p class="petit" style="margin-top:10px">${echapper(note)}</p>` : ""}
      <div class="disponible">${pastilleEtape(r.etape)}</div>
    </section>`;
}

// ---------- Routage ----------
function rubriqueCourante() {
  const id = window.location.hash.replace("#", "") || "accueil";
  return RUBRIQUES.find((r) => r.id === id) || RUBRIQUES[0];
}

function render() {
  const r = rubriqueCourante();
  document.title = r.id === "accueil" ? "Séoline" : `${r.nom} · Séoline`;
  vue.innerHTML = r.id === "accueil" ? pageAccueil() : pageRubrique(r);
  if (r.id === "accueil") brancherAccueil();
  document.querySelectorAll(".tabbar a").forEach((a) => {
    if (a.dataset.tab === r.id) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  vue.scrollTop = 0;
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", render);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => { /* hors ligne non disponible : l'app reste utilisable */ });
  });
}

render();
