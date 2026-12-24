// Séoline : étape 1 (socle). Aucune donnée d'apprentissage n'est encore créée ni modifiée.
import { SALUTATIONS } from "./lexicon.js";
import { initialiserLexique, exporterDonnees, preparerFusion, appliquerFusion, verifierIntegrite, GROUPES } from "./lexique.js";
import { lire } from "./db.js";
import * as mesMots from "./mesmots.js";
import * as reviser from "./revision.js";
import * as ecriture from "./ecriture.js";
import * as professeur from "./professeur.js";
import * as progression from "./progression.js";

const RUBRIQUES = [
  { id: "accueil", nom: "Accueil", etape: null, icone: "🌸" },
  { id: "reviser", nom: "Réviser", etape: null, icone: "📖" },
  { id: "ecriture", nom: "Écriture", etape: null, icone: "📝" },
  { id: "mes-mots", nom: "Mes mots", etape: null, icone: "📚" },
  { id: "professeur", nom: "Professeur", etape: null, icone: "🎓" },
  { id: "progression", nom: "Progression", etape: null, icone: "🌷" },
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
      <p class="petit" style="margin-top:8px">Ouvrez Réviser pour une séance mélangée, préparée à partir de vos résultats.</p>
    </section>

    <section class="carte lavande" aria-label="Progression">
      <h2>Ma progression <span class="emoji" aria-hidden="true">🌷</span></h2>
      <p class="petit" style="margin-top:8px">Vos totaux, votre temps réel et votre historique sont dans Progression.</p>
    </section>

    <section class="carte" aria-label="Calendrier de révision">
      <h2>Calendrier de révision <span class="emoji" aria-hidden="true">🗓️</span></h2>
      <p class="petit" style="margin-top:8px">Seuls les jours avec au moins une réponse enregistrée sont marqués.</p>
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
    "mes-mots": "Votre lexique officiel est déjà prêt : il est enregistré sur cet appareil et sera consultable à l'étape 3.",
  }[r.id] || "";
  const lienSauvegarde = r.id === "progression"
    ? `<p style="margin-top:14px"><a class="bouton" href="#sauvegarde">Sauvegarde et données 💾</a></p>`
    : "";
  return `
    ${enTete("Rubrique", `${r.icone} ${echapper(r.nom)}`, description)}
    <section class="carte">
      <h2>Pas encore disponible <span class="emoji" aria-hidden="true">🌙</span></h2>
      <p class="petit" style="margin-top:8px">Cette rubrique sera activée à l'étape ${r.etape}. Rien n'y est factice : aucun bouton n'y fait semblant.</p>
      ${note ? `<p class="petit" style="margin-top:10px">${echapper(note)}</p>` : ""}
      <div class="disponible">${pastilleEtape(r.etape)}</div>
    </section>
    ${lienSauvegarde}`;
}

// ---------- Sauvegarde et données (accessible depuis Progression) ----------
const SAUVEGARDE = { id: "sauvegarde", nom: "Sauvegarde", etape: 2, icone: "💾" };
let rapportFusion = null;
let decisionsFusion = {};
let messageSauvegarde = "";
let erreurLexique = "";

function pageSauvegarde() {
  return `
    ${enTete("Données", `${SAUVEGARDE.icone} Sauvegarde`, "Vos données restent sur cet appareil. Exportez-les de temps en temps pour les garder en sécurité.")}
    <section class="carte lavande" aria-label="État du lexique">
      <h2>Mon lexique</h2>
      <p class="petit" id="etat-lexique" style="margin-top:8px" role="status">Vérification en cours…</p>
    </section>
    <section class="carte" aria-label="Exporter">
      <h2>Exporter mes données</h2>
      <p class="petit" style="margin-top:8px">Crée un fichier de sauvegarde à enregistrer dans Fichiers.</p>
      <button class="bouton" type="button" id="btn-exporter">Exporter ma sauvegarde</button>
    </section>
    <section class="carte" aria-label="Importer">
      <h2>Importer une sauvegarde</h2>
      <p class="petit" style="margin-top:8px">Choisissez un fichier de sauvegarde Séoline. Rien n'est supprimé : les nouveautés sont ajoutées, et les différences vous sont présentées avant toute modification.</p>
      <input type="file" id="fichier-import" accept=".json,application/json" class="champ">
      <div id="resultat-import"></div>
    </section>
    <p class="petit" id="message-sauvegarde" role="status" style="margin:6px 4px 0">${echapper(messageSauvegarde)}</p>`;
}

async function afficherEtatLexique() {
  const el = document.getElementById("etat-lexique");
  if (!el) return;
  if (erreurLexique) { el.textContent = erreurLexique; return; }
  try {
    const v = await verifierIntegrite();
    const seed = await lire("meta", "seed_charge");
    const date = seed ? new Date(seed.date).toLocaleDateString("fr-FR") : "—";
    const etat = v.problemes.length
      ? `Points à vérifier : ${v.problemes.join(" ; ")}`
      : "Intègre : les entrées initiales sont conformes à la version validée.";
    el.textContent = `${v.nombre} entrées enregistrées (${v.initiaux} initiales, chargées le ${date}). ${etat}`;
  } catch (e) {
    el.textContent = `Lexique indisponible : ${e.message}`;
  }
}

function brancherSauvegarde() {
  afficherEtatLexique();

  document.getElementById("btn-exporter")?.addEventListener("click", async () => {
    const msg = (t) => { messageSauvegarde = t; document.getElementById("message-sauvegarde").textContent = t; };
    try {
      const donnees = await exporterDonnees();
      const json = JSON.stringify(donnees, null, 2);
      const jour = new Date().toISOString().slice(0, 10);
      const fichier = new File([json], `seoline-sauvegarde-${jour}.json`, { type: "application/json" });
      if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
        try {
          await navigator.share({ files: [fichier], title: "Sauvegarde Séoline" });
          msg("Sauvegarde prête. Enregistrez-la dans Fichiers.");
        } catch (err) {
          if (err.name !== "AbortError") msg("Le partage n'a pas abouti. Réessayez.");
          else msg("Export annulé.");
        }
      } else {
        const url = URL.createObjectURL(fichier);
        const lien = document.createElement("a");
        lien.href = url;
        lien.download = fichier.name;
        lien.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        msg("Sauvegarde créée. Si rien ne s'est téléchargé, ouvrez l'application Fichiers et vérifiez l'emplacement de téléchargement.");
      }
    } catch (e) {
      msg(`Export impossible : ${e.message}`);
    }
  });

  document.getElementById("fichier-import")?.addEventListener("change", async (ev) => {
    const fichier = ev.target.files?.[0];
    if (!fichier) return;
    try {
      const objet = JSON.parse(await fichier.text());
      rapportFusion = await preparerFusion(objet);
      decisionsFusion = {};
      afficherRapportFusion();
    } catch (e) {
      rapportFusion = null;
      document.getElementById("resultat-import").innerHTML = `<p class="petit" style="margin-top:10px">${echapper(e.message)}</p>`;
    }
  });
}

function afficherRapportFusion() {
  const zone = document.getElementById("resultat-import");
  if (!zone || !rapportFusion) return;
  const r = rapportFusion;
  const conflits = r.conflits.map((c) => `
    <div class="conflit">
      <p class="petit"><strong class="coreen">${echapper(c.actuel.hangul)}</strong> · ${echapper(c.actuel.francais)} <span class="petit">(ici)</span></p>
      <p class="petit"><strong class="coreen">${echapper(c.importe.hangul)}</strong> · ${echapper(c.importe.francais)} <span class="petit">(fichier)</span></p>
      <div class="puces">
        <label class="puce"><input type="radio" name="c-${echapper(c.id)}" value="actuel" ${decisionsFusion[c.id] === "importe" ? "" : "checked"}> Garder le mien</label>
        <label class="puce"><input type="radio" name="c-${echapper(c.id)}" value="importe" ${decisionsFusion[c.id] === "importe" ? "checked" : ""}> Prendre le fichier</label>
      </div>
    </div>`).join("");
  zone.innerHTML = `
    <div class="bilan-import" style="margin-top:12px">
      <p class="petit"><strong>${r.ajouts.length}</strong> nouveau(x) mot(s) à ajouter · <strong>${r.identiques}</strong> identique(s) · <strong>${r.conflits.length}</strong> différence(s) · <strong>${r.absentsDuFichier}</strong> mot(s) absent(s) du fichier, conservé(s) sur cet appareil.</p>
      ${conflits}
      <button class="bouton" type="button" id="btn-appliquer">Appliquer la fusion</button>
    </div>`;
  zone.querySelectorAll('input[type="radio"]').forEach((input) => {
    input.addEventListener("change", () => {
      const id = input.name.replace(/^c-/, "");
      decisionsFusion[id] = input.value === "importe" ? "importe" : "actuel";
    });
  });
  document.getElementById("btn-appliquer")?.addEventListener("click", async () => {
    const msg = document.getElementById("message-sauvegarde");
    try {
      const bilan = await appliquerFusion(rapportFusion, decisionsFusion);
      rapportFusion = null;
      zone.innerHTML = "";
      msg.textContent = `Fusion appliquée : ${bilan.ajoutes} ajouté(s), ${bilan.remplaces} remplacé(s), ${bilan.gardes} conservé(s). Aucune donnée n'a été supprimée.`;
      afficherEtatLexique();
    } catch (e) {
      msg.textContent = `Fusion non appliquée : ${e.message}`;
    }
  });
}

// ---------- Routage ----------
function rubriqueCourante() {
  const id = window.location.hash.replace("#", "") || "accueil";
  if (id === SAUVEGARDE.id) return SAUVEGARDE;
  return RUBRIQUES.find((r) => r.id === id) || RUBRIQUES[0];
}

// Les rubriques attendent la fin du chargement du lexique : pas de liste vide au premier lancement.
let lexiqueCharge = Promise.resolve();

const PAGES = {
  "mes-mots": mesMots,
  reviser,
  ecriture,
  professeur,
  progression,
};

async function render() {
  const r = rubriqueCourante();
  // Quitter Réviser ou Écriture arrête la séance en cours ; les réponses déjà données restent enregistrées.
  if (r.id !== "reviser") reviser.arreter();
  if (r.id !== "ecriture") ecriture.arreter();
  document.title = r.id === "accueil" ? "Séoline" : `${r.nom} · Séoline`;
  if (r.id !== "accueil") { editionAcces = false; messageAcces = ""; }
  vue.onclick = null; vue.onsubmit = null; vue.oninput = null; vue.onchange = null;
  if (r.id === "accueil") {
    vue.innerHTML = pageAccueil();
    brancherAccueil();
  } else if (r.id === SAUVEGARDE.id) {
    vue.innerHTML = pageSauvegarde();
    brancherSauvegarde();
  } else if (PAGES[r.id]) {
    try {
      await lexiqueCharge;
      await PAGES[r.id].afficher(vue);
    } catch (e) {
      vue.innerHTML = `<section class="carte"><h2>Cette rubrique n'a pas pu s'ouvrir</h2><p class="petit">${echapper(e.message)}</p><p class="petit">Vos données restent intactes. Essayez de revenir à l'accueil.</p></section>`;
    }
  } else {
    vue.innerHTML = pageRubrique(r);
  }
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

// Chargement unique du lexique au premier lancement. Sans effet si déjà chargé.
lexiqueCharge = initialiserLexique()
  .then(() => { erreurLexique = ""; if (rubriqueCourante().id === SAUVEGARDE.id) afficherEtatLexique(); })
  .catch((e) => { erreurLexique = `Lexique non chargé : ${e.message}`; if (rubriqueCourante().id === SAUVEGARDE.id) afficherEtatLexique(); });

render();
