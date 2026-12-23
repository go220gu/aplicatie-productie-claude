"use client";

import { useEffect, useRef } from "react";
import pb from "@/lib/pocketbase";

const APP_ID = typeof window !== "undefined" ? (process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID as string)?.trim() : "";

interface PushSdk {
  initialized?: boolean;
  init(options: { appId: string; allowLocalhostAsSecureOrigin: boolean; serviceWorkerParam: { scope: string } }): Promise<void>;
  User?: { login?: (id: string) => Promise<void> };
}

declare global {
  interface Window {
    OneSignalDeferred?: Array<(OneSignal: PushSdk) => void | Promise<void>>;
    OneSignal?: PushSdk;
  }
}

/** Inițializează OneSignal și leagă userul curent (external_id) pentru push. */
export default function OneSignalInit() {
  const initedRef = useRef(false);

  useEffect(() => {
    if (!APP_ID || typeof window === "undefined") return;

    let active = true;
    const userId = pb.authStore.model?.id;

    const initAndLogin = async () => {
      if (initedRef.current && userId) {
        try {
          if (window.OneSignal?.User?.login) {
            await window.OneSignal.User.login(userId);
          }
        } catch {}
        return;
      }

      if (window.OneSignal?.initialized) {
        if (userId && window.OneSignal?.User?.login) {
          await window.OneSignal.User.login(userId);
          initedRef.current = true;
        }
        return;
      }

      const runInit = async (OneSignal: PushSdk) => {
        if (!active) return;
        await OneSignal.init({
          appId: APP_ID,
          allowLocalhostAsSecureOrigin: window.location?.hostname === "localhost" || window.location?.hostname === "127.0.0.1",
          serviceWorkerParam: { scope: "/" },
        });
        const currentId = pb.authStore.model?.id;
        if (active && currentId && OneSignal.User?.login) {
          await OneSignal.User.login(currentId);
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            await new Promise((r) => setTimeout(r, 500));
            if (active && currentId === pb.authStore.model?.id) await OneSignal.User.login(currentId);
          }
        }
        initedRef.current = true;
      };

      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(sdk => runInit(sdk).catch(() => { initedRef.current = false; }));
      const alreadyHasScript = typeof document !== "undefined" && document.querySelector('script[src*="OneSignalSDK.page"]');
      if (!alreadyHasScript) {
        const script = document.createElement("script");
        script.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
        script.defer = true;
        document.head.appendChild(script);
      }
    };

    void initAndLogin().catch(() => { initedRef.current = false; });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!APP_ID) return;
    const unsubscribe = pb.authStore.onChange(() => {
      initedRef.current = false;
      const uid = pb.authStore.model?.id;
      if (uid && window.OneSignal?.User?.login) {
        window.OneSignal.User.login(uid).catch(() => {});
      }
    });
    return () => unsubscribe();
  }, []);

  return null;
}
