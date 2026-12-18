"use client";

import { useEffect, useRef } from "react";
import pb from "@/lib/pocketbase";

const APP_ID = typeof window !== "undefined" ? (process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID as string)?.trim() : "";

declare global {
  interface Window {
    OneSignalDeferred?: Array<(OneSignal: any) => void | Promise<void>>;
    OneSignal?: any;
  }
}

/** Inițializează OneSignal și leagă userul curent (external_id) pentru push. */
export default function OneSignalInit() {
  const initedRef = useRef(false);

  useEffect(() => {
    if (!APP_ID || typeof window === "undefined") return;

    const user = pb.authStore.model as { id?: string } | null;
    const userId = user?.id;

    const initAndLogin = async () => {
      if (initedRef.current && userId) {
        try {
          if (window.OneSignal?.User?.login) {
            await window.OneSignal.User.login(userId);
          }
        } catch (_) {}
        return;
      }

      if (window.OneSignal?.initialized) {
        if (userId && window.OneSignal?.User?.login) {
          await window.OneSignal.User.login(userId);
          initedRef.current = true;
        }
        return;
      }

      const runInit = async (OneSignal: any) => {
        await OneSignal.init({
          appId: APP_ID,
          allowLocalhostAsSecureOrigin: window.location?.hostname === "localhost" || window.location?.hostname === "127.0.0.1",
          serviceWorkerParam: { scope: "/" },
        });
        if (userId && OneSignal.User?.login) {
          await OneSignal.User.login(userId);
          if (Notification.permission === "granted") {
            await new Promise((r) => setTimeout(r, 500));
            await OneSignal.User.login(userId);
          }
        }
        initedRef.current = true;
      };

      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(runInit);
      const alreadyHasScript = typeof document !== "undefined" && document.querySelector('script[src*="OneSignalSDK.page"]');
      if (!alreadyHasScript) {
        const script = document.createElement("script");
        script.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
        script.defer = true;
        document.head.appendChild(script);
      }
    };

    initAndLogin();
  }, [pb.authStore.model?.id]);

  useEffect(() => {
    if (!APP_ID || !pb.authStore.model?.id) return;
    const unsubscribe = pb.authStore.onChange(() => {
      initedRef.current = false;
      const uid = (pb.authStore.model as { id?: string } | null)?.id;
      if (uid && window.OneSignal?.User?.login) {
        window.OneSignal.User.login(uid).catch(() => {});
      }
    });
    return () => unsubscribe();
  }, []);

  return null;
}
