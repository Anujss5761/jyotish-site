// Makes the site installable as an app and shows a friendly page when there is no internet.
// Pages and data always come fresh from the server; nothing private is stored here.
const CACHE = 'jk-offline-v1';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(['/offline.html', '/icons/icon-192.png'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;   // scripts, styles and data go straight to the network
  e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
});
