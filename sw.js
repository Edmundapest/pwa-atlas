/* PWA Atlas service worker — offline shell, updates, push and notification clicks. */
const VERSION = '2026.12.09.6';
const SHELL_CACHE = `atlas-shell-${VERSION}`;
const RUNTIME_CACHE = `atlas-runtime-${VERSION}`;

const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/main.css',
  './js/theme.js',
  './js/app.js',
  './js/lib.js',
  './js/registry.js',
  './js/registry-extras.js',
  './js/support-data.js',
  './js/demos.js',
  './js/demos/shared.js',
  './js/demos/install.js',
  './js/demos/offline.js',
  './js/demos/push.js',
  './js/demos/storage.js',
  './js/demos/device.js',
  './js/demos/media.js',
  './js/demos/integration.js',
  './js/demos/graphics.js',
  './js/worker.js',
  './js/offscreen-worker.js',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/apple-touch-icon-180.png'
];

const OPTIONAL = [
  './assets/media/demo.mp4',
  './assets/media/pip-poster.png',
  './assets/media/ar-poster.png',
  './assets/models/atlas-orb.usdz',
  './assets/wasm/calc.wasm',
  './assets/og.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(CORE.map((url) => new Request(url, { cache: 'reload' })));
      await Promise.allSettled(OPTIONAL.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== SHELL_CACHE && key !== RUNTIME_CACHE).map((key) => caches.delete(key)));
      if (self.registration.navigationPreload) {
        try { await self.registration.navigationPreload.enable(); } catch (_) {}
      }
      await self.clients.claim();
    })()
  );
});

async function networkFirstNavigation(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put('./index.html', response.clone());
    }
    return response;
  } catch (_) {
    const cached = (await cache.match('./index.html')) || (await caches.match('./index.html'));
    if (cached) return cached;
    return new Response(
      '<!doctype html><meta name="viewport" content="width=device-width"><title>Offline</title><body style="background:#07080A;color:#F4F5F2;font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h1 style="font-size:22px">PWA Atlas is offline</h1><p style="color:#8B919B">Reconnect once to install the full offline shell.</p></div>',
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok && response.status === 200) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.headers.has('range')) return; // let the browser stream media ranges

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (url.pathname.endsWith('/manifest.webmanifest')) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'PING') {
    event.source?.postMessage({ type: 'PONG', version: VERSION });
    return;
  }
  if (data.type === 'SHOW_NOTIFICATION') {
    event.waitUntil(
      self.registration.showNotification(data.title || 'PWA Atlas', {
        body: data.body || 'A notification from the PWA Atlas demo.',
        icon: './assets/icons/icon-192.png',
        badge: './assets/icons/icon-192.png',
        tag: data.tag || 'atlas-demo',
        data: { url: data.url || './' },
        ...(data.options || {})
      })
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = { body: event.data ? event.data.text() : '' };
  }
  const title = payload.title || 'PWA Atlas';
  const options = {
    body: payload.body || 'A push notification delivered to the Home Screen web app.',
    icon: payload.icon || './assets/icons/icon-192.png',
    badge: payload.badge || './assets/icons/icon-192.png',
    tag: payload.tag || 'atlas-push',
    data: { url: payload.url || './' },
    ...(payload.options || {})
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        if (client.url.startsWith(self.registration.scope) && 'focus' in client) {
          await client.focus();
          client.postMessage({ type: 'NOTIFICATION_CLICKED', data: event.notification.data || {} });
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(target);
    })()
  );
});

self.addEventListener('notificationclose', () => {});

self.addEventListener('sync', (event) => {
  // Background Sync is not available on iOS, but the handler makes the shell portable.
  if (event.tag === 'atlas-sync') {
    event.waitUntil(caches.open(RUNTIME_CACHE).then((cache) => cache.add('./manifest.webmanifest')));
  }
});
