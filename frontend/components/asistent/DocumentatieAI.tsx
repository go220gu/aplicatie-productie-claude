"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileDown, Paperclip, RotateCcw } from 'lucide-react';
import { Avertizare, Buton, Optiuni } from '@/components/ui/Baza';
import { mesajEroare, trimiteFisiere } from '@/lib/apel';
import { corp, dxf, gabarit, stl, type Constructie, type Corp } from '@/lib/asistent/constructie';
import { cota, desenPiesa, randeaza, VEDERI, vedereCotata, type Desen, type Raster } from '@/lib/asistent/randare';
import pb from '@/lib/pocketbase';
import { descarca, numeFisier } from './fisiere';

function peCanvas(c: HTMLCanvasElement, r: Raster) { c.width = r.latime; c.height = r.inaltime; c.getContext('2d')!.putImageData(new ImageData(r.data, r.latime, r.inaltime), 0, 0); }
const INCEPUT = { yaw: -.6, pitch: .35, zoom: 1 };
function Model({ c }: { c: Corp }) {
  const ref = useRef<HTMLCanvasElement>(null), p = useRef(INCEPUT), cadru = useRef(0), tras = useRef<{ x: number; y: number } | null>(null);
  const deseneaza = (rapid = false) => { cancelAnimationFrame(cadru.current); cadru.current = requestAnimationFrame(() => { const e = ref.current; if (!e?.clientWidth) return; const k = rapid ? 1 : 2; peCanvas(e, randeaza(c, Math.round(e.clientWidth * k), Math.round(e.clientHeight * k), p.current)); }); }, f = useRef(deseneaza);
  useEffect(() => { f.current = deseneaza; });
  useEffect(() => { const e = ref.current!; const o = new ResizeObserver(() => f.current()); o.observe(e); const roata = (x: WheelEvent) => { x.preventDefault(); p.current = { ...p.current, zoom: Math.max(.4, Math.min(8, p.current.zoom * Math.exp(-x.deltaY / 600))) }; f.current(); }; e.addEventListener('wheel', roata, { passive: false }); return () => { o.disconnect(); e.removeEventListener('wheel', roata); }; }, [c]);
  const roteste = (dx: number, dy: number, rapid = false) => { p.current = { ...p.current, yaw: p.current.yaw + dx, pitch: Math.max(-1.57, Math.min(1.57, p.current.pitch + dy)) }; deseneaza(rapid); };
  return <div className="relative"><canvas ref={ref} role="img" tabIndex={0} aria-label="Model 3D. Trage cu mouse-ul sau folosește săgețile ca să îl rotești." className="h-[26rem] w-full cursor-grab touch-none rounded-lg border border-slate-200 bg-white active:cursor-grabbing"
    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); tras.current = { x: e.clientX, y: e.clientY }; }} onPointerMove={e => { if (!tras.current) return; roteste((e.clientX - tras.current.x) / 150, (e.clientY - tras.current.y) / 150, true); tras.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={() => { tras.current = null; deseneaza(); }} onPointerCancel={() => { tras.current = null; deseneaza(); }}
    onKeyDown={e => { const d = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }[e.key]; if (d) { e.preventDefault(); roteste(d[0], d[1]); } }}/>
    <div className="absolute right-2 top-2"><Buton mic icon={RotateCcw} onClick={() => { p.current = INCEPUT; deseneaza(); }}>Poziția inițială</Buton></div></div>;
}
function Schita({ d, w, h, eticheta }: { d: Desen; w: number; h: number; eticheta: string }) {
  const ref = useRef<HTMLCanvasElement>(null); useEffect(() => { if (ref.current && d.imagine) peCanvas(ref.current, d.imagine); }, [d]);
  return <div role="img" aria-label={eticheta} className="relative w-full overflow-hidden bg-white" style={{ aspectRatio: `${w} / ${h}` }}>{d.imagine && <canvas ref={ref} className="absolute" style={{ left: `${100 * d.caseta.x / w}%`, top: `${100 * d.caseta.y / h}%`, width: `${100 * d.caseta.l / w}%`, height: `${100 * d.caseta.h / h}%` }}/>}
    <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full">{d.linii.map((l, i) => <line key={i} x1={l[0]} y1={l[1]} x2={l[2]} y2={l[3]} stroke="#334155" strokeWidth=".22"/>)}{d.cercuri.map((c, i) => <circle key={i} cx={c[0]} cy={c[1]} r={c[2]} fill="none" stroke="#334155" strokeWidth=".22"/>)}{d.texte.map((t, i) => <text key={i} x={t.x} y={t.y} fontSize="2.9" textAnchor="middle" fill="#0f172a" transform={t.rotit ? `rotate(-90 ${t.x} ${t.y})` : undefined}>{t.t}</text>)}</svg></div>;
}
const jpeg = (r: Raster) => { const c = document.createElement('canvas'); peCanvas(c, r); return c.toDataURL('image/jpeg', .92); };
/** Documentația unui produs, din lista de piese a asistentului. Desenele și fișierele se fac aici, fără alt cost. */
export default function DocumentatieAI({ k, lucrare, client, cerere }: { k: Constructie; lucrare: string; client: string; cerere: string }) {
  const [zona, setZona] = useState<'model' | 'vederi' | 'piese'>('model'), [ocupat, setOcupat] = useState(''), [mesaj, setMesaj] = useState(''), [eroare, setEroare] = useState(''), c = useMemo(() => corp(k.piese), [k]), g = gabarit(c), nume = numeFisier(k.titlu), placi = k.piese.some(p => p.forma === 'placa');
  const vederi = useMemo(() => zona === 'vederi' ? VEDERI.map(v => ({ ...v, d: vedereCotata(c, v.id, 87, 125, 2.7, 8) })) : [], [c, zona]), desene = useMemo(() => zona === 'piese' ? k.piese.map(p => desenPiesa(p, 87, 66, 2.7)) : [], [k, zona]);
  const pdf = async () => { const [{ documentatiePdf }, { fonts }, s] = await Promise.all([import('@/lib/asistent/documentatiePdf'), import('@/lib/warehouseInventoryPdf'), pb.collection('app_settings').getList(1, 1, { requestKey: null }).catch(() => null)]); return documentatiePdf(k, { firma: String(s?.items[0]?.nume_firma || ''), lucrare, client, data: new Date().toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }) }, await fonts(), jpeg).output('blob'); };
  const fa = async (ce: string, f: () => Promise<string | void>) => { setOcupat(ce); setEroare(''); setMesaj(''); try { setMesaj(await f() || ''); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(''); } };
  return <div className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h3 className="text-base font-semibold text-slate-900">{k.titlu}</h3><p className="text-sm text-slate-600">{cota(g.latime)} × {cota(g.inaltime)} × {cota(g.adancime)} mm (lățime × înălțime × adâncime), {k.piese.reduce((s, p) => s + p.bucati, 0)} piese</p></div><Optiuni eticheta="Ce vezi" valoare={zona} onSchimba={setZona} optiuni={[['model', 'Model 3D'], ['vederi', 'Vederi cotate'], ['piese', 'Piese']]}/></div>
    {zona === 'model' && <Model c={c}/>}
    {zona === 'vederi' && <div className="grid gap-4 md:grid-cols-3">{vederi.map(v => <figure key={v.id} className="rounded-lg border border-slate-200 p-2"><figcaption className="mb-1 text-xs font-semibold text-slate-700">{v.nume}</figcaption><Schita d={v.d} w={87} h={125} eticheta={`${v.nume}, cote în milimetri`}/></figure>)}</div>}
    {zona === 'piese' && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{k.piese.map((p, i) => <figure key={i} className="rounded-lg border border-slate-200 p-3"><figcaption className="mb-2 text-xs text-slate-600"><span className="block text-sm font-semibold text-slate-900">{p.cod} · {p.nume}</span>{p.material}, {p.bucati} buc{p.forma === 'cilindru' && `, Ø ${cota(p.latime)} mm`}{p.nota && <span className="block text-slate-500">{p.nota}</span>}</figcaption><Schita d={desene[i]} w={87} h={66} eticheta={`${p.nume}, ${p.latime} pe ${p.inaltime} milimetri`}/></figure>)}</div>}
    {(k.verificari.length > 0 || k.montaj.length > 0) && <div className="grid gap-4 text-sm text-slate-700 md:grid-cols-2">{k.verificari.length > 0 && <div><h4 className="mb-1 font-semibold text-slate-900">De verificat înainte de tăiere</h4><ul className="list-disc space-y-1 pl-5">{k.verificari.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}{k.montaj.length > 0 && <div><h4 className="mb-1 font-semibold text-slate-900">Montaj</h4><ol className="list-decimal space-y-1 pl-5">{k.montaj.map((x, i) => <li key={i}>{x}</li>)}</ol></div>}</div>}
    <Avertizare ton="red">{eroare}</Avertizare><Avertizare ton="green">{mesaj}</Avertizare>
    <div className="sticky -bottom-4 -mb-4 -mx-1 flex flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-1 py-3"><Buton fel="principal" icon={FileDown} ocupat={ocupat === 'pdf'} onClick={() => void fa('pdf', async () => descarca(await pdf(), `${nume}.pdf`))}>PDF cu desene</Buton>{cerere && <Buton icon={Paperclip} ocupat={ocupat === 'cerere'} onClick={() => void fa('cerere', async () => { await trimiteFisiere(`cereri/${cerere}/fisiere`, [new File([await pdf()], `${nume}.pdf`, { type: 'application/pdf' })]); return 'PDF-ul este atașat la cerere.'; })}>Atașează PDF-ul la cerere</Buton>}<Buton onClick={() => descarca(stl(c), `${nume}.stl`, 'model/stl')}>Model STL</Buton>{placi && <Buton onClick={() => descarca(dxf(k.piese), `${nume}.dxf`, 'application/dxf')}>Contururi DXF</Buton>}</div>
  </div>;
}
