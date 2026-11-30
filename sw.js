// Service worker: funciona sin conexión. Todo es del mismo origen (sin terceros).
const VERSION = 'v10';
const CORE = `core-${VERSION}`;
const DATA = `data-${VERSION}`;
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'icons/icon.svg',
  'js/main.js', 'js/ui.js', 'js/data.js', 'js/store.js', 'js/crypto.js', 'js/srs.js', 'js/pinyin.js', 'js/components.js', 'js/strokes.js', 'js/sound.js', 'js/confetti.js', 'js/views/words.js',
  'js/views/search.js', 'js/views/char.js', 'js/views/collections.js', 'js/views/practice.js', 'js/views/stats.js', 'js/views/settings.js',
  'vendor/hanzi-writer.min.js', 'vendor/hanzilookup.min.js', 'vendor/ts-fsrs.mjs',
  'data/dict.json', 'data/words.json', 'data/es.json', 'data/hsk.json', 'audio/index.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CORE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => ![CORE, DATA].includes(k)).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // jamás tocamos terceros
  const isData = url.pathname.includes('/data/strokes/') || url.pathname.endsWith('mmah.json');
  e.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) (await caches.open(isData ? DATA : CORE)).put(req, res.clone());
      return res;
    } catch {
      if (req.mode === 'navigate') return (await caches.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
