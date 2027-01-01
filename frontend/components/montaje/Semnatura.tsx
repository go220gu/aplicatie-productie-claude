"use client";
import { useEffect, useRef, useState } from 'react';
import { Eraser } from 'lucide-react';
import { mesajEroare } from '@/lib/apel';
import { Avertizare, Buton, Camp, Dialog, Intrare } from '@/components/ui/Baza';
import { trimiteCu } from './Poze';

/** Clientul semnează cu degetul, creionul sau mouse-ul. Semnătura pleacă la server abia la „Salvează”. */
export default function Semnatura({ id, nume, lucrari, onInchide, onGata }: { id: string; nume: string; lucrari: string[]; onInchide: () => void; onGata: () => Promise<unknown> }) {
  const ref = useRef<HTMLCanvasElement>(null), trage = useRef(false), ultim = useRef<[number, number]>([0, 0]), [semnatar, setSemnatar] = useState(nume), [scris, setScris] = useState(false), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  const goleste = () => { const c = ref.current!, x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); setScris(false); };
  useEffect(() => { const c = ref.current!; c.width = 1000; c.height = 400; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, 1000, 400); }, []);
  const punct = (e: React.PointerEvent): [number, number] => { const r = ref.current!.getBoundingClientRect(); return [(e.clientX - r.left) * 1000 / r.width, (e.clientY - r.top) * 400 / r.height]; };
  const linie = (p: [number, number]) => { const x = ref.current!.getContext('2d')!; x.strokeStyle = '#0f172a'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(...ultim.current); x.lineTo(...p); x.stroke(); ultim.current = p; };
  const salveaza = async () => { setOcupat(true); setEroare(''); try { const b = await new Promise<Blob | null>(r => ref.current!.toBlob(r, 'image/png')); if (!b) throw Error('Semnătura nu a putut fi pregătită.'); await trimiteCu(`${id}/semnatura`, { semnatar }, [new File([b], 'semnatura.png', { type: 'image/png' })]); await onGata(); onInchide(); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); } };
  return <Dialog lat titlu="Semnătura clientului" onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} disabled={!scris || !semnatar.trim()} onClick={() => void salveaza()}>Salvează semnătura</Buton></>}>
    <Avertizare ton="red">{eroare}</Avertizare>
    {lucrari.length > 0 && <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><p className="font-semibold">Lucrări efectuate</p><ul className="mt-1 max-h-28 list-disc overflow-y-auto pl-5">{lucrari.map((l, i) => <li key={i}>{l}</li>)}</ul></div>}
    <Camp nume="Cine semnează" obligatoriu><Intrare value={semnatar} maxLength={200} onChange={e => setSemnatar(e.target.value)} autoComplete="off"/></Camp>
    <div><div className="mb-1.5 flex items-center justify-between"><span className="text-xs font-semibold text-slate-700">Semnătura</span><button type="button" onClick={goleste} className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-indigo-700"><Eraser size={14}/>Șterge și semnează din nou</button></div>
      <canvas ref={ref} aria-label="Zona pentru semnătură" className="aspect-[5/2] w-full cursor-crosshair touch-none rounded-lg border-2 border-dashed border-slate-300 bg-white" onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); trage.current = true; ultim.current = punct(e); linie([ultim.current[0] + .1, ultim.current[1]]); setScris(true); }} onPointerMove={e => { if (trage.current) linie(punct(e)); }} onPointerUp={() => { trage.current = false; }} onPointerCancel={() => { trage.current = false; }}/></div></Dialog>;
}
