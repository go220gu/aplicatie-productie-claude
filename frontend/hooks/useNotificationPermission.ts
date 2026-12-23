"use client";

import { useSyncExternalStore } from "react";

const changed = "app:notification-permission";
function subscribe(refresh: () => void) {
  window.addEventListener(changed, refresh);
  window.addEventListener("focus", refresh);
  return () => {
    window.removeEventListener(changed, refresh);
    window.removeEventListener("focus", refresh);
  };
}

const fallback = (): NotificationPermission => "default";
const read = () => "Notification" in window ? Notification.permission : fallback();

export function useNotificationPermission() {
  return useSyncExternalStore(subscribe, read, fallback);
}

export function refreshNotificationPermission() {
  window.dispatchEvent(new Event(changed));
}
