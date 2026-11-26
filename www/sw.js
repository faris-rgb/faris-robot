// Minimale service worker zodat de laptop-versie als app te installeren is. Altijd verse versie van het netwerk.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
