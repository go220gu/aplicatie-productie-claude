"use client";
import { useEffect, useRef, useState } from 'react';
import { CircleCheck, Trash2, TriangleAlert } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { apel, mesajEroare } from '@/lib/apel';
import { reportPhoto } from '@/lib/operatorReportsClient';
import { textLoc, type Faza, type Montaj, type PozaMontaj } from '@/lib/montaje';
import { linkNavigare } from '@/lib/hartaText';
import { adresaDinHarta, pozitia } from '@/lib/pozaGeo';
import { ButoanePoze, useCamera } from '@/components/poze/Camera';
import { dateLoc, GrupPoze, idPoza, useCoada } from '@/components/poze/Coada';
import { Avertizare, Buton, Camp, Dialog, Eticheta, oraRo, Text } from '@/components/ui/Baza';

export const trimiteCu = <T = { ok: boolean }>(cale: string, date: unknown, fisiere: File[]) => { const f = new FormData(); f.set('date', JSON.stringify(date)); for (const x of fisiere) f.append('fisiere', x, x.name); return apel<T>(`/api/montaje/${cale}`, f); };
export async function pozaProtejata(cale: string, signal?: AbortSignal) { const r = await fetch(`/api/montaje/${cale}`, { headers: { Authorization: `Bearer ${pb.authStore.token}` }, signal }); if (!r.ok) throw Error('Poza nu poate fi încărcată.'); return r.blob(); }
/** Poza se vede numai cu contul deschis, de aceea nu are o adresă publică. */
export function Poza({ cale, alt, className = '' }: { cale: string; alt: string; className?: string }) {
  const [url, setUrl] = useState(''), [rau, setRau] = useState(false);
  useEffect(() => { const c = new AbortController(); let u = ''; pozaProtejata(cale, c.signal).then(b => { if (c.signal.aborted) return; u = URL.createObjectURL(b); setUrl(u); }).catch(() => { if (!c.signal.aborted) setRau(true); }); return () => { c.abort(); if (u) URL.revokeObjectURL(u); }; }, [cale]);
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} className={className}/> : <span className={`flex items-center justify-center bg-slate-100 text-xs text-slate-500 ${className}`}>{rau ? 'Poza nu se încarcă' : '…'}</span>;
}
const TITLURI = { inainte: 'Înainte de lucrare', dupa: 'După lucrare', geo: 'Poze cu geolocație', problema: 'Problemă', referinta: 'Poze de referință' } as const;
/** Pozele pleacă una câte una; ce nu a putut fi trimis rămâne pe ecran, cu „Reîncearcă”. */
export default function Poze({ m, reincarca }: { m: Montaj; reincarca: () => Promise<unknown> }) {
  const coada = useCoada<Faza>(x => trimiteCu(`${m.id}/poza`, { id: x.id, faza: x.faza, ...dateLoc(x) }, [x.fisier]), reincarca, adresaDinHarta), faza = useRef<Faza>('inainte'), camera = useCamera(f => void coada.adauga('', faza.current, f, faza.current === 'geo'));
  const [er, setEr] = useState(''), eroare = er || coada.eroare, [mare, setMare] = useState<PozaMontaj | null>(null), [problema, setProblema] = useState(false), [ocupat, setOcupat] = useState(false);
  const fa = async (ce: string, corp: unknown) => { setOcupat(true); setEr(''); try { await apel(`/api/montaje/${m.id}/${ce}`, corp); await reincarca(); setMare(null); } catch (e) { setEr(mesajEroare(e)); setMare(null); } finally { setOcupat(false); } };
  return <div className="space-y-5"><Avertizare ton="red" onInchide={() => { setEr(''); coada.setEroare(''); }}>{eroare}</Avertizare>{camera.element}
    {(['inainte', 'dupa', 'geo'] as const).map(f => { const l = m.poze.filter(p => p.faza === f); return <GrupPoze key={f} titlu={TITLURI[f]} tur={`montaj-poze-${f}`} ajutor={f === 'geo' ? 'Adresa, coordonatele, data și ora se scriu pe poză.' : undefined} numar={l.length} asteapta={coada.coada.filter(x => x.faza === f)} trimite={coada.trimite} renunta={coada.renunta} butoane={m.poate.lucra && <ButoanePoze onFa={() => { faza.current = f; if (f === 'geo') void pozitia().catch(() => {}); camera.fa(f === 'geo'); }} onAlege={f === 'geo' ? undefined : () => { faza.current = f; camera.alege(); }}/>}>
      {l.map(p => <li key={p.id}><button type="button" onClick={() => setMare(p)} aria-label={`Mărește poza: ${TITLURI[f]}`} className="block w-full overflow-hidden rounded-lg border border-slate-200"><Poza cale={`${m.id}/${p.id}`} alt={p.nota || TITLURI[f]} className="aspect-square w-full object-cover"/></button></li>)}</GrupPoze>; })}
    <section aria-label="Probleme" data-tour="montaj-probleme"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-800">Probleme</h3>{m.poate.lucra && m.stare !== 'terminat' && <Buton mic fel="pericol" icon={TriangleAlert} className="[@media(pointer:coarse)]:!min-h-10" onClick={() => setProblema(true)}>Semnalează o problemă</Buton>}</div>
      <ul className="space-y-2">{m.poze.filter(p => p.faza === 'problema').map(p => <li key={p.id} className={`flex items-start gap-3 rounded-lg border p-3 ${p.problema === 'rezolvata' ? 'border-slate-200' : 'border-red-200 bg-red-50/60'}`}>{p.foto && <button type="button" aria-label="Mărește poza problemei" onClick={() => setMare(p)} className="shrink-0 overflow-hidden rounded-lg"><Poza cale={`${m.id}/${p.id}`} alt={p.nota} className="h-16 w-16 object-cover"/></button>}<div className="min-w-0 flex-1"><p className="whitespace-pre-wrap break-words text-sm text-slate-900">{p.nota}</p><p className="mt-1 text-xs text-slate-500">{p.autor_nume}, {oraRo(p.created)}</p></div>{p.problema === 'rezolvata' ? <Eticheta ton="green">Rezolvată</Eticheta> : m.poate.lucra && <Buton mic icon={CircleCheck} ocupat={ocupat} onClick={() => void fa('rezolva', { poza: p.id })}>Rezolvată</Buton>}</li>)}</ul></section>
    {mare && <Dialog lat="mare" titlu={TITLURI[mare.faza]} descriere={`${mare.autor_nume}, ${oraRo(mare.created)}`} onInchide={() => setMare(null)} actiuni={<>{mare.faza !== 'problema' && m.poate.lucra && m.stare !== 'terminat' && (m.poate.edita || mare.autor === pb.authStore.record?.id) && <Buton fel="pericol" icon={Trash2} ocupat={ocupat} onClick={() => { if (confirm('Ștergi poza?')) void fa('poza-sterge', { poza: mare.id }); }}>Șterge poza</Buton>}<Buton onClick={() => setMare(null)}>Închide</Buton></>}><Poza cale={`${m.id}/${mare.id}`} alt={mare.nota || 'Poză montaj'} className="mx-auto max-h-[65dvh] max-w-full rounded-lg object-contain"/>{mare.loc && <p className="mt-3 text-sm text-slate-700"><a href={linkNavigare(textLoc(mare.loc))} target="_blank" rel="noreferrer" translate="no" className="font-medium text-indigo-700 hover:underline">{[mare.loc.adresa, textLoc(mare.loc)].filter(Boolean).join(' · ')}</a></p>}{mare.nota && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{mare.nota}</p>}</Dialog>}
    {problema && <Problema id={m.id} onInchide={() => setProblema(false)} onGata={reincarca}/>}
  </div>;
}
function Problema({ id, onInchide, onGata }: { id: string; onInchide: () => void; onGata: () => Promise<unknown> }) {
  const [nota, setNota] = useState(''), [foto, setFoto] = useState<File | null>(null), [critic, setCritic] = useState(false), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false), cheie = useRef(idPoza()), pune = (f?: File) => { setFoto(null); if (f) void reportPhoto(f).then(setFoto).catch(x => setEroare(mesajEroare(x))); }, camera = useCamera(f => pune(f[0]));
  const trimite = async () => { setOcupat(true); setEroare(''); try { await trimiteCu(`${id}/poza`, { id: cheie.current, faza: 'problema', nota, critic }, foto ? [foto] : []); await onGata(); onInchide(); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  return <Dialog titlu="Semnalează o problemă" descriere="O primește cine a programat montajul. Apare și în „Probleme și blocaje”." onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} disabled={!nota.trim()} onClick={() => void trimite()}>Trimite</Buton></>}>
    <Avertizare ton="red">{eroare}</Avertizare><Camp nume="Ce s-a întâmplat" obligatoriu><Text autoFocus rows={4} maxLength={2000} value={nota} onChange={e => setNota(e.target.value)}/></Camp>
    <div>{camera.element}<span className="mb-1.5 block text-xs font-semibold text-slate-700">Poză</span><ButoanePoze onFa={() => camera.fa()} onAlege={camera.alege}/><p className="mt-1 text-xs text-slate-500">{foto ? 'Poza este pregătită.' : 'Opțional.'}</p></div>
    <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={critic} onChange={e => setCritic(e.target.checked)} className="h-5 w-5"/>Lucrul s-a oprit din cauza ei</label></Dialog>;
}
