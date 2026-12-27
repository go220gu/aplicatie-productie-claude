import pb from '@/lib/pocketbase';
/**
 * Firebase client (browser) – FCM token și înregistrare.
 * Env: NEXT_PUBLIC_FIREBASE_* și NEXT_PUBLIC_FIREBASE_VAPID_KEY (Web Push key din Firebase Console).
 */
'use client';

import { getApps, initializeApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, type Messaging } from 'firebase/messaging';

function getConfig() {
  return {
    apiKey: (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_FIREBASE_API_KEY) || '',
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
  };
}

let messaging: Messaging | null = null;

function getMessagingInstance(): Messaging | null {
  if (typeof window === 'undefined') return null;
  if (messaging) return messaging;
  const config = getConfig();
  if (!config.projectId || !config.appId) return null;
  try {
    const apps = getApps();
    const app = apps.length ? apps[0] : initializeApp(config);
    messaging = getMessaging(app);
    return messaging;
  } catch {
    return null;
  }
}

export function isFCMConfigured(): boolean {
  const config = getConfig();
  return !!(config.projectId && config.appId && (typeof window === 'undefined' || process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY));
}

let registeringInProgress = false; // Prevent concurrent calls

/**
 * Obține token FCM și înregistrează-l la /api/push-register pentru userId.
 * Returnează token sau null.
 */
export async function getFCMTokenAndRegister(userId: string): Promise<string | null> {
  if (registeringInProgress) {
    console.log('[FCM Client] ⚠️ Înregistrare deja în curs, skip apel duplicat');
    return null;
  }
  registeringInProgress = true;
  console.log('[FCM Client] 🚀 Start getFCMTokenAndRegister pentru userId:', userId);
  
  const vapidKey = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY : '';
  console.log('[FCM Client] VAPID key există?', !!vapidKey, vapidKey ? '(primele 20 chars: ' + vapidKey.substring(0, 20) + '...)' : '');
  if (!vapidKey) {
    console.error('[FCM Client] ❌ Lipsește NEXT_PUBLIC_FIREBASE_VAPID_KEY');
    return null;
  }
  
  const msg = getMessagingInstance();
  console.log('[FCM Client] Messaging instance:', !!msg);
  if (!msg) {
    console.error('[FCM Client] ❌ Nu pot obține messaging instance (verifică config Firebase)');
    return null;
  }
  
  try {
    if ('serviceWorker' in navigator) {
      console.log('[FCM Client] Verific service worker...');
      const reg = await navigator.serviceWorker.getRegistration();
      console.log('[FCM Client] SW registration:', reg ? 'găsit' : 'nu există', reg?.active ? '(activ)' : '(inactiv)');
      if (!reg || !reg.active) {
        console.log('[FCM Client] Înregistrez SW la:', FCM_SW_PATH);
        await navigator.serviceWorker.register(FCM_SW_PATH, { scope: '/' });
        await navigator.serviceWorker.ready;
        console.log('[FCM Client] ✓ SW înregistrat și ready');
      }
    }
    
    console.log('[FCM Client] Cer token FCM cu VAPID...');
    const token = await getToken(msg, { vapidKey });
    console.log('[FCM Client] Token primit:', !!token, token ? '(primele 30 chars: ' + token.substring(0, 30) + '... ultimele 10: ...' + token.substring(token.length - 10) + ')' : '');
    if (!token) {
      console.error('[FCM Client] ❌ getToken a returnat null/empty');
      return null;
    }
    
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    console.log('[FCM Client] Trimit token la /api/push-register pentru userId:', userId);
    const res = await fetch(origin + '/api/push-register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + pb.authStore.token },
      body: JSON.stringify({ token }),
    });
    console.log('[FCM Client] Răspuns push-register:', res.status, res.ok ? '✓' : '✗');
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      console.error('[FCM Client] ❌ Eroare la push-register:', data);
    } else {
      const data = await res.json().catch(() => ({}));
      console.log('[FCM Client] ✅ Token înregistrat cu succes!', data);
    }
    return token;
  } catch (err) {
    console.error('[FCM Client] ❌ Eroare în getFCMTokenAndRegister:', err);
    return null;
  } finally {
    registeringInProgress = false;
  }
}

/** Path pentru service worker FCM (trebuie înregistrat cu acest path). */
export const FCM_SW_PATH = '/firebase-messaging-sw.js';

let foregroundListenerActive = false; // Prevent multiple listeners

/**
 * Activează handler pentru mesaje FCM în foreground (când app-ul e deschis).
 * Fără asta, notificările nu apar când tab-ul e activ.
 */
export function setupForegroundMessaging() {
  if (foregroundListenerActive) {
    console.log('[FCM] ⚠️ Foreground listener deja activ, skip');
    return;
  }
  
  const msg = getMessagingInstance();
  if (!msg) {
    console.warn('[FCM] Nu pot activa foreground messaging - messaging instance null');
    return;
  }
  
  console.log('[FCM] Activez handler pentru foreground messages...');
  foregroundListenerActive = true;
  
  onMessage(msg, (payload) => {
    console.log('[FCM] 📬 Primit mesaj în foreground:', payload);
    
    const notification = payload.notification;
    const title = notification?.title || 'Sistem Producție';
    const body = notification?.body || '';
    const link = payload.data?.url || payload.fcmOptions?.link || '/';
    
    // Vibrează pe mobil
    if ('vibrate' in navigator) {
      navigator.vibrate([200, 100, 200]);
    }
    
    // PE ANDROID PWA: new Notification() nu funcționează mereu
    // Folosim service worker pentru a afișa notificarea
    if ('serviceWorker' in navigator && Notification.permission === 'granted') {
      console.log('[FCM] 🔔 Folosesc service worker pentru notificare...');
      navigator.serviceWorker.ready.then(registration => {
        const options: NotificationOptions & { vibrate: number[] } = {
          body,
          icon: '/icon-192x192.png',
          badge: '/icon-192x192.png',
          data: { url: link },
          tag: 'fcm-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
          requireInteraction: false,
          vibrate: [200, 100, 200],
          silent: false
        };
        registration.showNotification(title, options).then(() => {
          console.log('[FCM] ✅ Notificare afișată prin service worker');
        }).catch(err => {
          console.error('[FCM] ❌ Eroare la afișare notificare:', err);
        });
      });
    } else if ('Notification' in window && Notification.permission === 'granted') {
      // Fallback pentru desktop
      console.log('[FCM] 🔔 Afișez notificare nativă (fallback)...');
      const notif = new Notification(title, {
        body,
        icon: '/icon-192x192.png',
        badge: '/icon-192x192.png',
        data: { url: link },
        tag: 'fcm-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
        requireInteraction: false,
        silent: false
      });
      
      notif.onclick = (e) => {
        e.preventDefault();
        console.log('[FCM] 👆 Click pe notificare, deschid:', link);
        window.focus();
        if (link && link !== '/') {
          window.location.href = link;
        }
        notif.close();
      };
      
      console.log('[FCM] ✅ Notificare afișată în foreground');
    } else {
      console.warn('[FCM] ⚠️ Nu pot afișa notificare - permisiune:', Notification.permission);
    }
  });
  
  console.log('[FCM] ✓ Foreground messaging activat');
}
