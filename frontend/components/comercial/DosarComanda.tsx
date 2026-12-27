"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, FileText, Folder, FolderPlus, UploadCloud } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { apel, mesajEroare } from '@/lib/apel';
import OpenExplorerButton from '@/components/OpenExplorerButton';
import { DeCopiat } from '@/components/instalare/comun';
import { Avertizare, Buton, Card, oraRo, SeIncarca } from '@/components/ui/Baza';

type Fisier = { nume: string; dosar: boolean; marime: number; modificat: string };
type Raspuns = { disponibil: boolean; creat: boolean; edit: boolean; loc?: string; adresa?: string; fisiere?: Fisier[] };
const marime = (n: number) => n < 0 ? '' : n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
/** Dosarul comenzii de pe NAS, server sau cloud, răsfoit direct din fișă. */
export default function DosarComanda({ comanda, blocat = false }: { comanda: string; blocat?: boolean }) {
  const [r, setR] = useState<Raspuns | null>(null), [cale, setCale] = useState(''), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(''), [ascuns, setAscuns] = useState(false), ref = useRef<HTMLInputElement>(null);
  const citeste = useCallback(async (c: string) => { setOcupat(x => x || 'citire'); setEroare(''); try { setR(await apel<Raspuns>(`/__kit/dosar?comanda=${comanda}&cale=${encodeURIComponent(c)}`)); setCale(c); } catch (e) { if ([403, 404].includes((e as { cod?: number }).cod || 0) && !c) setAscuns(true); else setEroare(mesajEroare(e)); } finally { setOcupat(''); } }, [comanda]);
  useEffect(() => { void Promise.resolve().then(() => citeste('')); }, [citeste]);
  const adresa = (c: string) => `/__kit/dosar/fisier?comanda=${comanda}&cale=${encodeURIComponent(c)}`, uneste = (n: string) => cale ? `${cale}/${n}` : n;
  const incarca = async (l: File[]) => { let e = ''; for (const f of l) { setOcupat(f.name); try { const x = await fetch(`${adresa(cale)}&nume=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { Authorization: `Bearer ${pb.authStore.token}` }, body: f }); if (!x.ok) throw new Error((await x.json().catch(() => null))?.error || `„${f.name}” nu a putut fi trimis.`); } catch (y) { e = mesajEroare(y); } } if (ref.current) ref.current.value = ''; setOcupat(''); await citeste(cale); if (e) setEroare(e); };
  const descarca = async (n: string) => { setOcupat(n); setEroare(''); try { const x = await fetch(adresa(uneste(n)), { headers: { Authorization: `Bearer ${pb.authStore.token}` } }); if (!x.ok) throw new Error('Fișierul nu a putut fi descărcat.'); const a = document.createElement('a'), u = URL.createObjectURL(await x.blob()); a.href = u; a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(''); } };
  if (ascuns || (r && !r.disponibil)) return null;
  const poate = !!r?.edit && !blocat;
  return <Card titlu="Dosarul comenzii" descriere={r?.loc || 'Fișierele de lucru'} actiuni={r?.creat && poate && <Buton mic icon={UploadCloud} ocupat={!!ocupat && ocupat !== 'citire'} onClick={() => ref.current?.click()}>Adaugă aici</Buton>}><Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare>
    {!r ? !eroare && <SeIncarca/> : !r.creat ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">Comanda nu are încă dosar.</p>{poate && <Buton mic fel="principal" icon={FolderPlus} ocupat={ocupat === 'creeaza'} onClick={() => { setOcupat('creeaza'); setEroare(''); void apel(`/__kit/dosar/creeaza?comanda=${comanda}`, {}).then(() => citeste('')).catch(e => { setEroare(mesajEroare(e)); setOcupat(''); }); }}>Creează dosarul</Buton>}</div> : <div className="space-y-3">
      <input ref={ref} type="file" multiple className="hidden" onChange={e => void incarca([...(e.target.files || [])])}/>
      <nav aria-label="Dosar curent" className="flex flex-wrap items-center gap-1 text-sm">{['', ...cale.split('/').filter(Boolean)].map((p, i, l) => <span key={i} className="flex items-center gap-1">{i > 0 && <ChevronRight size={14} className="text-slate-300"/>}<button type="button" disabled={i === l.length - 1} className="font-medium text-indigo-700 hover:underline disabled:text-slate-700 disabled:no-underline" onClick={() => void citeste(l.slice(1, i + 1).join('/'))}>{p || 'Dosar'}</button></span>)}</nav>
      <ul className={`divide-y divide-slate-100 rounded-lg border border-slate-200 ${ocupat === 'citire' ? 'opacity-50' : ''}`} onDragOver={e => { if (poate) e.preventDefault(); }} onDrop={e => { e.preventDefault(); if (poate) void incarca([...e.dataTransfer.files]); }}>{r.fisiere?.map(f => <li key={f.nume}><button type="button" disabled={!!ocupat} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50" onClick={() => void (f.dosar ? citeste(uneste(f.nume)) : descarca(f.nume))}>{f.dosar ? <Folder size={18} className="shrink-0 text-amber-500"/> : <FileText size={18} className="shrink-0 text-slate-400"/>}<span className="min-w-0 flex-1 truncate text-sm">{f.nume}</span><span className="shrink-0 text-xs text-slate-500">{f.dosar ? <ChevronRight size={15}/> : `${marime(f.marime)} · ${oraRo(f.modificat)}`}</span></button></li>)}{!r.fisiere?.length && <li className="px-3 py-6 text-center text-sm text-slate-500">{poate ? 'Dosar gol. Trage fișierele aici.' : 'Dosar gol.'}</li>}</ul>
      {ocupat && ocupat !== 'citire' && <p role="status" className="text-xs text-slate-500">Se transferă {ocupat}…</p>}{r.adresa && <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><DeCopiat text={r.adresa}/></div><OpenExplorerButton value={r.adresa}/></div>}</div>}
  </Card>;
}
