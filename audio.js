// Lecture audio en coréen grâce à la synthèse vocale de l'iPhone.
// Si aucune voix coréenne n'est installée, Séoline le dit : elle ne fait jamais semblant de lire.

const MESSAGE_VOIX = "Aucune voix coréenne n'est installée sur cet iPhone. Pour l'ajouter : Réglages › Accessibilité › Contenu énoncé › Voix › Coréen.";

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

// Indique si une voix coréenne est disponible.
export async function voixCoreenneDisponible() {
  const voix = await attendreVoix();
  return voix.some((v) => /^ko/i.test(v.lang));
}

// Prononce un mot ou une phrase coréenne. Résultat : { ok, message }.
export async function prononcer(texte) {
  if (!("speechSynthesis" in self) || !("SpeechSynthesisUtterance" in self)) {
    return { ok: false, message: "La lecture audio n'est pas disponible dans ce navigateur." };
  }
  const voix = await attendreVoix();
  const coreenne = voix.find((v) => /^ko/i.test(v.lang));
  if (!coreenne) return { ok: false, message: MESSAGE_VOIX };

  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = "ko-KR";
    u.voice = coreenne;
    u.rate = 0.85;
    u.onend = () => resolve({ ok: true, message: "" });
    u.onerror = () => resolve({ ok: false, message: "La lecture n'a pas pu se faire. Réessayez." });
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
}
