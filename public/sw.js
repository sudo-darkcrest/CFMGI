// Gridiron Dynasty offline support. The build replaces the two placeholders below with the
// build id and the list of app files, so the whole game loads with no connection.
const BUILD = '__BUILD__';
const PRECACHE = self.__PRECACHE || [];
const APP = `gd-app-${BUILD}`;
const ART = 'gd-art-v1';
const FONTS = 'gd-fonts-v1';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(['/', ...PRECACHE])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('gd-app-') && k !== APP).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

/** Pictures: also grab every image the game might show once the app files are in, a little at a time. */
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'cache-art' && Array.isArray(e.data.urls)) {
    e.waitUntil(caches.open(ART).then(async c => {
      for (const u of e.data.urls) { if (!(await c.match(u))) { try { await c.add(u); } catch { /* try again next visit */ } } }
    }));
  }
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // pages: try the network first so updates arrive, fall back to the saved copy offline
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(APP).then(c => c.put('/', copy)); return r; }).catch(() => caches.match('/', { ignoreVary: true })));
    return;
  }
  // fonts: use the saved copy, refresh it in the background
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req, { ignoreVary: true });
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== self.location.origin) return; // the cloud save server is never cached
  // app files and pictures: saved copy first, then the network (and keep it)
  e.respondWith(caches.match(req, { ignoreVary: true, ignoreSearch: url.pathname.startsWith('/assets/') }).then(hit => hit || fetch(req).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(url.pathname.startsWith('/assets/') ? APP : ART).then(c => c.put(req, copy)); }
    return r;
  })));
});
