// Alles liegt nach dem ersten Öffnen auf dem Handy. Eine neue Fassung lädt im Hintergrund und gilt ab dem nächsten Öffnen.
const LAGER = "rn-haupt-1.0-d6e2e45f91", ART = "rn-haupt-", DATEIEN = ["./", "app.css", "app.js", "f/OFL-Marcellus.txt", "f/OFL-Mulish.txt", "f/marcellus.woff2", "f/mulish.woff2", "icon-192.png", "icon-512.png", "index.html", "k/ausklang.mp3", "k/fx-baum.mp3", "k/fx-haus-1.mp3", "k/fx-haus-2.mp3", "k/fx-haus-3.mp3", "k/fx-leuchtspur.mp3", "k/fx-licht-faellt.mp3", "k/fx-schneemann.mp3", "k/fx-station-01.mp3", "k/fx-station-02.mp3", "k/fx-station-03.mp3", "k/fx-station-04.mp3", "k/fx-station-05.mp3", "k/fx-station-06.mp3", "k/fx-station-07.mp3", "k/fx-station-08.mp3", "k/fx-station-09.mp3", "k/fx-station-10.mp3", "k/fx-station-11.mp3", "k/fx-station-12.mp3", "k/fx-sterne.mp3", "k/fx-titel.mp3", "k/lang-A-arp.mp3", "k/lang-A-atmo.mp3", "k/lang-B-arp.mp3", "k/lang-B-atmo.mp3", "k/letzter-wunsch.mp3", "k/streichholz.mp3", "k/tag-abschliessen.mp3", "k/tagesthema.mp3", "k/tor-1.mp3", "k/tor-2.mp3", "k/tor-3.mp3", "k/verbrennen.mp3", "k/zettel-einrollen.mp3", "k/zettel-mischen.mp3", "manifest.webmanifest"];
const PFADE = new Set(DATEIEN.map((d) => new URL(d, location.href).pathname));
self.addEventListener("install", (e) => e.waitUntil(caches.open(LAGER).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith(ART) && n !== LAGER).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || !PFADE.has(u.pathname)) return;
  e.respondWith(caches.open(LAGER).then((c) => c.match(u.pathname)).then((r) => r ?? fetch(e.request)));
});
