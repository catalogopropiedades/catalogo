/* Panel 3M · service worker: se instala como app y abre rápido.
   Los datos (Supabase) nunca se guardan acá: siempre se piden a internet. */
const V = 'panel3m-v1';
const FILES = ['./', './index.html', './app.css', './app.js', './config.js', './manifest.webmanifest',
  './img/triada-logo.svg', './img/triada-logo-dark.svg', './img/triada-icono-192.png', './img/triada-icono-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('panel3m') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || !u.pathname.includes('/app/')) return;
  // primero internet (para tener siempre lo último); sin señal, lo guardado
  e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; })
    .catch(() => caches.match(r).then(m => m || caches.match('./index.html'))));
});
