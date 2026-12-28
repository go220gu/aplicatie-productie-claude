"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { useHydrated } from "@/hooks/useHydrated";
import { Locale, getTranslation } from "@/lib/translations";

const STORAGE_KEY = "app_locale";

type LanguageContextType = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
};

const LanguageContext = createContext<LanguageContextType>({
  locale: "ro",
  setLocale: () => {},
  t: (k) => k,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const mounted = useHydrated();
  const [preference, setLocaleState] = useState<Locale>(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "ro";
    } catch { return "ro"; }
  });
  const locale = mounted ? preference : "ro";

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* Session only. */ }
    document.documentElement.lang = next === "ro" ? "ro" : "en";
  };

  // Cine nu a ales o limbă o primește pe cea a firmei.
  useEffect(() => {
    try { if (localStorage.getItem(STORAGE_KEY)) return; } catch { return; }
    let viu = true;
    void fetch("/api/identitate").then(r => r.ok ? r.json() : null).then(d => {
      if (viu && d?.configurat && d.limba === "en" && !localStorage.getItem(STORAGE_KEY)) setLocaleState("en");
    }).catch(() => {});
    return () => { viu = false; };
  }, []);

  useEffect(() => {
    if (mounted) document.documentElement.lang = locale === "ro" ? "ro" : "en";
  }, [mounted, locale]);

  const t = (key: string) => getTranslation(locale, key);

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}
