// Lecture audio en coréen grâce à la synthèse vocale de l'iPhone.
// Si aucune voix coréenne n'est installée, Séoline le dit : elle ne fait jamais semblant de lire,
// et ne lit jamais un mot coréen avec une voix française.

const MESSAGE_VOIX = "Aucune voix coréenne n'est installée sur cet iPhone. Pour l'ajouter : Réglages › Accessibilité › Contenu énoncé › Voix › Coréen.";
const CLE_VOIX = "seoline.voix";
// Noms de voix féminines coréennes connues sur iOS, proposées en premier.
const FEMININES = ["yuna", "sora", "minji", "heami", "yumi"];

let voixPretes = null;

function attendreVoix() {
  if (voixPretes) return voixPretes;
  voixPretes = new Promise((resolve) => {
    if (!("speechSynthesis" in self)) return resolve([]);
    const voix = speechSynthesis.getVoices();
    if (voix.length) return resolve(voix);
    const fin = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener("voiceschanged", fin, { once: true });
    setTimeout(fin, 1500);
  });
  return voixPretes;
}

// Toutes les voix ko-KR installées, féminines d'abord.
export async function voixCoreennes() {
  const voix = (await attendreVoix()).filter((v) => /^ko/i.test(v.lang));
  const rang = (v) => {
    const nom = v.name.toLowerCase();
    const f = FEMININES.findIndex((n) => nom.includes(n));
    return f === -1 ? FEMININES.length : f;
  };
  return [...voix].sort((a, b) => rang(a) - rang(b));
}

export function voixChoisieId(liste) {
  let id = null;
  try { id = JSON.parse(localStorage.getItem(CLE_VOIX) || "null"); } catch (_) { id = null; }
  if (id && liste.some((v) => v.voiceURI === id)) return id;
  return liste[0]?.voiceURI ?? null;
}

export function choisirVoix(id) {
  try { localStorage.setItem(CLE_VOIX, JSON.stringify(id)); } catch (_) { /* réglage non mémorisé */ }
}

export async function voixCoreenneDisponible() {
  return (await voixCoreennes()).length > 0;
}

// Prononce un mot ou une phrase coréenne. Résultat : { ok, message }.
export async function prononcer(texte) {
  if (!("speechSynthesis" in self) || !("SpeechSynthesisUtterance" in self)) {
    return { ok: false, message: "La lecture audio n'est pas disponible dans ce navigateur." };
  }
  const liste = await voixCoreennes();
  const id = voixChoisieId(liste);
  const voix = liste.find((v) => v.voiceURI === id);
  if (!voix) return { ok: false, message: MESSAGE_VOIX };

  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = "ko-KR";
    u.voice = voix;
    u.rate = 0.85;
    u.onend = () => resolve({ ok: true, message: "" });
    u.onerror = () => resolve({ ok: false, message: "La lecture n'a pas pu se faire. Réessayez." });
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
}
