// Progression : totaux, temps réel, périodes, historiques et calendrier des jours travaillés.
import { statistiques, analyserMots, resumePeriode, detailJour, jourLocal, ACTIVITES } from "./suivi.js";
import { enTete, echapper, formaterDuree } from "./ui.js";

let decalageMois = 0;     // 0 = mois en cours
let jourChoisi = null;

const pourcent = (x) => (x === null || x === undefined ? "—" : `${Math.round(x * 100)} %`);
const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

function debutJour(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function carteStat(titre, valeur, detail = "") {
  return `<div class="stat"><p class="petit">${echapper(titre)}</p><p class="stat-valeur">${echapper(valeur)}</p>${detail ? `<p class="petit">${echapper(detail)}</p>` : ""}</div>`;
}

function calendrier(stats, mois) {
  const ref = new Date(new Date().getFullYear(), new Date().getMonth() + mois, 1);
  const annee = ref.getFullYear();
  const m = ref.getMonth();
  const premier = (new Date(annee, m, 1).getDay() + 6) % 7; // lundi = 0
  const nbJours = new Date(annee, m + 1, 0).getDate();
  const travailles = new Set(stats.joursTravailles);
  const aujourdhui = jourLocal(new Date());
  const cases = [];
  for (let k = 0; k < premier; k++) cases.push(`<span class="jour vide"></span>`);
  for (let j = 1; j <= nbJours; j++) {
    const cle = `${annee}-${String(m + 1).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
    const fait = travailles.has(cle);
    const classes = ["jour", fait ? "fait" : "", cle === aujourdhui ? "auj" : "", cle === jourChoisi ? "choisi" : ""].join(" ");
    cases.push(`<button class="${classes.trim()}" data-jour="${cle}" aria-label="${j} ${ref.toLocaleDateString("fr-FR", { month: "long" })}${fait ? ", jour travaillé" : ""}">${j}</button>`);
  }
  const titre = ref.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return `
    <div class="calendrier-entete">
      <button class="bouton petit-bouton" data-mois="-1" aria-label="Mois précédent">‹</button>
      <strong>${echapper(titre.charAt(0).toUpperCase() + titre.slice(1))}</strong>
      <button class="bouton petit-bouton" data-mois="1" aria-label="Mois suivant" ${mois >= 0 ? "disabled" : ""}>›</button>
    </div>
    <div class="grille-jours">${JOURS.map((j) => `<span class="entete-jour">${j}</span>`).join("")}${cases.join("")}</div>
    <p class="petit" style="margin-top:8px">Seuls les jours avec au moins une réponse enregistrée sont marqués 🩷.</p>`;
}

async function detailChoisi() {
  if (!jourChoisi) return "";
  const d = await detailJour(jourChoisi);
  const lignes = d.sessions.length
    ? d.sessions.map((s) => `<li>${echapper(ACTIVITES[s.activite] ?? s.activite)} · ${formaterDuree(s.duree_ms || 0)} · ${s.reponses} réponse(s)</li>`).join("")
    : "<li>Aucune séance ce jour.</li>";
  return `<section class="carte"><h2>Détail du ${echapper(jourChoisi)}</h2>
    <p class="petit">${d.reponses} réponse(s) enregistrée(s).</p>
    <ul class="liste-simple">${lignes}</ul></section>`;
}

export async function afficher(vue) {
  const stats = await statistiques();
  const analyses = await analyserMots();
  const maitrises = analyses.filter((a) => a.maitrise).length;
  const aRevoir = analyses.filter((a) => a.aRetravailler).length;
  const maintenant = Date.now();
  const debut = debutJour();
  const periodes = {
    "Aujourd'hui": resumePeriode(stats.resultats, stats.sessions, debut, debut + 86400000),
    "7 derniers jours": resumePeriode(stats.resultats, stats.sessions, debut - 6 * 86400000, debut + 86400000),
    "30 derniers jours": resumePeriode(stats.resultats, stats.sessions, debut - 29 * 86400000, debut + 86400000),
  };
  const lignePeriodes = Object.entries(periodes).map(([nom, p]) => `
    <tr><th scope="row">${echapper(nom)}</th><td>${p.reponses}</td><td>${pourcent(p.taux)}</td><td>${formaterDuree(p.duree)}</td></tr>`).join("");

  const sessions = stats.sessions.slice(0, 10).map((s) => `
    <li>${echapper(new Date(s.debut).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }))} · ${echapper(ACTIVITES[s.activite] ?? s.activite)} · ${formaterDuree(s.duree_ms || 0)} · ${s.reponses} réponse(s)</li>`).join("");
  const controles = stats.controles.slice(0, 10).map((c) => `
    <li>${echapper(new Date(c.date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }))} · note ${c.note} / ${c.sur}</li>`).join("");

  vue.innerHTML = `
    ${enTete("Suivi", "Progression 🌷", "Ce que vous avez réellement fait. Rien n'est estimé.")}
    <section class="carte">
      <div class="stats">
        ${carteStat("Mots au total", String(stats.totalMots))}
        ${carteStat("Mots maîtrisés", String(maitrises))}
        ${carteStat("Mots à revoir", String(aRevoir))}
        ${carteStat("Réussite aux contrôles", pourcent(stats.tauxControles), stats.controles.length ? `${stats.controles.length} contrôle(s)` : "Aucun contrôle")}
        ${carteStat("Temps réel", formaterDuree(stats.tempsTotal), "Pendant les activités uniquement")}
        ${carteStat("Jours travaillés", String(stats.joursTravailles.length), `Série en cours : ${stats.serie} jour(s)`)}
      </div>
    </section>
    <section class="carte">
      <h2>Progression par période</h2>
      <table class="tableau">
        <thead><tr><th></th><th>Réponses</th><th>Réussite</th><th>Temps</th></tr></thead>
        <tbody>${lignePeriodes}</tbody>
      </table>
    </section>
    <section class="carte">
      <h2>Calendrier</h2>
      ${calendrier(stats, decalageMois)}
      <div id="detail-jour">${await detailChoisi()}</div>
    </section>
    <section class="carte">
      <h2>Dernières séances</h2>
      <ul class="liste-simple">${sessions || "<li>Aucune séance enregistrée.</li>"}</ul>
    </section>
    <section class="carte">
      <h2>Derniers contrôles</h2>
      <ul class="liste-simple">${controles || "<li>Aucun contrôle pour l'instant.</li>"}</ul>
    </section>
    <p style="margin-top:14px"><a class="bouton" href="#sauvegarde">Sauvegarde et données 💾</a></p>`;

  vue.onclick = async (e) => {
    const mois = e.target.closest("button[data-mois]");
    if (mois) { decalageMois = Math.min(0, decalageMois + Number(mois.dataset.mois)); await afficher(vue); return; }
    const jour = e.target.closest("button[data-jour]");
    if (jour) { jourChoisi = jour.dataset.jour; await afficher(vue); }
  };
  vue.onsubmit = null;
  vue.oninput = null;
  vue.onchange = null;
  void maintenant;
}
