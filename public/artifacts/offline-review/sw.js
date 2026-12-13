/* global self, caches, fetch, URL, Response */
// Offline cache for the review page. Cache first (so a Safari tab that gets
// reloaded mid-flight comes back instantly), then refresh the saved copy in
// the background whenever the network answers.
const CACHE = 'gu-review-2026-12-03-v1';
const PAGE = self.registration.scope; // .../offline-review/ (the page is index.html)

async function refresh(cache, req) {
  const res = await fetch(req || PAGE, { credentials: 'same-origin', cache: 'no-store' });
  if (res.ok && res.type === 'basic' && !res.redirected) await cache.put(PAGE, res.clone());
  return res;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        await refresh(await caches.open(CACHE));
      } catch {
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

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(PAGE)) return;
  const isPage =
    req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (!isPage) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(PAGE, { ignoreSearch: true });
      if (saved) {
        event.waitUntil(refresh(cache).catch(() => {}));
        return saved;
      }
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') await cache.put(PAGE, res.clone());
        return res;
      } catch {
        return new Response(
          '<meta charset="utf-8"><p style="font:17px system-ui;padding:24px">現在離線，而且這頁還沒存進手機。連上網路後再開一次。</p>',
          { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }
        );
      }
    })()
  );
});
