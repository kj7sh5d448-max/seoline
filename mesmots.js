// Mes mots : le lexique complet, classé par semaine et par Expressions K-drama.
import { GROUPES, listerMots, rechercherMots, trouverOriginel, suggererGroupe, ajouterMot, modifierMot, supprimerMot, normaliser } from "./lexique.js";
import { prononcer, voixCoreennes, choisirVoix, voixChoisieId } from "./audio.js";
import { enTete, echapper } from "./ui.js";

let recherche = "";
let filtre = "tous";
let edition = null;      // id du mot en cours de modification
let messageAudio = "";
let messageAjout = "";
let suggestion = "";     // groupe proposé pour un nouveau mot

const ORDRE = Object.keys(GROUPES);
const sousNom = (m) => m.romanisation ? `<span class="rom">${echapper(m.romanisation)}</span>` : "";

function carteMot(m, protege) {
  return `
    <li class="mot">
      <div class="mot-texte">
        <p class="mot-fr">${echapper(m.francais)}</p>
        <p class="mot-ko" lang="ko">${echapper(m.hangul)}</p>
        ${sousNom(m)}
      </div>
      <div class="mot-actions">
        <button class="bouton petit-bouton" data-audio="${echapper(m.hangul)}" aria-label="Écouter ${echapper(m.hangul)}">🔊</button>
        <button class="bouton petit-bouton" data-edit="${echapper(m.id)}">Modifier</button>
        ${protege ? "" : `<button class="bouton petit-bouton" data-suppr="${echapper(m.id)}">Supprimer</button>`}
      </div>
    </li>`;
}

function formulaireEditionHtml(m, protege, original) {
  const avertissement = protege
    ? `<p class="petit">Mot initial : le français et le hangul sont protégés. Pour les changer, cochez la confirmation. Référence d'origine : <strong>${echapper(original?.francais ?? "")}</strong> · <span lang="ko">${echapper(original?.hangul ?? "")}</span>.</p>
       <label class="confirme"><input type="checkbox" name="confirme"> Je confirme ces modifications</label>`
    : "";
  return `
    <li class="mot">
      <form class="formulaire" data-form="edition" data-id="${echapper(m.id)}">
        <label>Français<input class="champ" name="francais" value="${echapper(m.francais)}"></label>
        <label>Hangul<input class="champ" name="hangul" lang="ko" value="${echapper(m.hangul)}"></label>
        <label>Romanisation (à compléter vous-même)<input class="champ" name="romanisation" value="${echapper(m.romanisation ?? "")}"></label>
        ${avertissement}
        <div class="mot-actions">
          <button class="bouton" type="submit">Enregistrer</button>
          <button class="bouton" type="button" data-annuler="1">Annuler</button>
        </div>
      </form>
    </li>`;
}

function filtrerGroupe(mots) {
  if (filtre === "tous") return mots;
  return mots.filter((m) => m.groupe === filtre);
}

export async function afficher(vue) {
  const toutes = await listerMots();
  const liste = recherche.trim()
    ? (await rechercherMots(recherche)).filter((m) => filtre === "tous" || m.groupe === filtre)
    : filtrerGroupe(toutes);
  const parGroupe = new Map(ORDRE.map((g) => [g, []]));
  for (const m of liste) parGroupe.get(m.groupe)?.push(m);

  const originaux = new Map();
  for (const m of liste) if (m.protege) originaux.set(m.id, await trouverOriginel(m.id));

  const sections = ORDRE.filter((g) => parGroupe.get(g).length > 0).map((g) => {
    const mots = parGroupe.get(g);
    const items = mots.map((m) => {
      if (edition === m.id) return formulaireEditionHtml(m, !!m.protege, originaux.get(m.id));
      return carteMot(m, !!m.protege);
    }).join("");
    return `
      <section class="carte groupe-mots">
        <h2>${echapper(GROUPES[g].libelle)} <span class="petit">(${mots.length})</span></h2>
        ${mots.length ? `<ul class="liste-mots">${items}</ul>` : `<p class="petit">Aucun mot pour ce filtre.</p>`}
      </section>`;
  }).join("");

  const options = [`<option value="tous">Tous les groupes</option>`]
    .concat(ORDRE.map((g) => `<option value="${g}" ${filtre === g ? "selected" : ""}>${echapper(GROUPES[g].libelle)}</option>`))
    .join("");

  const voix = await voixCoreennes();
  const choisie = voixChoisieId(voix);
  const optionsVoix = voix.length
    ? voix.map((v) => `<option value="${echapper(v.voiceURI)}" ${v.voiceURI === choisie ? "selected" : ""}>${echapper(v.name)} (${echapper(v.lang)})</option>`).join("")
    : `<option>Aucune voix coréenne</option>`;

  vue.innerHTML = `
    ${enTete("Vocabulaire", "Mes mots 📚", `${toutes.length} mots et expressions. Les mots initiaux sont protégés ; vos ajouts sont modifiables.`)}
    <section class="carte">
      <label>Rechercher (français, hangul ou romanisation)
        <input class="champ" id="recherche" type="search" value="${echapper(recherche)}" placeholder="ex. merci, 감사, gamsa">
      </label>
      <label style="margin-top:10px">Filtrer par groupe
        <select class="champ" id="filtre">${options}</select>
      </label>
      <p class="petit" id="message-audio" role="status" style="margin-top:10px">${echapper(messageAudio)}</p>
    </section>
    <section class="carte">
      <label>Voix coréenne
        <select class="champ" id="voix">${optionsVoix}</select>
      </label>
      <p class="petit" style="margin-top:6px">${voix.length ? "Choisissez la voix ko-KR qui vous plaît (une voix féminine est proposée par défaut si elle est installée)." : "Aucune voix coréenne n'est installée sur cet iPhone. Réglages › Accessibilité › Contenu énoncé › Voix › Coréen."}</p>
    </section>
    ${sections || `<section class="carte"><p>Aucun mot ne correspond à la recherche.</p></section>`}
    <section class="carte">
      <h2>Ajouter un mot <span class="emoji" aria-hidden="true">✨</span></h2>
      <form class="formulaire" data-form="ajout">
        <label>Français<input class="champ" name="francais" required></label>
        <label>Hangul<input class="champ" name="hangul" lang="ko" required></label>
        <label>Romanisation (facultatif)<input class="champ" name="romanisation"></label>
        <label>Groupe proposé
          <select class="champ" name="groupe">${ORDRE.map((g) => `<option value="${g}" ${g === suggestion ? "selected" : ""}>${echapper(GROUPES[g].libelle)}</option>`).join("")}</select>
        </label>
        <p class="petit">Séoline propose un groupe, mais ne range jamais un mot toute seule : vous confirmez en appuyant sur « Ajouter ».</p>
        <button class="bouton" type="submit">Ajouter</button>
        <p class="petit" role="status">${echapper(messageAjout)}</p>
      </form>
    </section>`;

  vue.onclick = async (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.audio !== undefined) {
      const r = await prononcer(t.dataset.audio);
      messageAudio = r.ok ? "" : r.message;
      document.getElementById("message-audio").textContent = messageAudio;
    } else if (t.dataset.edit) {
      edition = t.dataset.edit; messageAudio = ""; await afficher(vue);
    } else if (t.dataset.annuler !== undefined) {
      edition = null; await afficher(vue);
    } else if (t.dataset.suppr) {
      const m = toutes.find((x) => x.id === t.dataset.suppr);
      if (m && confirm(`Supprimer définitivement « ${m.francais} » ?`)) {
        await supprimerMot(m.id, { confirme: true });
        messageAjout = "Mot supprimé.";
        await afficher(vue);
      }
    }
  };

  vue.oninput = async (e) => {
    if (e.target.id === "recherche") {
      recherche = e.target.value;
      const pos = e.target.selectionStart;
      await afficher(vue);
      const champ = document.getElementById("recherche");
      champ.focus(); champ.setSelectionRange(pos, pos);
    }
  };

  vue.onchange = async (e) => {
    if (e.target.id === "voix") { choisirVoix(e.target.value); messageAudio = "Voix enregistrée."; await afficher(vue); return; }
    if (e.target.id === "filtre") { filtre = e.target.value; await afficher(vue); }
    if (e.target.name === "francais" && e.target.form?.dataset.form === "ajout") {
      suggestion = await suggererGroupe(e.target.value);
      const choix = e.target.form.querySelector("select[name=groupe]");
      if (choix && suggestion) choix.value = suggestion;
    }
  };

  vue.onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const donnees = Object.fromEntries(new FormData(f));
    try {
      if (f.dataset.form === "ajout") {
        await ajouterMot({ francais: donnees.francais, hangul: donnees.hangul, romanisation: donnees.romanisation, groupe: donnees.groupe });
        messageAjout = "Mot ajouté. Vous pouvez le modifier à tout moment.";
        suggestion = "";
      } else if (f.dataset.form === "edition") {
        const id = f.dataset.id;
        const m = toutes.find((x) => x.id === id);
        const changements = { romanisation: donnees.romanisation };
        const touche = (donnees.francais !== m.francais) || (donnees.hangul !== m.hangul);
        if (touche) {
          changements.francais = donnees.francais;
          changements.hangul = donnees.hangul;
        }
        const confirme = !!f.querySelector("input[name=confirme]")?.checked;
        if (touche && m.protege && !confirme) {
          alert("Ce mot est initial. Cochez la confirmation pour modifier le français ou le hangul.");
          return;
        }
        await modifierMot(id, changements, { confirme: true });
        edition = null;
        messageAudio = "Modifications enregistrées.";
      }
      await afficher(vue);
    } catch (err) {
      alert(err.message);
    }
  };
}
