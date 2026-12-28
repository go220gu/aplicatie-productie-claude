"use client";
import { useRef, useState } from 'react';
import { FileText, Trash2, UploadCloud } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { Avertizare, Buton, Card, oraRo } from '@/components/ui/Baza';

type Fisier = { id: string; collectionId: string; nume: string; fisier: string; marime: number; autor: string; created: string; expand?: { autor?: { nume_complet?: string; name?: string } } };
const LIMITA = 250 * 1048576, marime = (n: number) => n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
/** Fișierele stau pe serverul firmei, în aceeași copie de siguranță cu baza de date. */
export default function FisiereComanda({ comanda, blocat = false, noi = false }: { comanda: string; blocat?: boolean; noi?: boolean }) {
  const { user } = useAuth(), ref = useRef<HTMLInputElement>(null), [ocupat, setOcupat] = useState(''), [eroare, setEroare] = useState(''), [peste, setPeste] = useState(false);
  const { date, reincarca } = useDate(user ? () => pb.collection('fisiere_comanda').getFullList<Fisier>({ filter: pb.filter('comanda={:comanda}', { comanda }), sort: '-created', expand: 'autor', requestKey: null }) : null, ['fisiere_comanda'], comanda);
  const incarca = async (fisiere: File[]) => { setEroare(''); for (const f of fisiere) { if (f.size > LIMITA) { setEroare(`„${f.name}” depășește 250 MB. Păstrează-l în dosarul lucrării și scrie calea.`); continue; } setOcupat(f.name); try { await pb.collection('fisiere_comanda').create({ comanda, nume: f.name, marime: f.size, autor: user!.id, fisier: f }, { requestKey: null }); } catch { setEroare(`„${f.name}” nu a putut fi încărcat. Încearcă din nou.`); } } setOcupat(''); if (ref.current) ref.current.value = ''; void reincarca(); };
  const deschide = async (f: Fisier) => { const w = window.open('', '_blank'); try { const token = await pb.files.getToken({ requestKey: null }); if (w) { w.opener = null; w.location.href = pb.files.getURL(f, f.fisier, { token }); } } catch { w?.close(); setEroare('Fișierul nu a putut fi deschis.'); } };
  if (!date?.length && !noi) return null;
  return <Card titlu={noi ? 'Fișierele comenzii' : 'Fișiere încărcate înainte'} descriere={noi ? 'Se păstrează pe serverul firmei.' : 'Se păstrează pe serverul firmei. Cele noi se pun în dosarul comenzii.'} actiuni={noi && !blocat && <Buton mic icon={UploadCloud} ocupat={!!ocupat} onClick={() => ref.current?.click()}>Încarcă</Buton>}>
    <input ref={ref} type="file" multiple className="hidden" onChange={e => void incarca([...(e.target.files || [])])}/><Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare>
    <div onDragOver={e => { if (!blocat) { e.preventDefault(); setPeste(true); } }} onDragLeave={() => setPeste(false)} onDrop={e => { e.preventDefault(); setPeste(false); if (!blocat) void incarca([...e.dataTransfer.files]); }} className={`rounded-lg border border-dashed ${peste ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300'}`}>
      {ocupat ? <p role="status" className="px-4 py-3 text-sm text-slate-500">Se încarcă {ocupat}…</p> : !date?.length && <p className="px-4 py-6 text-center text-sm text-slate-500">{blocat ? 'Niciun fișier.' : 'Trage fișierele aici sau apasă Încarcă.'}</p>}
      {!!date?.length && <ul className="divide-y divide-slate-100">{date.map(f => <li key={f.id} className="flex items-center gap-3 px-3 py-2.5"><FileText size={18} className="shrink-0 text-slate-400"/><button type="button" className="min-w-0 flex-1 text-left" onClick={() => void deschide(f)}><span className="block truncate text-sm font-medium text-indigo-700 hover:underline">{f.nume}</span><span className="text-xs text-slate-500">{marime(f.marime)} · {f.expand?.autor?.nume_complet || f.expand?.autor?.name} · {oraRo(f.created)}</span></button>{!blocat && (f.autor === user?.id || (user?.roluri as string[])?.includes('admin')) && <button type="button" aria-label={`Șterge ${f.nume}`} className="p-1.5 text-slate-400 hover:text-red-700" onClick={() => { if (confirm(`Ștergi „${f.nume}”?`)) void pb.collection('fisiere_comanda').delete(f.id).then(reincarca).catch(() => setEroare('Fișierul nu a putut fi șters.')); }}><Trash2 size={16}/></button>}</li>)}</ul>}
    </div></Card>;
}
