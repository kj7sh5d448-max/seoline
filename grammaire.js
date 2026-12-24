// Grammaire du Professeur : notions enseignées une à une, exercices construits à partir du lexique réel.
// Ce n'est pas une intelligence artificielle : ce sont des règles, des modèles et des corrections écrites à l'avance.
// Le lexique est lu à chaque exercice ; une correction faite dans Mes mots est donc prise en compte aussitôt.

// Particules et terminaisons : elles se collent au mot précédent. Les autres éléments sont séparés par un espace.
const COLLE = new Set(["은", "는", "이", "가", "을", "를", "에", "에서", "도", "와", "과", "이에요", "예요"]);

// Verbes du lexique, avec leurs formes de base. Une forme n'est utilisée que si le verbe figure dans Mes mots.
// Les verbes irréguliers (ex. 걷다, 깨다) ne sont pas inclus tant que leurs formes ne sont pas vérifiées.
export const VERBES = {
  "먹다": { present: "먹어요", passe: "먹었어요" },
  "가다": { present: "가요", passe: "갔어요" },
  "자다": { present: "자요", passe: "잤어요" },
  "씻다": { present: "씻어요", passe: "씻었어요" },
  "쉬다": { present: "쉬어요", passe: "쉬었어요" },
  "일어나다": { present: "일어나요", passe: "일어났어요" },
  "마시다": { present: "마셔요", passe: "마셨어요" },
  "좋아하다": { present: "좋아해요", passe: "좋아했어요" },
};

// Mots proposés à l'ajout quand un exercice en a besoin. Jamais ajoutés sans confirmation.
// « formes » : radicaux reconnus dans une saisie conjuguée (ex. 좋아해요 → 좋아하다).
export const PROPOSITIONS = [
  { hangul: "좋아하다", francais: "Aimer", groupe: "semaine-4", formes: ["좋아"] },
  { hangul: "마시다", francais: "Boire", groupe: "semaine-4", formes: ["마시", "마셔", "마셨"] },
];

// Les notions, dans l'ordre pédagogique.
export const NOTIONS = [
  {
    id: "copule", nom: "이에요 / 예요 : dire ce que c'est",
    utilite: "Pour dire ce que quelqu'un est ou ce qu'est une chose : « je suis étudiant », « c'est du café ».",
    mode: "On place 이에요 après un nom qui se termine par une consonne, et 예요 après un nom qui se termine par une voyelle.",
    exemple: "학생이에요 (je suis étudiant) · 커피예요 (c'est du café)",
    question: { texte: "Après 커피 (qui finit par une voyelle), quelle forme choisit-on ?", options: ["이에요", "예요", "이"], reponse: "예요" },
  },
  {
    id: "sujet-existence", nom: "이 / 가 avec 있어요 / 없어요",
    utilite: "Pour dire qu'il y a quelque chose, ou qu'il n'y a pas quelque chose.",
    mode: "Le sujet prend 이 après une consonne et 가 après une voyelle. 있어요 = il y a, 없어요 = il n'y a pas.",
    exemple: "커피가 있어요 (il y a du café) · 커피가 없어요 (il n'y a pas de café)",
    question: { texte: "Pour dire « il y a un livre » : 책 + quelle particule ? (책 finit par une consonne)", options: ["이", "가", "은"], reponse: "이" },
  },
  {
    id: "objet", nom: "을 / 를 : le complément d'objet",
    utilite: "Pour indiquer ce que l'on fait subir à quelque chose : « je mange du riz ».",
    mode: "On ajoute 을 après une consonne et 를 après une voyelle, juste après le nom.",
    exemple: "밥을 먹어요 (je mange du riz) · 커피를 마셔요 (je bois du café)",
    question: { texte: "« Je mange du pain » : 빵 + quelle particule ? (빵 finit par une consonne)", options: ["를", "을", "가"], reponse: "을" },
  },
  {
    id: "lieu-aller", nom: "에 avec 가요 : aller quelque part",
    utilite: "Pour dire où l'on va.",
    mode: "Le lieu de destination prend 에, placé avant le verbe 가요 (je vais).",
    exemple: "카페에 가요 (je vais au café)",
    question: { texte: "Pour dire « je vais à l'école », quelle particule après 학교 ?", options: ["에", "에서", "를"], reponse: "에" },
  },
  {
    id: "lieu-action", nom: "에서 : l'endroit où l'on fait une action",
    utilite: "Pour dire où se passe l'action : « je mange dans un café ».",
    mode: "Avec une action, le lieu prend 에서 (et non 에, qui sert à la destination).",
    exemple: "카페에서 빵을 먹어요 (je mange du pain au café)",
    question: { texte: "« Manger au café » : 카페 + quelle particule ?", options: ["에", "에서", "을"], reponse: "에서" },
  },
  {
    id: "theme", nom: "은 / 는 : le thème de la phrase",
    utilite: "Pour indiquer dont on parle : « moi, je suis étudiant ».",
    mode: "On ajoute 는 après une voyelle et 은 après une consonne. 저 (je) finit par une voyelle : 저는.",
    exemple: "저는 학생이에요 (moi, je suis étudiant)",
    question: { texte: "« Moi, je… » : 저 + quelle particule de thème ?", options: ["은", "는", "을"], reponse: "는" },
  },
  {
    id: "aussi", nom: "도 : aussi",
    utilite: "Pour dire « moi aussi » ou « aussi ».",
    mode: "도 ne change jamais de forme : on le place juste après le mot concerné.",
    exemple: "저도 가요 (moi aussi, je vais)",
    question: { texte: "Pour dire « moi aussi », quelle particule ?", options: ["도", "는", "와"], reponse: "도" },
  },
  {
    id: "et-avec", nom: "와 / 과 : relier deux noms",
    utilite: "Pour dire « X et Y ».",
    mode: "와 après une voyelle, 과 après une consonne, placé entre les deux noms.",
    exemple: "커피와 빵이 있어요 (il y a du café et du pain)",
    question: { texte: "« Café et pain » : 커피 + quelle particule ? (커피 finit par une voyelle)", options: ["과", "와", "을"], reponse: "와" },
  },
  {
    id: "passe", nom: "었 / 았 : le passé poli",
    utilite: "Pour raconter ce qui s'est passé.",
    mode: "Avec un verbe dont la voyelle finale est ㅏ ou ㅗ, on prend 았어요 ; sinon 었어요.",
    exemple: "어제 카페에 갔어요 (hier, je suis allé au café)",
    question: { texte: "Passé poli de 먹다 (manger) :", options: ["먹었어요", "먹어요", "먹았어요"], reponse: "먹었어요" },
  },
  {
    id: "commande", nom: "주세요 : demander poliment",
    utilite: "Pour demander quelque chose dans un café ou un restaurant.",
    mode: "On place le nom, puis 주세요 (donnez-moi, s'il vous plaît).",
    exemple: "커피 주세요 (un café, s'il vous plaît)",
    question: { texte: "Pour commander un café poliment, quelle expression ?", options: ["커피 주세요", "커피를 먹어요", "커피가 없어요"], reponse: "커피 주세요" },
  },
];

export const ORDRE_NOTIONS = NOTIONS.map((n) => n.id);

export function notion(id) { return NOTIONS.find((n) => n.id === id); }

// Hangul : la dernière syllabe détermine la forme de la particule.
function finale(mot) {
  const ch = [...mot].filter((c) => /[\uac00-\ud7a3]/.test(c)).at(-1);
  if (!ch) return false;
  return (ch.codePointAt(0) - 0xac00) % 28 !== 0;
}

export const particule = {
  sujet: (m) => (finale(m) ? "이" : "가"),
  objet: (m) => (finale(m) ? "을" : "를"),
  theme: (m) => (finale(m) ? "은" : "는"),
  avec: (m) => (finale(m) ? "과" : "와"),
  copule: (m) => (finale(m) ? "이에요" : "예요"),
};

// Joint les éléments : les particules se collent au mot précédent.
export function assemblerPhrase(tokens) {
  let out = "";
  for (const t of tokens) {
    if (COLLE.has(t)) out += t;
    else out += (out ? " " : "") + t;
  }
  return out;
}

const alea = (liste) => liste[Math.floor(Math.random() * liste.length)];
const melange = (liste) => [...liste].sort(() => Math.random() - 0.5);

// Listes de mots par rôle. Seuls les mots présents dans le lexique sont utilisés.
const ROLES = {
  profession: ["학생", "의사", "가수", "간호사", "회사원", "경찰", "군인", "교수"],
  objet: ["책상", "책", "의자", "시계", "가방", "창문", "문", "펜"],
  aliment: ["커피", "빵", "밥", "물", "우유", "사과", "음식"],
  lieu: ["카페", "집", "학교", "거리"],
  lieuAction: ["카페", "집", "학교"],
};

function trouve(lex, hangul) {
  return lex.find((m) => m.hangul === hangul) || null;
}

function disponibles(lex, liste) {
  return liste.map((h) => trouve(lex, h)).filter(Boolean);
}

function verbeDisponible(lex, forme) {
  // forme : "present" ou "passe". Renvoie { base, forme } si le verbe est dans le lexique.
  return Object.keys(VERBES).filter((v) => trouve(lex, v)).map((v) => ({ base: v, forme: VERBES[v][forme] }));
}

// Construit un exercice pour une notion. Renvoie null si le lexique ne permet pas de le construire.
// Résultat : { notion, consigne, cible (tokens), phrase, pool, mots (ids), explication }
export function construireExercice(id, lex) {
  const n = notion(id);
  if (!n) return null;
  const rep = (tokens, mots, consigne, distracteurs = []) => ({
    notion: id,
    consigne,
    cible: tokens,
    phrase: assemblerPhrase(tokens),
    pool: melange([...tokens, ...distracteurs]),
    mots,
    explication: n.mode,
  });

  switch (id) {
    case "copule": {
      const m = alea(disponibles(lex, ROLES.profession));
      if (!m) return null;
      const f = particule.copule(m.hangul);
      const autre = f === "이에요" ? "예요" : "이에요";
      return rep([m.hangul, f], [m.id], "Dites ce que c'est : nom + la bonne forme.", [autre]);
    }
    case "sujet-existence": {
      const m = alea(disponibles(lex, ROLES.objet.concat(ROLES.aliment)));
      if (!m) return null;
      const verbe = alea(["있어요", "없어요"]);
      const f = particule.sujet(m.hangul);
      const autre = f === "이" ? "가" : "이";
      return rep([m.hangul, f, verbe], [m.id], `Dites qu'il y a (ou n'y a pas) : « ${verbe === "있어요" ? "il y a" : "il n'y a pas"} ».`, [autre]);
    }
    case "objet": {
      // Un verbe ne va qu'avec les aliments qui lui conviennent : on mange du pain, on boit du café.
      const paires = [
        { verbe: "먹다", aliments: ["빵", "밥", "사과", "음식"] },
        { verbe: "마시다", aliments: ["커피", "물", "우유"] },
        { verbe: "좋아하다", aliments: ["커피", "빵", "사과", "음식", "우유"] },
      ].filter((p) => trouve(lex, p.verbe));
      const p = alea(paires);
      if (!p) return null;
      const m = alea(disponibles(lex, p.aliments));
      if (!m) return null;
      const f = particule.objet(m.hangul);
      const autre = f === "을" ? "를" : "을";
      const verbe = trouve(lex, p.verbe);
      return rep([m.hangul, f, VERBES[p.verbe].present], [m.id, verbe.id], "Construisez : complément + verbe.", [autre]);
    }
    case "lieu-aller": {
      const m = alea(disponibles(lex, ROLES.lieu));
      const aller = trouve(lex, "가다");
      if (!m || !aller) return null;
      return rep([m.hangul, "에", VERBES["가다"].present], [m.id, aller.id], "Dites où vous allez.", ["에서"]);
    }
    case "lieu-action": {
      const lieu = alea(disponibles(lex, ROLES.lieuAction));
      const obj = alea(disponibles(lex, ["빵", "밥"]));
      const manger = trouve(lex, "먹다");
      if (!lieu || !obj || !manger) return null;
      const f = particule.objet(obj.hangul);
      return rep([lieu.hangul, "에서", obj.hangul, f, VERBES["먹다"].present], [lieu.id, obj.id, manger.id], "Dites ce que vous mangez, et où.", ["에"]);
    }
    case "theme": {
      const m = alea(disponibles(lex, ROLES.profession));
      if (!m) return null;
      return rep(["저", "는", m.hangul, particule.copule(m.hangul)], [m.id], "Parlez de vous : « moi, je suis… ».", ["은"]);
    }
    case "aussi": {
      const aller = trouve(lex, "가다");
      if (!aller) return null;
      return rep(["저", "도", VERBES["가다"].present], [aller.id], "Dites « moi aussi, je vais ».", ["는"]);
    }
    case "et-avec": {
      const [a, b] = melange(disponibles(lex, ROLES.aliment)).slice(0, 2);
      if (!a || !b) return null;
      const f = particule.avec(a.hangul);
      const fb = particule.sujet(b.hangul);
      return rep([a.hangul, f, b.hangul, fb, "있어요"], [a.id, b.id], "Dites : il y a X et Y.", [f === "와" ? "과" : "와", fb === "이" ? "가" : "이"]);
    }
    case "passe": {
      // Aller se dit avec 에 (destination) ; manger se dit avec 에서 (lieu de l'action).
      const temps = trouve(lex, "어제");
      const v = alea(verbeDisponible(lex, "passe").filter((x) => x.base === "가다" || x.base === "먹다"));
      if (!temps || !v) return null;
      const estAller = v.base === "가다";
      const lieu = alea(disponibles(lex, estAller ? ROLES.lieu : ROLES.lieuAction));
      if (!lieu) return null;
      const id = trouve(lex, v.base).id;
      return rep(["어제", lieu.hangul, estAller ? "에" : "에서", v.forme], [temps.id, lieu.id, id], "Racontez ce que vous avez fait hier.", [estAller ? "에서" : "에"]);
    }
    case "commande": {
      const m = alea(disponibles(lex, ROLES.aliment));
      if (!m) return null;
      return rep([m.hangul, "주세요"], [m.id], "Demandez poliment.", []);
    }
    default:
      return null;
  }
}

// Compare la suite choisie à la suite attendue. Renvoie une catégorie et un message en français.
export function evaluerChoix(exo, choisis) {
  const attendu = exo.cible;
  if (choisis.length === attendu.length && choisis.every((t, i) => t === attendu[i])) {
    return { categorie: "juste", message: "Correct : la phrase est juste." };
  }
  const memeMots = [...choisis].sort().join("|") === [...attendu].sort().join("|");
  if (memeMots) {
    return { categorie: "ordre", message: "Les bons éléments sont là, mais l'ordre n'est pas le bon. Compréhensible, mais pas naturel en coréen." };
  }
  const memeLongueur = choisis.length === attendu.length;
  const particuleFausse = memeLongueur && choisis.some((t, i) => t !== attendu[i] && COLLE.has(t) && COLLE.has(attendu[i]));
  if (particuleFausse) {
    const i = choisis.findIndex((t, k) => t !== attendu[k]);
    return { categorie: "grammaire", message: `Grammaire : « ${choisis[i]} » n'est pas la bonne forme ici. Regardez la dernière syllabe du mot qui précède.` };
  }
  if (choisis.length < attendu.length) {
    return { categorie: "incomplet", message: "Il manque un élément pour que la phrase soit complète." };
  }
  return { categorie: "autre", message: "Il y a un élément en trop, ou un élément qui ne convient pas à cette phrase." };
}

// Saisie tapée : on compare sans espaces. Les syllabes inconnues signalent un mot non appris.
export function evaluerSaisie(exo, texte, syllabesConnues) {
  const norm = (s) => String(s).replace(/\s+/g, "").replace(/[.!?。]/g, "");
  if (norm(texte) === norm(exo.phrase)) return { categorie: "juste", message: "Correct : la phrase est juste." };
  const inconnues = [...norm(texte)].filter((c) => /[\uac00-\ud7a3]/.test(c) && !syllabesConnues.has(c));
  if (inconnues.length) {
    return { categorie: "vocabulaire", message: "Cette forme contient des syllabes que vous n'avez pas encore apprises. Vous pouvez la proposer à l'ajout, ou reprendre les mots de votre lexique." };
  }
  return { categorie: "grammaire", message: "La phrase n'est pas tout à fait la forme attendue. Regardez les particules et la terminaison, puis essayez à nouveau." };
}

// Bonne réponse au test de compréhension.
export function verifierQuestion(n, choix) {
  return choix === n.question.reponse;
}
