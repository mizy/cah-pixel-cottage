/* CAH Pixel Cottage shell cache — no backend, no third-party runtime calls. */
const VERSION = 'cottage-v5-5';
const CORE = [
  './',
  './index.html',
  './404.html',
  './favicon.svg',
  './world.json',
  './world/scenes.json',
  './assets/iso/manifest.json',
  './assets/iso/bed.png',
  './assets/iso/desk.png',
  './assets/iso/kitchen.png',
  './assets/iso/chair.png',
  './assets/iso/shelf.png',
  './assets/iso/lamp.png',
  './assets/iso/cat.png',
  './assets/iso/plant.png',
  './assets/iso/rug.png',
  './assets/iso/board.png',
  './assets/iso/guitar.png',
  './assets/iso/dresser.png',
  './assets/iso/side-table.png',
  './assets/iso/stool.png',
  './assets/iso/nightstand.png',
  './assets/iso/wall-art.png',
  './assets/iso/char-sketch.png',
  './assets/iso/char-guitar.png',
  './assets/iso/char-guitar-1.png',
  './assets/iso/char-cook.png',
  './assets/iso/char-cook-1.png',
  './assets/iso/char-game.png',
  './assets/iso/char-sleep.png',
];
const DIRECTIONS = [
  'front',
  'front-right',
  'right',
  'back-right',
  'back',
  'back-left',
  'left',
  'front-left',
];
for (const dir of DIRECTIONS) {
  for (let i = 0; i < 2; i += 1) CORE.push(`./assets/iso/char-${dir}-idle${i}.png`);
  for (let i = 0; i < 4; i += 1) CORE.push(`./assets/iso/char-${dir}-walk${i}.png`);
}

/** Manifest is the single owner of the outdoor frame list; cache it verbatim. */
async function coreUrls() {
  const urls = CORE.slice();
  try {
    const response = await fetch('./assets/iso/manifest.json', { cache: 'no-cache' });
    if (!response.ok) return urls;
    const manifest = await response.json();
    for (const [key, spec] of Object.entries((manifest.outdoor && manifest.outdoor.frames) || {})) {
      urls.push(`./assets/iso/${spec.file || `${key}.png`}`);
    }
  } catch {
    // First install offline: keep the static CORE list.
  }
  return urls;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then(async (cache) => {
        const urls = await coreUrls();
        await Promise.allSettled(urls.map((url) => cache.add(url)));
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

function isWorldData(url) {
  return url.pathname.endsWith('/world.json') || url.pathname.endsWith('world.json');
}

async function putInCache(request, response) {
  if (!response || !response.ok) return;
  try {
    const cache = await caches.open(VERSION);
    await cache.put(request, response.clone());
  } catch {
    // Cache writes are best-effort; never fail the response because of them.
  }
}

/** Fresh data first; cached copy only when the network fails or returns non-2xx. */
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await putInCache(request, response);
    return response;
  } catch {
    const hit = await caches.match(request);
    if (hit) return hit;
    return new Response('{"error":"world.json unavailable"}', {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }
}

/** Navigations are network-first; offline or server 404 falls back to the cached shell. */
async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await putInCache(request, response);
    return response;
  } catch {
    const hit = await caches.match(request);
    return hit || (await caches.match('./index.html')) || Response.error();
  }
}

/** Static shell assets stay cache-first. */
async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  await putInCache(request, response);
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }
  if (isWorldData(url)) {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});
