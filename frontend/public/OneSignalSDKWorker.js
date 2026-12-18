// OneSignal a fost înlocuit cu Firebase FCM. Acest worker nu face nimic.
// Păstrăm fișierul ca stub ca să nu returneze 404 la requesturi vechi/cache.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function () { self.clients.claim(); });
