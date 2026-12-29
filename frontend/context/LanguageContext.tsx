"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { activeaza } from "@/lib/limba/motor";
import { potrivesteDate } from "@/lib/limba/date";
import { Locale, getTranslation } from "@/lib/translations";

const STORAGE_KEY = "app_locale";

type LanguageContextType = {
  locale: Locale;
  setLocale: (locale: Locale, peLoc?: boolean) => void;
  t: (key: string) => string;
};

const LanguageContext = createContext<LanguageContextType>({
  locale: "ro",
  setLocale: () => {},
  t: (k) => k,
});

const citeste = (): Locale | null => { try { const v = localStorage.getItem(STORAGE_KEY); return v === "en" || v === "ro" ? v : null; } catch { return null; } };
const tineMinte = (l: Locale) => { try { localStorage.setItem(STORAGE_KEY, l); } catch { /* Numai pentru pagina deschisă. */ } };
/** Pornește sau oprește dicționarul englezesc. Fișierul se descarcă numai când este nevoie de el. */
async function aplica(l: Locale) { activeaza(l === "en" ? (await import("@/lib/limba/en.json")).default as Record<string, string> : null); potrivesteDate(l); document.documentElement.lang = l; }

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  // Până se știe limba nu se desenează nimic: pagina nu apare întâi în română și apoi în engleză.
  const [locale, setLocaleState] = useState<Locale | null>(null);
  useEffect(() => {
    let viu = true; const pune = (l: Locale) => aplica(l).catch(() => { l = "ro"; }).then(() => { if (viu) setLocaleState(l); });
    const ales = citeste(); if (ales) { void pune(ales); return () => { viu = false; }; }
    // Cine nu a ales o limbă o primește pe cea a firmei.
    void fetch("/api/identitate", { signal: AbortSignal.timeout?.(4000) }).then(r => r.ok ? r.json() : null).then(d => pune(d?.configurat && d.limba === "en" ? "en" : "ro")).catch(() => pune("ro"));
    return () => { viu = false; };
  }, []);

  /** Schimbarea limbii reia pagina, ca toate textele să fie refăcute; „peLoc” păstrează ce este completat (inițializarea). */
  const setLocale = (next: Locale, peLoc = false) => {
    if (next === locale) return; tineMinte(next);
    if (peLoc) void aplica(next).then(() => setLocaleState(next)); else location.reload();
  };
  if (!locale) return null;
  const t = (key: string) => getTranslation(locale, key);
  return <LanguageContext.Provider value={{ locale, setLocale, t }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}
