/**
 * Firebase Admin (server-only). Credențiale din env sau din fișier.
 * Opțiuni: FIREBASE_SERVICE_ACCOUNT_JSON (string JSON) sau FIREBASE_SERVICE_ACCOUNT_PATH (cale la fișier .json).
 */
import type { App } from 'firebase-admin/app';
import type { Firestore } from 'firebase-admin/firestore';
import type { Messaging } from 'firebase-admin/messaging';
import { readFileSync } from 'fs';
import { join } from 'path';

let app: App | null = null;
let firestore: Firestore | null = null;
let messaging: Messaging | null = null;

function getServiceAccount(): Record<string, string> | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (raw && typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed.project_id) return parsed;
    } catch (_) {}
  }
  const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (path && typeof path === 'string') {
    const cwd = process.cwd();
    const candidates = path.startsWith('/') ? [path] : [join(cwd, path), join(cwd, 'frontend', path)];
    for (const fullPath of candidates) {
      try {
        const content = readFileSync(fullPath, 'utf8');
        const parsed = JSON.parse(content) as Record<string, string>;
        if (parsed.project_id) return parsed;
      } catch (_) {}
    }
  }
  return null;
}

export function getFirebaseAdmin(): {
  app: App;
  firestore: Firestore;
  messaging: Messaging;
} | null {
  if (app && firestore && messaging) return { app, firestore, messaging };
  const cred = getServiceAccount();
  if (!cred) return null;
  try {
    const admin = require('firebase-admin');
    if (!admin.apps?.length) {
      admin.initializeApp({ credential: admin.credential.cert(cred) });
    }
    app = admin.app();
    firestore = admin.firestore();
    messaging = admin.messaging();
    return { app, firestore, messaging };
  } catch (e) {
    console.warn('Firebase Admin init failed', (e as Error)?.message);
    return null;
  }
}

export const FCM_COLLECTION = 'fcm_tokens';
