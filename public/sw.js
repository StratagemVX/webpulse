const CACHE_VERSION = 'webpulse-v2';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const MEDIA_CACHE = `${CACHE_VERSION}-media`;
const API_CACHE = `${CACHE_VERSION}-api`;

const SHELL_ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>WebPulse — Offline Fallback</title>
  <style>
    body { margin:0; font-family: system-ui, sans-serif; background:#060913; color:#e2e8f0; display:flex; align-items:center; justify-content:center; min-height:100vh; }
    .card { max-width:440px; padding:28px; border-radius:16px; background:#0b1122; border:1px solid rgba(6,182,212,0.3); text-align:center; }
    h1 { margin:0 0 8px; font-size:20px; color:#22d3ee; }
    p { font-size:14px; color:#94a3b8; line-height:1.5; }
    a { display:inline-block; margin-top:16px; padding:10px 18px; border-radius:8px; background:#0284c7; color:#fff; text-decoration:none; font-weight:600; font-size:13px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>WebPulse Offline Mode</h1>
    <p>Network connectivity is currently unavailable. Return to the cached WebPulse dashboard to continue working offline with IndexedDB and Service Worker caches.</p>
    <a href="/">Open Cached Dashboard</a>
  </div>
</body>
</html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => ![STATIC_CACHE, MEDIA_CACHE, API_CACHE].includes(k))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function computeCacheStats() {
  const cacheNames = [STATIC_CACHE, MEDIA_CACHE, API_CACHE];
  let entries = 0;
  let bytes = 0;
  const urls = [];

  for (const name of cacheNames) {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    for (const req of keys) {
      entries += 1;
      urls.push({ cache: name, url: req.url });
      const res = await cache.match(req);
      if (res) {
        try {
          const clone = res.clone();
          const buf = await clone.arrayBuffer();
          bytes += buf.byteLength;
        } catch {
          // ignore opaque
        }
      }
    }
  }

  return { entries, bytes, urls };
}

self.addEventListener('message', (event) => {
  const data = event.data || {};
  const port = event.ports && event.ports[0];

  if (data.type === 'GET_CACHE_STATS') {
    event.waitUntil(
      computeCacheStats().then((stats) => {
        if (port) port.postMessage({ ok: true, stats });
      })
    );
    return;
  }

  if (data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      Promise.all([caches.delete(MEDIA_CACHE), caches.delete(API_CACHE)]).then(async () => {
        const stats = await computeCacheStats();
        if (port) port.postMessage({ ok: true, stats });
      })
    );
    return;
  }

  if (data.type === 'PRECACHE_URLS' && Array.isArray(data.urls)) {
    event.waitUntil(
      (async () => {
        const mediaCache = await caches.open(MEDIA_CACHE);
        let warmed = 0;
        for (const url of data.urls) {
          try {
            const resp = await fetch(url, { cache: 'no-store' });
            if (resp.ok) {
              await mediaCache.put(url, resp.clone());
              warmed += 1;
            }
          } catch {
            // best-effort precache
          }
        }
        const stats = await computeCacheStats();
        if (port) port.postMessage({ ok: true, warmed, stats });
      })()
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept active latency/throughput probes or explicit baseline bypasses
  if (
    url.pathname === '/api/probe' ||
    url.pathname === '/api/payload-probe' ||
    url.pathname === '/api/health' ||
    request.headers.get('X-WebPulse-Bypass-SW') === 'true'
  ) {
    return;
  }

  // Simulated outage signal from Simulation Lab: serve from cache if available, else return 503
  const simOutage = request.headers.get('X-WebPulse-Sim-Outage') === 'true';

  if (url.pathname.startsWith('/api/media/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(MEDIA_CACHE);
        const cached = await cache.match(request);
        if (cached) {
          const headers = new Headers(cached.headers);
          headers.set('X-WebPulse-SW-Cache', 'HIT');
          return new Response(cached.body, {
            status: cached.status,
            statusText: cached.statusText,
            headers,
          });
        }
        if (simOutage) {
          return new Response('Simulated Offline', { status: 503 });
        }
        try {
          const networkResp = await fetch(request);
          if (networkResp.ok) {
            await cache.put(request, networkResp.clone());
          }
          return networkResp;
        } catch {
          return new Response('Offline Media Unavailable', { status: 503 });
        }
      })()
    );
    return;
  }

  if (url.pathname === '/api/feed' || url.pathname === '/api/prefetch-bundle') {
    const cacheUrl = new URL(url.toString());
    cacheUrl.searchParams.delete('t');
    const cacheKeyReq = new Request(cacheUrl.toString(), { method: 'GET' });

    event.respondWith(
      (async () => {
        const cache = await caches.open(API_CACHE);
        if (simOutage) {
          const cached = await cache.match(cacheKeyReq);
          if (cached) {
            const headers = new Headers(cached.headers);
            headers.set('X-WebPulse-SW-Cache', 'HIT-OFFLINE');
            return new Response(cached.body, { status: 200, headers });
          }
          return new Response(JSON.stringify({ error: 'Offline and uncached' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        try {
          const networkResp = await fetch(request);
          if (networkResp.ok) {
            await cache.put(cacheKeyReq, networkResp.clone());
          }
          return networkResp;
        } catch {
          const cached = await cache.match(cacheKeyReq);
          if (cached) {
            const headers = new Headers(cached.headers);
            headers.set('X-WebPulse-SW-Cache', 'HIT-FALLBACK');
            return new Response(cached.body, { status: 200, headers });
          }
          return new Response(JSON.stringify({ error: 'Network error and no cached entry' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      })()
    );
    return;
  }

  // Navigation / index.html: network-first with cache fallback so fresh deploys load immediately while offline still works
  if (
    url.origin === self.location.origin &&
    !url.pathname.startsWith('/api/') &&
    (request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html')
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        try {
          const networkResp = await fetch(request);
          if (networkResp.ok) {
            await cache.put(request, networkResp.clone());
          }
          return networkResp;
        } catch {
          const cached = await cache.match(request) || (await cache.match('/index.html')) || (await cache.match('/'));
          return (
            cached ||
            new Response(OFFLINE_FALLBACK_HTML, {
              status: 200,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            })
          );
        }
      })()
    );
    return;
  }

  // Hashed static assets: stale-while-revalidate (skip non-OK responses)
  if (url.origin === self.location.origin && !url.pathname.startsWith('/api/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((resp) => {
            if (resp.ok && resp.type === 'basic') {
              cache.put(request, resp.clone());
            }
            return resp;
          })
          .catch(() => cached);
        return cached || (await fetchPromise) || new Response('Offline', { status: 503 });
      })()
    );
  }
});
