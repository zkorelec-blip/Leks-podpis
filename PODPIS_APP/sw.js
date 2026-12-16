// Shrani aplikacijo v telefon, da deluje brez interneta. Ničesar ne pošilja.
const RAZLICICA = "leks-podpis-v1";
const DATOTEKE = ["./", "index.html", "podpis-pdf.js", "manifest.json", "ikona-180.png", "ikona-512.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(RAZLICICA).then((c) => c.addAll(DATOTEKE)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((x) => x !== RAZLICICA).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))));
