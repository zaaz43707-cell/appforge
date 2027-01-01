// === AppForge PRO Service Worker (Phase 9 — Advanced Offline & Safe OTA Caching) ===
const AF_CACHE_VERSION = 'af-cache-v2';
const AF_CACHE_PREFIX = 'af-cache-';
const CORE_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json'
];

// Never cache live AI, GitHub, Supabase, Telegram, or Discord API traffic
const BYPASS_HOSTS = [
  'appforge-ai.zaaz43707.workers.dev',
  'workers.dev',
  'generativelanguage.googleapis.com',
  'api.groq.com',
  'openrouter.ai',
  'api.github.com',
  'raw.githubusercontent.com',
  'supabase.co',
  'api.telegram.org',
  'discord.com',
  'discordapp.com'
];

const STATIC_CDN_HOSTS = [
  'cdnjs.cloudflare.com',
  'cdn.tailwindcss.com',
  'unpkg.com',
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

function shouldBypassRequest(urlObj, req) {
  if (!req || req.method !== 'GET') return true;
  if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') return true;
  const host = urlObj.hostname.toLowerCase();
  if (BYPASS_HOSTS.some(b => host === b || host.endsWith('.' + b))) return true;
  // Never intercept Pyodide WebAssembly runtime assets (large .wasm/.zip/.js bundles)
  if (/\/pyodide\//i.test(urlObj.pathname)) return true;
  if (/\/api\/|\/rest\/v1\/|\/auth\/v1\/|\/version\.json/i.test(urlObj.pathname)) return true;
  return false;
}

function isNavigationRequest(urlObj, req) {
  if (req.mode === 'navigate') return true;
  const accept = req.headers && req.headers.get ? (req.headers.get('accept') || '') : '';
  if (accept.includes('text/html')) return true;
  return /\/$|\/index\.html$/i.test(urlObj.pathname);
}

function isStaticAsset(urlObj) {
  const host = urlObj.hostname.toLowerCase();
  if (STATIC_CDN_HOSTS.some(h => host === h || host.endsWith('.' + h))) return true;
  return /\.(?:css|js|mjs|json|svg|png|jpg|jpeg|webp|gif|ico|woff2?|ttf)$/i.test(urlObj.pathname);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(AF_CACHE_VERSION)
      .then((cache) => Promise.allSettled(CORE_SHELL_ASSETS.map((asset) => cache.add(asset))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith(AF_CACHE_PREFIX) && k !== AF_CACHE_VERSION)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  let urlObj;
  try {
    urlObj = new URL(req.url);
  } catch (_) {
    return;
  }
  if (shouldBypassRequest(urlObj, req)) return;

  // Network-First for HTML/navigation so Safe OTA & GitHub Pages updates stay fresh
  if (isNavigationRequest(urlObj, req)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.type !== 'opaque') {
            const copy = res.clone();
            caches.open(AF_CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Stale-While-Revalidate for static assets & CDNs
  if (isStaticAsset(urlObj)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              const copy = res.clone();
              caches.open(AF_CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || netFetch;
      })
    );
  }
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  const port = event.ports && event.ports[0];

  if (data.type === 'AF_SW_SKIP_WAITING') {
    self.skipWaiting();
    if (port) port.postMessage({ ok: true });
    return;
  }

  if (data.type === 'AF_SW_GET_STATUS') {
    caches.open(AF_CACHE_VERSION)
      .then((cache) => cache.keys())
      .then((keys) => {
        if (port) port.postMessage({ ok: true, cacheVersion: AF_CACHE_VERSION, entries: keys.length });
      })
      .catch((err) => {
        if (port) port.postMessage({ ok: false, cacheVersion: AF_CACHE_VERSION, entries: 0, error: String(err && err.message || err) });
      });
    return;
  }

  if (data.type === 'AF_SW_CLEAR_CACHE') {
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(AF_CACHE_PREFIX)).map((k) => caches.delete(k))))
      .then((res) => {
        if (port) port.postMessage({ ok: true, cleared: res.length });
      })
      .catch((err) => {
        if (port) port.postMessage({ ok: false, error: String(err && err.message || err) });
      });
  }
});
