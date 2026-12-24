// Service worker de Séoline : l'application fonctionne hors ligne après un premier chargement.
const VERSION = "seoline-v7"; // à chaque mise à jour des fichiers, changer ce numéro
const BASE = new URL("./", self.location).href;
const COQUILLE = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "lexicon.js",
  "db.js",
  "lexique.js",
  "suivi.js",
  "audio.js",
  "ui.js",
  "mesmots.js",
  "revision.js",
  "ecriture.js",
  "professeur.js",
  "progression.js",
  "grammaire.js",
  "conversation.js",
  "seoline_seed.json",
  "manifest.webmanifest",
  "icon-180-v2.png",
  "icon-192-v2.png",
  "icon-512-v2.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(COQUILLE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((c) => c !== VERSION).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const requete = event.request;
  if (requete.method !== "GET" || !requete.url.startsWith(BASE)) return;
  event.respondWith(
    caches.match(requete, { ignoreSearch: true }).then((enCache) => {
      if (enCache) return enCache;
      return fetch(requete).then((reponse) => {
        if (reponse.ok) {
          const copie = reponse.clone();
          caches.open(VERSION).then((cache) => cache.put(requete, copie));
        }
        return reponse;
      }).catch(() => caches.match("index.html"));
    })
  );
});
