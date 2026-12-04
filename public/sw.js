// Gramaseva service worker: lets the app open without internet (shows the last loaded screens).
const CACHE = 'gramaseva-v4';
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg'])));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Only cache our own files; Firebase data always goes to the network.
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))),
  );
});

// New booking / delivery (sent by supabase/functions/notify).
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* shown without details */ }
  e.waitUntil(self.registration.showNotification(d.title || 'ഗ്രാമസേവ', {
    body: d.body || '', tag: d.tag || 'gramaseva', renotify: true, icon: './icon-192.png', vibrate: [300, 150, 300, 150, 300], requireInteraction: true, data: { url: d.url || '/' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL('./#' + e.notification.data.url, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (all) => {
    const open = all[0];
    if (!open) return self.clients.openWindow(url);
    await open.focus();
    open.postMessage({ go: e.notification.data.url });
  }));
});
