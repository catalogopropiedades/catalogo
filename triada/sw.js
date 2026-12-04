/* Triada · service worker: la app abre rápido y funciona sin internet */
const V = 'triada-v2';
const FILES = ['./', './index.html', './comun.css', './comun.js', './manifest.webmanifest',
  './img/triada-icono-32.png', './img/triada-icono-192.png', './img/triada-icono-512.png', './img/apple-touch-icon.png', './img/triada-logo-dark.svg',
  './ventto/', './ventto/index.html', './ventto/manifest.webmanifest',
  './ordo/', './ordo/index.html', './ordo/manifest.webmanifest',
  './nomio/', './nomio/index.html', './nomio/manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const propio = u.origin === location.origin, fuente = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!propio && !fuente) return;
  if (propio && (r.mode === 'navigate' || u.pathname.endsWith('.html') || u.pathname.endsWith('/'))) {
    // páginas: primero internet (para tener lo último), si no hay, lo guardado
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); return res; })
      .catch(() => caches.match(r).then(m => m || caches.match('./index.html'))));
    return;
  }
  // resto: lo guardado al instante y se actualiza por detrás
  e.respondWith(caches.match(r).then(m => {
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; }).catch(() => m);
    return m || net;
  }));
});
