"use client";
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { mesajEroare } from '@/lib/apel';
import type { CampCampanie, Locatie } from '@/lib/campanii/tipuri';
import { Avertizare, Buton, Dialog, Intrare } from '@/components/ui/Baza';
import type { Scrie } from './Lucrari';

/** Informațiile pe care firma le adaugă la locații, pe lângă cele obișnuite. */
export default function Campuri({ campuri, locatii, scrie, onInchide }: { campuri: CampCampanie[]; locatii: readonly Locatie[]; scrie: Scrie; onInchide: () => void }) {
  const [nou, setNou] = useState(''), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false), fa = async (a: string, corp: object) => { setOcupat(true); setEroare(''); try { await scrie(a, corp); return true; } catch (e) { setEroare(mesajEroare(e)); return false; } finally { setOcupat(false); } }, adauga = async (e: React.FormEvent) => { e.preventDefault(); if (nou.trim() && await fa('camp', { nume_noi: [nou] })) setNou(''); };
  return <Dialog titlu="Câmpuri proprii" descriere="Informații în plus la fiecare locație, de exemplu numărul magazinului. Se completează din Excel sau în fereastra locației." onInchide={onInchide} actiuni={<Buton onClick={onInchide}>Închide</Buton>}><Avertizare ton="red">{eroare}</Avertizare>
    {campuri.length > 0 && <ul className="mb-4 divide-y divide-slate-100">{campuri.map(c => { const n = locatii.filter(l => l.extra[c.id]).length; return <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"><Intrare aria-label="Numele câmpului" defaultValue={c.nume} key={c.nume} maxLength={60} className="min-w-40 flex-1" onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={e => { const t = e.target, v = t.value.trim(); if (!v) t.value = c.nume; else if (v !== c.nume) void fa('camp', { id: c.id, nume: v }).then(ok => { if (!ok) t.value = c.nume; }); }}/><label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-indigo-600" checked={c.client} disabled={ocupat} onChange={e => void fa('camp', { id: c.id, client: e.target.checked })}/>Se vede și de client</label><span className="text-xs text-slate-500">{n === 1 ? 'la o locație' : `la ${n} locații`}</span><button type="button" aria-label={`Șterge câmpul ${c.nume}`} disabled={ocupat} onClick={() => { if (!n || confirm(`Ștergi câmpul „${c.nume}” de la toate locațiile?`)) void fa('sterge-camp', { id: c.id }); }} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 size={16}/></button></li>; })}</ul>}
    <form onSubmit={adauga} className="flex gap-2"><Intrare aria-label="Numele câmpului nou" value={nou} maxLength={60} onChange={e => setNou(e.target.value)} placeholder="Număr magazin"/><Buton type="submit" icon={Plus} ocupat={ocupat} disabled={!nou.trim()}>Adaugă</Buton></form></Dialog>;
}
