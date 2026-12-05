// LMBV : garde l'application ouvrable sans réseau (plage, 4G instable).
// Réseau d'abord (toujours la dernière version en ligne), copie locale si le réseau tombe.
// Les données d'étape restent dans le stockage local du téléphone ; /api n'est jamais mis en cache.
const CACHE = "lmbv-app-v1";
const SHELL = ["/", "/index.html", "/app.js", "/core.mjs", "/style.css", "/joueurs-seed.mjs", "/classements-data.mjs", "/classement-general.mjs",
  "/louis-brackets.mjs", "/conducteur.mjs", "/plan-site.mjs", "/estime.mjs", "/stats-data.mjs", "/lmvb-logo.svg", "/colibri.svg", "/plan-site.webp",
  "/manifest.webmanifest", "/favicon-32.png", "/apple-touch-icon.png", "/icon-192.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api") || url.pathname.startsWith("/.netlify") || url.pathname.startsWith("/docs/")) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? "/index.html" : req, copy)).catch(() => {}); }
      return res;
    } catch (err) {
      const c = await caches.open(CACHE);
      const hit = req.mode === "navigate" ? (await c.match("/index.html")) || (await c.match("/")) : await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
