// Network first. Billing data is never cached, so staff never see stale stock or prices.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => new Response('<h2 style="font-family:sans-serif">No internet connection. Please reconnect and reload.</h2>', { headers: { 'content-type': 'text/html' } })));
});
