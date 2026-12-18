"use client";

import { useNotificationCenter } from './NotificationCenterProvider';
import { useEffect, useRef } from "react";
import pb from "@/lib/pocketbase";
import { subscribeAndSavePush } from "@/lib/pushSubscribe";

const USE_ONESIGNAL = !!(typeof process !== "undefined" && process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID);

/** Când OneSignal e configurat, abonamentul e gestionat de OneSignalInit. Altfel înscriem în PocketBase (legacy). */
export default function PushSubscriptionManager() {
  const center = useNotificationCenter();
  const doneRef = useRef(false);

  useEffect(() => {
    if (!center.loaded || center.enabled || center.error || typeof Notification === 'undefined' || USE_ONESIGNAL || doneRef.current) return;
    const user = pb.authStore.model as { id?: string } | null;
    if (!user?.id) return;
    if (Notification.permission === "denied") return;

    let cancelled = false;
    (async () => {
      if (Notification.permission === "default") return;
      const ok = await subscribeAndSavePush();
      if (!cancelled) doneRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [center.loaded, center.enabled, center.error]);

  return null;
}
