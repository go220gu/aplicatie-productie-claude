self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(clients.claim());
});

// Web Push: afișează notificarea pe dispozitiv (inclusiv când app-ul e închis)
self.addEventListener('push', (event) => {
  let data = { title: 'Sistem Producție', body: '', url: '/' };
  if (event.data) {
    try {
      data = { ...data, ...event.data.json() };
    } catch (e) {
      data.body = event.data.text() || '';
    }
  }
  const options = {
    body: data.body || data.text || '',
    icon: '/icon-192x192.png',
    badge: '/icon-192x192.png',
    data: { url: data.url || '/' },
    tag: data.tag || 'notif',
    renotify: true,
  };
  event.waitUntil(self.registration.showNotification(data.title || 'Notificare', options));
});

// La click pe notificare: deschide app-ul la URL-ul salvat (sau focus pe fereastra existentă)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data && event.notification.data.url ? event.notification.data.url : '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});