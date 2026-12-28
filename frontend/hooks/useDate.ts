"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbase';
import { mesajEroare } from '@/lib/apel';

/** Citește date și le ține la zi când un coleg modifică una dintre colecțiile urmărite. */
export function useDate<T>(citeste: (() => Promise<T>) | null, colectii: string[], cheie = '', repeta = 0) {
  const [stare, setStare] = useState<{ cheie: string; date: T | null; eroare: string; incarcat: boolean }>({ cheie, date: null, eroare: '', incarcat: false });
  const f = useRef(citeste), numar = useRef(0); useEffect(() => { f.current = citeste; });
  const activ = !!citeste, urmarite = colectii.join(',');
  const reincarca = useCallback(async () => {
    if (!f.current) return; const n = ++numar.current;
    try { const date = await f.current(); if (n === numar.current) setStare({ cheie, date, eroare: '', incarcat: true }); }
    catch (e) { const cod = (e as { status?: number }).status; if (n === numar.current) setStare(s => ({ cheie, date: s.cheie === cheie ? s.date : null, eroare: cod === 404 ? 'Înregistrarea nu există sau nu ai acces la ea.' : cod === 0 ? 'Serverul nu răspunde. Verifică legătura la rețea.' : mesajEroare(e), incarcat: true })); }
  }, [cheie]);
  useEffect(() => {
    if (!activ) return; let viu = true, t: ReturnType<typeof setTimeout> | undefined; const opriri: (() => void)[] = [], generatie = numar;
    void Promise.resolve().then(reincarca);
    const curand = () => { clearTimeout(t); t = setTimeout(() => void reincarca(), 250); };
    for (const c of urmarite ? urmarite.split(',') : []) pb.collection(c).subscribe('*', curand).then(o => { if (viu) opriri.push(o); else o(); }).catch(() => {});
    window.addEventListener('focus', curand);
    // Unele schimbări nu vin prin legătura directă (recepții, setări, rețea întreruptă); cât timp pagina se vede, datele se recitesc la `repeta` ms.
    const ceas = repeta ? setInterval(() => { if (!document.hidden) void reincarca(); }, repeta) : undefined;
    return () => { viu = false; clearTimeout(t); clearInterval(ceas); generatie.current++; opriri.forEach(o => o()); window.removeEventListener('focus', curand); };
  }, [activ, reincarca, urmarite, repeta]);
  return { ...(stare.cheie === cheie ? stare : { cheie, date: null, eroare: '', incarcat: false }), reincarca };
}
