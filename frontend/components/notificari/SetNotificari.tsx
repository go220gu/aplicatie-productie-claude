"use client";
import { BellRing, ListChecks, Sparkles } from 'lucide-react';
import type { Liniste } from '@/lib/notificationCenter';
import type { SetNotificari } from '@/lib/notificationDefaults';
import { CardAlegere } from '@/components/instalare/comun';
import { Comutator, Intrare } from '@/components/ui/Baza';

export const SETURI: { id: SetNotificari; nume: string; text: string; icon: typeof Sparkles }[] = [
  { id: 'recomandat', nume: 'Recomandat', text: 'Fiecare află ce are de făcut și ce s-a schimbat la lucrările lui, plus un rezumat dimineața.', icon: Sparkles },
  { id: 'esential', nume: 'Numai esențialul', text: 'Cereri noi, întrebări, BT-uri, termene, urgențe și probleme.', icon: BellRing },
  { id: 'toate', nume: 'Toate', text: 'Tot ce știe aplicația să anunțe, inclusiv fiecare pornire și oprire din producție.', icon: ListChecks },
];
export function OreLiniste({ valoare, onSchimba }: { valoare: Liniste; onSchimba: (v: Liniste) => void }) {
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-slate-700"><span className="flex items-center gap-2"><Comutator eticheta="Ore de liniște" pornit={valoare.activa} onSchimba={activa => onSchimba({ ...valoare, activa })}/><span className="font-semibold">Ore de liniște</span></span>
    {valoare.activa && <><span className="flex items-center gap-2">de la<Intrare type="time" aria-label="Începutul liniștii" className="!w-32 !py-1" value={valoare.de} onChange={e => e.target.value && onSchimba({ ...valoare, de: e.target.value })}/>până la<Intrare type="time" aria-label="Sfârșitul liniștii" className="!w-32 !py-1" value={valoare.pana} onChange={e => e.target.value && onSchimba({ ...valoare, pana: e.target.value })}/></span><label className="flex items-center gap-2"><input type="checkbox" checked={valoare.weekend} onChange={e => onSchimba({ ...valoare, weekend: e.target.checked })}/>și sâmbăta și duminica</label></>}
    <span className="w-full text-xs text-slate-500">Telefonul sună abia după liniște. În aplicație mesajul apare imediat, iar regulile urgente trec oricând.</span></div>;
}
export function PasNotificari({ set, onSet, liniste, onLiniste }: { set: SetNotificari | ''; onSet: (v: SetNotificari) => void; liniste: Liniste; onLiniste: (v: Liniste) => void }) {
  return <><h1 className="text-xl font-bold">Ce anunță aplicația</h1><p className="mb-6 mt-1 text-sm text-slate-500">Regulile sunt gata făcute. Pe fiecare o oprești, o schimbi sau adaugi altele oricând, din Administrare → Notificări.</p>
    <div role="radiogroup" aria-label="Setul de notificări" className="space-y-3">{SETURI.map(({ id, nume, text, icon: I }) => <CardAlegere key={id} ales={set === id} onAlege={() => onSet(id)} icon={<I size={18}/>} titlu={nume} text={text}/>)}</div>
    <div className="mt-6 rounded-xl border border-slate-200 p-4"><OreLiniste valoare={liniste} onSchimba={onLiniste}/></div>
    <p className="mt-4 text-sm text-slate-500">În aplicație notificările merg și fără internet. Pe telefon, cu aplicația închisă, au nevoie de internet și de adresa https; fiecare coleg le pornește o singură dată, din clopoțel.</p></>;
}
