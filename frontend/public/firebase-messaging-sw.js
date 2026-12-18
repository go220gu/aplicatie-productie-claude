// FCM Service Worker – primește config de la /api/firebase-config
importScripts('https://www.gstatic.com/firebasejs/10.14.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.0/firebase-messaging-compat.js');

const baseUrl = self.location.origin;
fetch(baseUrl + '/api/firebase-config')
  .then(function (res) { return res.json(); })
  .then(function (config) {
    if (!config.projectId) return;
    firebase.initializeApp(config);
    const messaging = firebase.messaging();
    messaging.onBackgroundMessage(function (payload) {
      const timestamp = new Date().toISOString();
      const randomId = Math.random().toString(36).substr(2, 9);
      
      console.log(`[SW ${randomId}] ⏰ ${timestamp}`);
      console.log(`[SW ${randomId}] 📬 Background message received:`, payload);
      console.log(`[SW ${randomId}] 🔍 Service Worker Registration:`, self.registration);
      console.log(`[SW ${randomId}] 🔍 Clients count:`, self.clients ? 'checking...' : 'N/A');
      
      // Check how many clients (tabs) are open
      if (self.clients) {
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
          console.log(`[SW ${randomId}] 👥 Active clients (tabs):`, clients.length);
          clients.forEach((client, idx) => {
            console.log(`[SW ${randomId}]   Client ${idx+1}:`, client.url, client.focused ? '(focused)' : '(background)');
          });
        });
      }
      
      const notif = payload.notification || {};
      const title = notif.title || 'Sistem Producție';
      const body = notif.body || '';
      const link = (payload.data && payload.data.url) || '/';
      
      console.log(`[SW ${randomId}] 🔔 Showing notification:`, { title, body, link });
      
      return self.registration.showNotification(title, {
        body: body,
        icon: '/icon-192x192.png',
        badge: '/icon-192x192.png',
        data: { url: link },
        tag: 'fcm-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
        requireInteraction: false,
        vibrate: [200, 100, 200],
        silent: false
      }).then(() => {
        console.log(`[SW ${randomId}] ✅ Notification shown successfully`);
      });
    });
    self.addEventListener('notificationclick', function (e) {
      e.notification.close();
      const url = e.notification.data && e.notification.data.url;
      if (url) e.clients.openWindow(url);
    });
  })
  .catch(function () {});
