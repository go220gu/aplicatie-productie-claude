"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbase';

type Raspuns = { numar: string; libere: string[] };
/** Numărul rezervat cât timp formularul este deschis. Se prelungește singur și se eliberează la ieșire; după salvare nu mai este nimic de eliberat. */
export function useSerie(tip: 'comenzi' | 'cereri', activ = true) {
  const [cheie] = useState(() => `f-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`), [stare, setStare] = useState<Raspuns & { eroare?: string }>({ numar: '', libere: [] }), rand = useRef<Promise<unknown>>(Promise.resolve());
  const cere = useCallback((actiune: string, corp: object = {}) => { const p = rand.current.then(() => pb.send<Raspuns>(`/api/craftelis/serii/${tip}/${actiune}`, { method: 'POST', body: { cheie, ...corp }, requestKey: null, keepalive: true })); rand.current = p.catch(() => {}); return p; }, [tip, cheie]);
  useEffect(() => {
    if (!activ) return; let viu = true;
    const ia = () => cere('rezerva').then(r => { if (viu) setStare(v => ({ numar: r.numar, libere: v.numar === r.numar ? v.libere : r.libere })); }).catch(() => { if (viu) setStare(v => ({ ...v, eroare: 'Numărul se atribuie la salvare.' })); });
    void ia(); const t = setInterval(ia, 5 * 60000), pleaca = () => void cere('renunta').catch(() => {});
    window.addEventListener('pagehide', pleaca); return () => { viu = false; clearInterval(t); window.removeEventListener('pagehide', pleaca); pleaca(); };
  }, [activ, cere]);
  const alege = async (numar: string) => { try { const r = await cere('alege', { numar }); setStare({ numar: r.numar, libere: [] }); } catch (e) { setStare(v => ({ ...v, libere: v.libere.filter(x => x !== numar), eroare: (e as { response?: { message?: string } }).response?.message || 'Numărul nu mai este liber.' })); } };
  return { cheie, ...stare, alege, pastreaza: () => setStare(v => ({ ...v, libere: [] })) };
}
