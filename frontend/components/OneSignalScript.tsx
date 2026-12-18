"use client";

import Script from "next/script";

const APP_ID = (process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID as string)?.trim();

/** Încarcă SDK-ul OneSignal din prima, ca la click pe „Permite notificări” să fie gata. */
export default function OneSignalScript() {
  if (!APP_ID) return null;
  return (
    <Script
      src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"
      strategy="afterInteractive"
    />
  );
}
