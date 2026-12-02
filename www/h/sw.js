// Service worker: maakt de app offline te openen en toont pushmeldingen.
const CACHE = 'herinneringen-v30';
const BESTANDEN = ['./', 'index.html', 'style.css?v=16', 'app.js?v=25', 'poppetje.png', 'poppetje-knipoog.png', 'icon-192.png', 'apple-touch-icon.png', 'poses/idee.png', 'poses/lijst.png', 'poses/hart.png', 'poses/sterren.png', 'poses/juichen.png', 'poses/aureool.png', 'poses/schouders.png', '../vendor/supabase.js', '../config.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(BESTANDEN)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const k = r.clone(); caches.open(CACHE).then(c => c.put(e.request, k)); return r; }).catch(() => caches.match(e.request)));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: "Mijn to-do's", body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || "Mijn to-do's", { body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { for (const c of cs) if ('focus' in c) return c.focus(); return self.clients.openWindow('./'); }));
});
