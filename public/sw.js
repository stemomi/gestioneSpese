// Service worker: l'app funziona offline e si aggiorna quando cambia la versione.

// VERSION, FILES_HASH e FILES li scrive "npm run versione": non modificarli a mano.
const VERSION = 6;
const FILES_HASH = '0cd484a78ff0bda4';
const FILES = [
  './app.js',
  './backup.js',
  './chart.js',
  './db.js',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './index.html',
  './manifest.webmanifest',
  './parser.js',
  './planning.js',
  './recurring.js',
  './settings.js',
  './stats.js',
  './styles.css',
  './vendor/xlsx.LICENSE',
  './vendor/xlsx.mini.min.js',
];

const PREFIX = 'spiccioli-';
const CACHE = `${PREFIX}v${VERSION}`;

self.addEventListener('install', (event) => {
  // "reload" salta la cache HTTP: si scaricano davvero i file nuovi.
  const requests = ['./', ...FILES].map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Solo le cache di Spiccioli: l'indirizzo può essere condiviso con altri siti.
    const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
    await Promise.all(old.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request);
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'VERSION') event.ports[0]?.postMessage(`v${VERSION}`);
});
