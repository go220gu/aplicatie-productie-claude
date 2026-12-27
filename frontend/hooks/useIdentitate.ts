"use client";
import { useEffect, useState } from 'react';

export type Identitate = { firma: string; sigla: string | null; configurat: boolean };
let comun: Promise<Identitate | null> | null = null;
export function useIdentitate() {
  const [v, setV] = useState<Identitate | null>(null);
  useEffect(() => { let viu = true; comun ??= fetch('/api/identitate').then(r => r.ok ? r.json() : null).catch(() => null); void comun.then(x => { if (viu) setV(x); if (!x) comun = null; }); return () => { viu = false; }; }, []);
  return v;
}
