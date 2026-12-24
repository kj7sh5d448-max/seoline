// Séoline : étape 1 (socle). Aucune donnée d'apprentissage n'est encore créée ni modifiée.
import { SALUTATIONS } from "./lexicon.js";

const RUBRIQUES = [
  { id: "accueil", nom: "Accueil", etape: null, icone: "🌸" },
  { id: "reviser", nom: "Réviser", etape: 4, icone: "📖" },
  { id: "ecriture", nom: "Écriture", etape: 5, icone: "📝" },
  { id: "mes-mots", nom: "Mes mots", etape: 3, icone: "📚" },
  { id: "professeur", nom: "Professeur", etape: 7, icone: "🎓" },
  { id: "progression", nom: "Progression", etape: 7, icone: "🌷" },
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
let editionAcces = false;   // mode « Personnaliser » des accès rapides
let messageAcces = "";      // message affiché sous les accès rapides

// « 안녕 » : tiré du lexique (entrée « Salut »), jamais écrit à la main.
const SALUT_LEXIQUE = (SALUTATIONS.find((s) => s.francais === "Salut") || SALUTATIONS[0]).hangul;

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
      <h1>${titre} <span class="coeur emoji" aria-hidden="true">🩷</span></h1>
      ${texte ? `<p>${echapper(texte)}</p>` : ""}
    </header>`;
}

function pastilleEtape(n) {
  return n ? `<span class="pastille">Disponible à l'étape ${n}</span>` : "";
}

function accesChoisis() {
  const ids = stock.lire("seoline.acces", ACCES_PAR_DEFAUT)
    .filter((id, i, liste) => liste.indexOf(id) === i)
    .filter((id) => RUBRIQUES.some((r) => r.id === id && r.id !== "accueil"))
    .slice(0, ACCES_MAX);
  return ids.length ? ids : ACCES_PAR_DEFAUT;
}

// ---------- Accueil ----------
function pageAccueil() {
  const sal = salutationDuJour();
  const phrase = stock.lire("seoline.phrase", "");
  const acces = accesChoisis();
  const rubriquesAcces = RUBRIQUES.filter((r) => r.id !== "accueil");

  // Une seule grille : soit les accès, soit le choix en mode « Personnaliser ».
  const grille = editionAcces
    ? rubriquesAcces.map((r) => {
        const actif = acces.includes(r.id);
        return `<button class="acces-tuile" type="button" data-acces="${r.id}" aria-pressed="${actif}">
                  <span class="emoji" aria-hidden="true">${r.icone}</span>
                  <strong>${echapper(r.nom)}</strong>
                  <span>${actif ? "choisi" : "touchez pour choisir"}</span>
                </button>`;
      }).join("")
    : acces.map((id) => {
        const r = RUBRIQUES.find((x) => x.id === id);
        return `<a class="acces-tuile" href="#${r.id}">
                  <span class="emoji" aria-hidden="true">${r.icone}</span>
                  <strong>${echapper(r.nom)}</strong>
                  <span>${r.etape ? `étape ${r.etape}` : "ouvrir"}</span>
                </a>`;
      }).join("");

  return `
    <section class="accueil-bienvenue" aria-label="Bienvenue">
      <p class="accueil-date">${echapper(dateFrancaise())}</p>
      <h1 class="accueil-titre">${echapper(SALUT_LEXIQUE)} Séoline <span class="emoji" aria-hidden="true">🎀💗</span></h1>
      <p class="accueil-invitation">Prête à apprendre un peu de coréen aujourd'hui ? <span class="emoji" aria-hidden="true">🌸</span></p>
    </section>

    <section class="carte salutation lavande" aria-label="Salutation du jour">
      <p class="eyebrow">Salutation du jour <span class="emoji" aria-hidden="true">🇰🇷</span></p>
      <p class="hangul coreen">${echapper(sal.hangul)}</p>
      <p class="traduction">${echapper(sal.francais)}</p>
    </section>

    <section class="carte rose" aria-label="Phrase personnalisée">
      <p class="eyebrow">Ma phrase <span class="emoji" aria-hidden="true">💌</span></p>
      <p id="phrase-affichee" class="phrase ${phrase ? "" : "vide"}">${phrase ? echapper(phrase) : "Écrivez ici une phrase qui vous accompagne."}</p>
      <form id="form-phrase" hidden>
        <textarea id="champ-phrase" class="champ" rows="2" maxlength="140" aria-label="Votre phrase">${echapper(phrase)}</textarea>
        <button class="bouton" type="submit">Enregistrer</button>
      </form>
      <button class="lien-discret" type="button" id="modifier-phrase">Modifier ma phrase</button>
    </section>

    <section class="acces-bloc" aria-label="Accès rapides">
      <div class="acces-entete">
        <p class="eyebrow">Accès rapides <span class="emoji" aria-hidden="true">✨</span></p>
        <button class="lien-discret" type="button" id="modifier-acces">${editionAcces ? "Terminer" : "Personnaliser"}</button>
      </div>
      <div class="acces" role="group" aria-label="Accès rapides">${grille}</div>
      ${editionAcces ? `<p class="petit acces-note">Touchez jusqu'à ${ACCES_MAX} rubriques.${messageAcces ? ` <strong>${echapper(messageAcces)}</strong>` : ""}</p>` : ""}
    </section>

    <section class="carte aperçu" aria-label="Révision du jour">
      <h2>Révision du jour <span class="emoji" aria-hidden="true">📖</span></h2>
      <p class="petit" style="margin-top:8px">Aucune séance pour l'instant. Votre séance personnalisée sera proposée ici.</p>
      <div class="disponible">${pastilleEtape(4)}</div>
    </section>

    <section class="carte lavande" aria-label="Progression">
      <h2>Ma progression <span class="emoji" aria-hidden="true">🌷</span></h2>
      <p class="petit" style="margin-top:8px">Vos statistiques apparaîtront après vos premières séances.</p>
      <div class="disponible">${pastilleEtape(7)}</div>
    </section>

    <section class="carte" aria-label="Calendrier de révision">
      <h2>Calendrier de révision <span class="emoji" aria-hidden="true">🗓️</span></h2>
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

  document.getElementById("modifier-acces")?.addEventListener("click", () => {
    editionAcces = !editionAcces;
    messageAcces = "";
    render();
  });

  document.querySelectorAll(".acces [data-acces]").forEach((b) => {
    b.addEventListener("click", () => {
      let acces = accesChoisis();
      const id = b.dataset.acces;
      if (acces.includes(id)) {
        if (acces.length === 1) { messageAcces = "Gardez au moins un accès."; render(); return; }
        acces = acces.filter((x) => x !== id);
      } else if (acces.length < ACCES_MAX) {
        acces = [...acces, id];
      } else {
        messageAcces = `Maximum ${ACCES_MAX} accès. Retirez-en un pour en choisir un autre.`;
        render();
        return;
      }
      messageAcces = "";
      stock.ecrire("seoline.acces", acces);
      render();
    });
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
    ${enTete("Rubrique", `${r.icone} ${echapper(r.nom)}`, description)}
    <section class="carte">
      <h2>Pas encore disponible <span class="emoji" aria-hidden="true">🌙</span></h2>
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
  if (r.id !== "accueil") { editionAcces = false; messageAcces = ""; }
  vue.innerHTML = r.id === "accueil" ? pageAccueil() : pageRubrique(r);
  if (r.id === "accueil") brancherAccueil();
  document.querySelectorAll(".tabbar a").forEach((a) => {
    const icone = a.querySelector(".ico");
    if (a.dataset.tab === r.id) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
    if (icone) icone.textContent = RUBRIQUES.find((x) => x.id === a.dataset.tab)?.icone || "";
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
