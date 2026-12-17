// Network-first service worker: always fresh when online, works offline from cache.
const CACHE = 'resale-v47';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './import.js', './extras.js', './returns.js', './bulk.js', './sections.js', './recover.js', './accounts.js', './export.js', './expio.js', './logistique.js', './outils.js', './tresorerie.js', './scooters.js', './devis.js', './resale2.js', './qr.js', './config.js', './i18n.js', './i18n-ar.js', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    // no-cache : revalide toujours auprès du serveur (sinon le navigateur garde l'ancienne version ~10 min)
    fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
