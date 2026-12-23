"use client";

import pb from "@/lib/pocketbase";

const VAPID_PUBLIC =
  typeof window !== "undefined"
    ? (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string)
    : "";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i)
    outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

/**
 * Înregistrează dispozitivul curent pentru Web Push și salvează abonamentul în PocketBase.
 * Apelată după ce utilizatorul a acordat permisiunea la notificări.
 * Returnează true dacă abonamentul a fost salvat (sau exista deja), false la eroare.
 */
export async function subscribeAndSavePush(): Promise<boolean> {
  if (typeof window === "undefined" || !VAPID_PUBLIC) return false;
  const user = pb.authStore.model as { id?: string } | null;
  if (!user?.id) return false;

  try {
    const reg = await navigator.serviceWorker.ready;
    const permission = Notification.permission;
    if (permission !== "granted") return false;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC),
      });
    }
    if (!sub) return false;

    const payload = sub.toJSON();
    const endpoint = payload.endpoint;
    const keys = payload.keys as { p256dh?: string; auth?: string } | undefined;
    if (!endpoint || !keys?.p256dh || !keys?.auth) return false;

    await pb.collection("push_subscriptions").create({
      user_id: user.id,
      endpoint,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
    });
    return true;
  } catch (e) {
    if (e && typeof e === "object" && "status" in e && e.status === 400) return true;
    console.warn("pushSubscribe failed", e instanceof Error ? e.message : String(e));
    return false;
  }
}
