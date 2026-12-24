// Professeur : lit les réponses réelles et les contrôles, puis propose la suite.
// Il n'invente aucun résultat et n'annonce aucun niveau sans données suffisantes.
import { bilanProfesseur, analyserMots, nomActivite } from "./suivi.js";
import * as conversation from "./conversation.js";
import { NOTIONS, ORDRE_NOTIONS } from "./grammaire.js";
import { enTete, echapper } from "./ui.js";
import { preparerSeance } from "./revision.js";

const pourcent = (x) => (x === null || x === undefined ? "—" : `${Math.round(x * 100)} %`);

function lignesMots(liste) {
  if (!liste.length) return `<p class="petit">Rien à signaler pour l'instant.</p>`;
  return `<ul class="liste-mots">${liste.map((a) => `
    <li class="mot"><div class="mot-texte">
      <p class="mot-fr">${echapper(a.mot.francais)}</p>
      <p class="mot-ko" lang="ko">${echapper(a.mot.hangul)}</p>
      <p class="petit">${a.erreurs} erreur(s) sur ${a.tentatives} réponse(s)</p>
    </div></li>`).join("")}</ul>`;
}

function lignesActivites(liste) {
  if (!liste.length) return `<p class="petit">Pas encore assez de réponses par activité (au moins 5).</p>`;
  return `<ul class="liste-simple">${liste.map((x) => `<li>${echapper(x.nom)} : ${pourcent(x.taux)} de réussite (${x.n} réponses)</li>`).join("")}</ul>`;
}

const LIBELLE_STATUT = { "à venir": "à venir", "en cours": "en cours", "maîtrisée": "maîtrisée ✓", "à retravailler": "à retravailler" };

export async function afficher(vue) {
  if (conversation.estActive()) {
    await conversation.reprendre();
    return conversation.afficherConversation(vue);
  }
  const b = await bilanProfesseur();
  const etat = await conversation.etatNotions();
  const analyses = await analyserMots();
  const aTravailler = analyses.filter((a) => a.aRetravailler).length;

  let message;
  if (!b.total) {
    message = "Je n'ai encore aucune réponse. Commencez une révision : je pourrai ensuite analyser vos réussites et vos difficultés.";
  } else if (!b.suffisant) {
    message = `J'ai ${b.total} réponse(s) pour l'instant. Il m'en faut au moins 20 pour tirer des conclusions fiables.`;
  } else {
    message = "Voici ce que disent vos réponses. Ce sont des tendances, pas un niveau officiel.";
  }

  let tendance = "";
  if (b.semaine.n && b.semainePrecedente.n) {
    const diff = b.semaine.taux - b.semainePrecedente.taux;
    tendance = diff > 0.02 ? "Votre réussite progresse par rapport à la semaine précédente."
      : diff < -0.02 ? "Votre réussite baisse un peu par rapport à la semaine précédente : revoyez les mots en difficulté."
      : "Votre réussite est stable par rapport à la semaine précédente.";
  } else if (b.semaine.n) {
    tendance = "Pas encore de semaine précédente à comparer.";
  }

  vue.innerHTML = `
    ${enTete("Accompagnement", "Professeur 🎓", "Un accompagnateur qui lit vos réponses et propose la suite. Il reste honnête : pas de faux résultats.")}
    <section class="carte">
      <h2>Ce que je vois</h2>
      <p>${echapper(message)}</p>
      ${tendance ? `<p class="petit" style="margin-top:8px">${echapper(tendance)}</p>` : ""}
      <p class="petit" style="margin-top:10px">Réponses analysées : ${b.total} · mots maîtrisés : ${b.maitrises} · mots à retravailler : ${aTravailler}</p>
    </section>
    <section class="carte">
      <h2>Points forts</h2>
      ${lignesActivites(b.forces)}
    </section>
    <section class="carte">
      <h2>Difficultés</h2>
      ${lignesActivites(b.difficultes)}
    </section>
    <section class="carte">
      <h2>Mots souvent oubliés</h2>
      ${lignesMots(b.oublies)}
    </section>
    <section class="carte">
      <h2>Conversation avec mon Professeur 💬</h2>
      <p class="petit">Un professeur guidé par règles, <strong>pas une intelligence artificielle</strong>. Il construit ses exercices à partir de Mes mots et enseigne les notions une à une : il ne comprend pas des phrases libres.</p>
      <div class="mot-actions" style="margin-top:12px"><button class="bouton" data-conv="1">Ouvrir la conversation</button></div>
    </section>
    <section class="carte">
      <h2>Notions de grammaire</h2>
      <p class="petit">Les particules et terminaisons sont suivies à part : elles ne sont pas des mots de votre lexique.</p>
      <ul class="liste-simple">${ORDRE_NOTIONS.map((id) => `<li>${echapper(NOTIONS.find((n) => n.id === id).nom)} : <strong>${LIBELLE_STATUT[etat[id].statut]}</strong> <span class="petit">(${etat[id].bonnes} bonne(s) sur ${etat[id].tentatives})</span></li>`).join("")}</ul>
    </section>
    <section class="carte">
      <h2>Séance conseillée</h2>
      <p class="petit">Je prépare une séance qui mêle vos mots faciles et vos mots difficiles.</p>
      <div class="mot-actions" style="margin-top:12px">
        <button class="bouton" data-seance="revision-jour">Préparer la séance du jour</button>
        <button class="bouton" data-seance="retravailler">Revoir mes mots en difficulté</button>
      </div>
    </section>`;

  vue.onclick = async (e) => {
    if (e.target.closest("button[data-conv]")) {
      await conversation.commencer();
      return afficher(vue);
    }
    const t = e.target.closest("button[data-seance]");
    if (!t) return;
    preparerSeance(t.dataset.seance);
    window.location.hash = "reviser";
  };
  vue.onsubmit = null;
  vue.oninput = null;
  vue.onchange = null;
}
