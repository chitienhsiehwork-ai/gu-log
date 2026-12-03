// Offline cache for the review page. Network first (so a re-deploy shows up
// when online), cache fallback when offline or the network hangs.
const CACHE = 'gu-review-2026-12-03-v1';
const SCOPE = self.registration.scope; // .../offline-review/
const PAGE = SCOPE; // the page is the scope root (index.html)

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        const res = await fetch(PAGE, { credentials: 'same-origin', cache: 'no-store' });
        if (res.ok && res.type === 'basic') await cache.put(PAGE, res);
      } catch (e) {
        /* the page retries the precache itself */
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith('gu-review-') && k !== CACHE).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;
  const isPage =
    req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (!isPage) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([fetch(req), timeout(4000)]);
        if (res.ok && res.type === 'basic') {
          await cache.put(PAGE, res.clone());
          return res;
        }
        // e.g. a login redirect: prefer the saved copy, else let the browser follow it
        const saved = await cache.match(PAGE);
        return saved || res;
      } catch (e) {
        const saved = await cache.match(PAGE);
        if (saved) return saved;
        return new Response(
          '<meta charset="utf-8"><p style="font:17px system-ui;padding:24px">現在離線，而且這頁還沒存進手機。連上網路後再開一次。</p>',
          {
            status: 503,
            headers: { 'content-type': 'text/html; charset=utf-8' },
          }
        );
      }
    })()
  );
});
