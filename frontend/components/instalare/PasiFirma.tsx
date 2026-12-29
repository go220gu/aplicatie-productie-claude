"use client";
import { useState } from 'react';
import { Check, Languages, Plus, X } from 'lucide-react';
import { MODULE } from '@/lib/module';
import { TIPOLOGII } from '@/lib/comercial';
import { compune, desface, exempluSerie, type Serie, type Serii, type TipSerie } from '@/lib/serii';
import { Alegere, Avertizare, Buton, Camp, Intrare, Text } from '@/components/ui/Baza';
import type { ContBancar } from '@/lib/firma';
import ConturiBancare from './ConturiBancare';
import { CardAlegere } from './comun';

/** Pașii comuni primei porniri și reluării din Administrare. Fiecare primește valoarea și anunță schimbarea; salvarea o face pagina. */
export type Limba = 'ro' | 'en';
export type DateFirma = Record<string, string>;
export type Valori = { tva: string; curs: string; moneda: string };
export const comuta = (l: string[], v: string) => l.includes(v) ? l.filter(x => x !== v) : [...l, v];
const Titlu = ({ titlu, text }: { titlu: string; text: React.ReactNode }) => <><h1 className="text-xl font-bold">{titlu}</h1><p className="mb-6 mt-1 text-sm text-slate-500">{text}</p></>;

export function PasLimba({ valoare, onSchimba }: { valoare: Limba; onSchimba: (l: Limba) => void }) {
  return <><Titlu titlu="Limba aplicației / App language" text="Fiecare coleg o poate schimba și numai pentru el. / Each user can change it later for themselves."/>
    <div role="radiogroup" aria-label="Limba" className="grid gap-2.5 sm:grid-cols-2"><CardAlegere ales={valoare === 'ro'} onAlege={() => onSchimba('ro')} icon={<Languages size={18}/>} titlu="Română" text="Toată aplicația este în română."/><CardAlegere ales={valoare === 'en'} onAlege={() => onSchimba('en')} icon={<Languages size={18}/>} titlu="English" text="Menus are translated. The remaining pages are still in Romanian and will follow in an update."/></div></>;
}

export function PasDateFirma({ firma, onSchimba, sigla, onSigla }: { firma: DateFirma; onSchimba: (f: DateFirma) => void; sigla?: string; onSigla: (f: File | null) => void }) {
  const [conturi, setConturi] = useState<ContBancar[]>(() => { try { return JSON.parse(firma.conturi || '[]'); } catch { return []; } });
  const c = (k: string) => ({ value: firma[k] || '', onChange: (e: { target: { value: string } }) => onSchimba({ ...firma, [k]: e.target.value }) });
  return <><Titlu titlu="Datele firmei" text="Apar pe oferte și pe avize. Obligatoriu este numai numele; restul se poate completa mai târziu."/><div className="grid gap-4 sm:grid-cols-2"><Camp nume="Numele firmei" obligatoriu className="sm:col-span-2"><Intrare autoFocus {...c('nume')}/></Camp><Camp nume="CUI"><Intrare {...c('cui')}/></Camp><Camp nume="Registrul Comerțului"><Intrare {...c('reg_com')}/></Camp><Camp nume="Adresa" className="sm:col-span-2"><Intrare {...c('adresa')}/></Camp><Camp nume="Telefon"><Intrare {...c('telefon')}/></Camp><Camp nume="E-mail"><Intrare type="email" {...c('email')}/></Camp><div className="sm:col-span-2"><ConturiBancare conturi={conturi} onSchimba={l => { setConturi(l); onSchimba({ ...firma, conturi: JSON.stringify(l) }); }}/></div><Camp nume="Sigla" ajutor={`PNG, JPG sau SVG, cel mult 2 MB${sigla ? '. Alege un fișier numai ca să o înlocuiești pe cea de acum.' : ''}`} className="sm:col-span-2"><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="text-sm" onChange={e => onSigla(e.target.files?.[0] || null)}/></Camp></div></>;
}

export function PasModule({ module, onSchimba }: { module: string[]; onSchimba: (m: string[]) => void }) {
  return <><Titlu titlu="Ce folosiți" text="Ce nu alegi dispare din meniu. Poți schimba oricând, fără să pierzi date."/><div className="grid gap-2.5 sm:grid-cols-2">{MODULE.map(m => { const fix = 'obligatoriu' in m; return <label key={m.id} className={`flex cursor-pointer gap-3 rounded-xl border p-3.5 ${module.includes(m.id) ? 'border-indigo-300 bg-indigo-50/60' : 'border-slate-200'}`}><input type="checkbox" className="mt-0.5" disabled={fix} checked={fix || module.includes(m.id)} onChange={() => onSchimba(comuta(module, m.id))}/><span><span className="block text-sm font-semibold">{m.nume}</span><span className="mt-0.5 block text-xs text-slate-500">{m.descriere}</span></span></label>; })}</div></>;
}

function Etichete({ propuse, alese, fixe = [], onSchimba, nou: eticheta }: { propuse: string[]; alese: string[]; fixe?: string[]; onSchimba: (v: string[]) => void; nou: string }) {
  const [nou, setNou] = useState(''), toate = [...new Set([...propuse, ...alese])], simplu = (s: string) => s.trim().toLocaleLowerCase('ro');
  const adauga = () => { const v = nou.trim(); if (!v) return; const e = toate.find(x => simplu(x) === simplu(v)) || v; if (!alese.includes(e)) onSchimba([...alese, e]); setNou(''); };
  return <><div className="flex flex-wrap gap-2">{toate.map(d => { const da = alese.includes(d), fix = fixe.includes(d); return <button key={d} type="button" aria-pressed={da} disabled={fix} onClick={() => onSchimba(comuta(alese, d))} className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-sm ${da ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-300 text-slate-600'}`}>{da ? <Check size={14}/> : <Plus size={14}/>}{d}{da && !fix && !propuse.includes(d) && <X size={13}/>}</button>; })}</div>
    <div className="mt-3 flex max-w-sm gap-2"><Intrare aria-label={eticheta} placeholder={eticheta} maxLength={60} value={nou} onChange={e => setNou(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adauga(); } }}/><Buton onClick={adauga}>Adaugă</Buton></div></>;
}

const DEPARTAMENTE = ['Print', 'Cutter', 'CNC', 'Laser', 'Asamblare', 'Confecții metalice', 'Electric', 'Vopsitorie', 'Colantare', 'Ambalare', 'Montaj'];
export function PasDepartamente({ dep, onDep, fixe = [], valori, onValori, conditii, onConditii }: { dep: string[]; onDep: (v: string[]) => void; fixe?: string[]; valori: Valori; onValori: (v: Valori) => void; conditii: string; onConditii: (v: string) => void }) {
  return <><Titlu titlu="Departamente și valori comerciale" text={<>Departamentele devin coloanele din calendar și listele din Mod Operator.{!!fixe.length && ' Cele existente se redenumesc sau se opresc din Administrare, Etichete și departamente.'}</>}/><Etichete propuse={DEPARTAMENTE} alese={dep} fixe={fixe} onSchimba={onDep} nou="Alt departament"/>
    <div className="mt-7 grid gap-4 sm:grid-cols-3"><Camp nume="Cota TVA %"><Intrare inputMode="decimal" value={valori.tva} onChange={e => onValori({ ...valori, tva: e.target.value })}/></Camp><Camp nume="Moneda ofertelor"><Alegere value={valori.moneda} onChange={e => onValori({ ...valori, moneda: e.target.value })}><option value="RON">Lei</option><option value="EUR">Euro</option></Alegere></Camp><Camp nume="Curs EUR/RON" ajutor="Se folosește când nu există internet."><Intrare inputMode="decimal" placeholder="opțional" value={valori.curs} onChange={e => onValori({ ...valori, curs: e.target.value })}/></Camp></div><Camp nume="Condiții standard pe ofertă" className="mt-4"><Text placeholder="Termen de execuție, plată, garanție" value={conditii} onChange={e => onConditii(e.target.value)}/></Camp></>;
}

const EXEMPLE: [string, Omit<Serie, 'start'>][] = [['00001', { model: '{NR}', cifre: 5 }], ['FFP0001', { model: 'FFP{NR}', cifre: 4 }], ['AN_00001', { model: '{AN}_{NR}', cifre: 5 }], ['CMD-AN-0001', { model: 'CMD-{AN}-{NR}', cifre: 4 }]];
const TIPURI: [TipSerie, string, string][] = [['comenzi', 'Comenzi', 'Fiecare comandă primește singură următorul număr.'], ['cereri', 'Cereri', 'Numărul cererii este separat de cel al comenzii.'], ['avize', 'Avize de însoțire', 'Avizele nu refolosesc numere, nici după anulare.']];
export function PasSerii({ serii, onSchimba, existente = false }: { serii: Serii; onSchimba: (s: Serii) => void; existente?: boolean }) {
  const an = String(new Date().getFullYear());
  return <><Titlu titlu="Cum se numerotează documentele" text="Alege un exemplu, apoi schimbă-l după nevoie. Numerele se dau în ordine, fără să le scrie nimeni."/>{existente && <Avertizare ton="blue">Schimbarea se aplică numai documentelor noi. Dacă formatul a mai fost folosit, numerotarea continuă după ultimul număr.</Avertizare>}
    <div className="space-y-4">{TIPURI.map(([t, nume, text]) => { const s = serii[t], p = desface(s.model), pune = (x: Partial<Serie>) => onSchimba({ ...serii, [t]: { ...s, ...x } }), parte = (x: Partial<typeof p>) => pune({ model: compune({ ...p, ...x }) }); return <fieldset key={t} className="rounded-xl border border-slate-200 p-4"><legend className="px-1 text-sm font-semibold">{nume}</legend>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">{text}</p><p className="text-sm text-slate-500">Va arăta așa: <b data-exemplu={t} className="rounded-md bg-indigo-50 px-2 py-1 font-mono text-base text-indigo-700">{exempluSerie(s)}</b></p></div>
      {t === 'comenzi' && <div className="mb-4 flex flex-wrap gap-2">{EXEMPLE.map(([n, x]) => <button key={n} type="button" aria-pressed={x.model === s.model && x.cifre === s.cifre} onClick={() => pune(x)} className={`border px-3 py-1.5 font-mono text-sm ${x.model === s.model && x.cifre === s.cifre ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-300 text-slate-600'}`}>{n.replace('AN', an)}</button>)}</div>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><Camp nume="Text în față"><Intrare className="font-mono" maxLength={20} placeholder="fără" value={p.inainte} onChange={e => parte({ inainte: e.target.value })}/></Camp>
        <Camp nume="Anul"><Alegere value={p.cuAn ? p.dupa || 'lipit' : ''} onChange={e => parte({ cuAn: !!e.target.value, dupa: e.target.value === 'lipit' ? '' : e.target.value })}><option value="">Fără an</option>{[...new Set(['_', '-', '.', ...(p.cuAn && p.dupa ? [p.dupa] : [])])].map(x => <option key={x} value={x}>{an}{x}</option>)}{p.cuAn && !p.dupa && <option value="lipit">{an}</option>}</Alegere></Camp>
        <Camp nume="Câte cifre"><Alegere value={s.cifre} onChange={e => pune({ cifre: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{'1'.padStart(n, '0')}</option>)}</Alegere></Camp>
        <Camp nume="Începe de la"><Intrare inputMode="numeric" value={s.start || ''} onChange={e => pune({ start: Number(e.target.value.replace(/\D/g, '').slice(0, 9)) })}/></Camp></div>
      {p.cuAn && <p className="mt-3 text-xs text-slate-500">La 1 ianuarie numerotarea o ia de la început, cu anul nou.</p>}</fieldset>; })}</div>
    <p className="mt-4 text-xs text-slate-500">Cât timp un coleg completează un formular, numărul îi este rezervat. Dacă renunță sau comanda este anulată ori ștearsă, următorul coleg este întrebat dacă folosește numărul rămas liber.</p></>;
}

export function PasTipologii({ alese, onSchimba }: { alese: string[]; onSchimba: (v: string[]) => void }) {
  return <><Titlu titlu="Ce fel de lucrări vă cer clienții" text="Din lista aceasta se alege tipologia unei cereri. Bifează exemplele potrivite și adaugă câte ai nevoie; lista se poate schimba și direct din cerere."/><Etichete propuse={TIPOLOGII} alese={alese} onSchimba={onSchimba} nou="Altă tipologie"/><p className="mt-3 text-xs text-slate-500">{alese.length === 1 ? 'O tipologie aleasă' : `${alese.length} tipologii alese`}</p></>;
}
export const PASI_AMANATI: Record<string, string> = { gazduire: 'Unde rulează aplicația', serii: 'Numerotarea documentelor', tipologii: 'Tipologiile cererilor', notificari: 'Ce anunță aplicația', stocare: 'Unde stau fișierele', acces: 'Accesul din afara firmei' };
export function Progres({ pas, nume }: { pas: number; nume: string[] }) {
  return <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 sm:px-8"><div className="flex items-baseline justify-between gap-3"><p aria-current="step" className="text-sm font-semibold text-indigo-700">{nume[pas]}</p><p className="text-xs text-slate-500">Pasul {pas + 1} din {nume.length}</p></div><div className="mt-2.5 flex gap-1" aria-hidden="true">{nume.map((n, i) => <span key={n} title={n} className={`h-1.5 flex-1 rounded-full ${i <= pas ? 'bg-indigo-600' : 'bg-slate-200'}`}/>)}</div></div>;
}
