"use client";
import { useEffect, useState } from 'react';
import { Map as Harta, Upload } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { apel, mesajEroare } from '@/lib/apel';
import { Avertizare, Card, Eticheta } from '@/components/ui/Baza';
type Stare = { instalata: boolean; versiune: string; marime: number };
/** Harta României se încarcă o singură dată; apoi hărțile, căutarea și traseele merg fără internet. */
export default function HartaInstalata() {
  const [s, setS] = useState<Stare | null>(null), [eroare, setEroare] = useState(''), [progres, setProgres] = useState<number | null>(null);
  useEffect(() => { apel<Stare>('/__kit/harta').then(setS).catch(e => setEroare(mesajEroare(e))); }, []);
  // Fișierul are câteva sute de MB; XMLHttpRequest arată cât s-a trimis.
  const incarca = (f: File) => { setEroare(''); setProgres(0); const x = new XMLHttpRequest(); x.open('POST', '/__kit/harta'); x.setRequestHeader('Authorization', `Bearer ${pb.authStore.token}`); x.setRequestHeader('Content-Type', 'application/octet-stream'); x.upload.onprogress = e => setProgres(e.lengthComputable ? Math.round(e.loaded / e.total * 100) : 0); x.onerror = () => { setEroare('Încărcarea s-a întrerupt.'); setProgres(null); }; x.onload = () => { setProgres(null); let d: Stare & { error?: string } | null = null; try { d = JSON.parse(x.responseText); } catch { /* răspuns gol */ } if (x.status < 300 && d) setS(d); else setEroare(d?.error || 'Harta nu a putut fi instalată.'); }; x.send(f); };
  return <Card titlu="Harta României" descriere="Hărți, căutare de străzi și trasee, fără internet." actiuni={s && <Eticheta ton={s.instalata ? 'green' : 'amber'} punct>{s.instalata ? `Instalată · ${s.versiune}` : 'Neinstalată'}</Eticheta>}><Avertizare ton="red">{eroare}</Avertizare>
    {s && !s.instalata && progres === null && <p className="mb-3 flex gap-2 text-sm text-slate-600"><Harta size={17} className="mt-0.5 shrink-0 text-slate-400"/>Alege fișierul „Craftelis-harta-Romania”, livrat separat de aplicație. Se încarcă o singură dată.</p>}
    {progres !== null ? <div role="status" className="text-sm text-slate-600"><div className="mb-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-indigo-600 transition-[width]" style={{ width: `${progres}%` }}/></div>{progres < 100 ? `Se încarcă: ${progres}%` : 'Se despachetează. Mai durează puțin.'}</div>
      : s && <label className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-[0.625rem] border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 focus-within:ring-2 focus-within:ring-indigo-500 hover:bg-slate-50"><Upload size={16}/>{s.instalata ? 'Înlocuiește harta' : 'Alege fișierul hărții'}<input type="file" accept=".harta" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) incarca(f); }}/></label>}
    {s?.instalata && <p className="mt-3 text-xs text-slate-500">Date © contribuitorii OpenStreetMap și Overture Maps Foundation, sub licența ODbL.</p>}</Card>;
}
