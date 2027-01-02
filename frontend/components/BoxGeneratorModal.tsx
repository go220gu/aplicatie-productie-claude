"use client";
import { useMemo, useRef, useState } from 'react';
import { X, Download, Box, LayoutGrid, RotateCcw, Minus, Plus } from 'lucide-react';
import BoxModelIllustration from './BoxModelIllustration';
import { BOX_MODELS, DEFAULT_BOX_DIMENSIONS, DEFAULT_BOX_OPTIONS, boxLayout, contourPath, generateBox, segmentPath, type BoxDimensions, type BoxOptions, type BoxKind, type SheetSettings } from '@/lib/boxDieline';
import { boxSvg, boxDxf, makeBoxPdf } from '@/lib/boxDielineExport';

function NumberField({ label, value, onChange, min = 0, max = 2000, step = 1 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number }) {
  return <label className="block text-xs text-slate-600">{label}<input type="number" value={Number.isFinite(value) ? value : ''} min={min} max={max} step={step} onChange={e => onChange(e.currentTarget.valueAsNumber)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900"/></label>;
}
function downloadText(content: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a'); link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const fmt = (n: number) => n.toLocaleString('ro-RO', { maximumFractionDigits: 1 });

export default function BoxGeneratorModal({ onClose }: { onClose: () => void }) {
  const [model, setModel] = useState<BoxKind>('mailer_lock');
  const [dimensions, setDimensions] = useState<BoxDimensions>({ ...DEFAULT_BOX_DIMENSIONS });
  const [options, setOptions] = useState<BoxOptions>({ ...DEFAULT_BOX_OPTIONS });
  const backdropPointer = useRef<number | null>(null);
  const [sheet, setSheet] = useState<SheetSettings>({ width: 1500, height: 2000, margin: 10, gap: 5 });
  const [gallery, setGallery] = useState(true), [layoutMode, setLayoutMode] = useState(false), [zoom, setZoom] = useState(1), [exportError, setExportError] = useState('');
  const result = useMemo(() => { try { return { box: generateBox(model, dimensions, options), error: '' }; } catch (e) { return { box: null, error: (e as Error).message }; } }, [model, dimensions, options]);
  const layoutResult = useMemo(() => { try { return { layout: result.box ? boxLayout(result.box, sheet) : null, error: '' }; } catch (e) { return { layout: null, error: (e as Error).message }; } }, [result.box, sheet]);
  const { box, error } = result, { layout } = layoutResult, info = BOX_MODELS.find(m => m.id === model)!;
  const field = (key: keyof BoxDimensions, label: string, min = 0, max = 2000, step = 1) => <NumberField key={key} label={label} value={dimensions[key]} min={min} max={max} step={step} onChange={n => setDimensions(d => ({ ...d, [key]: n }))}/>;
  const sheetField = (key: keyof SheetSettings, label: string, min = 0) => <NumberField key={key} label={label} value={sheet[key]} min={min} max={5000} onChange={n => setSheet(s => ({ ...s, [key]: n }))}/>;
  const selectModel = (id: BoxKind) => { setModel(id); setGallery(false); setExportError(''); setZoom(1); };
  const exportFile = (format: 'pdf' | 'svg' | 'dxf', onSheet = false) => {
    if (!box) return;
    setExportError('');
    try {
      const target = onSheet ? sheet : undefined, name = `cutie-${model}-${dimensions.L}x${dimensions.W}x${dimensions.H}${onSheet ? '-coala' : ''}`;
      if (format === 'pdf') makeBoxPdf(box, target).save(`${name}.pdf`);
      else downloadText(format === 'svg' ? boxSvg(box, target) : boxDxf(box, target), `${name}.${format}`, format === 'svg' ? 'image/svg+xml' : 'application/dxf');
    } catch (e) { setExportError((e as Error).message); }
  };
  const canLayout = !!layout && layout.count > 0 && layout.count <= 1000;
  const paths = box && <><path d={box.contours.map(contourPath).join(' ')} fill="none" stroke="#ff0000" strokeWidth="1.2" vectorEffect="non-scaling-stroke"/><path d={segmentPath(box.segments, 'fold')} fill="none" stroke="#00ff00" strokeWidth="1" vectorEffect="non-scaling-stroke"/></>;
  return <div className="fixed inset-0 z-[10000] bg-slate-950/60 p-0 sm:p-3 flex items-center justify-center"
    onPointerDownCapture={e => { backdropPointer.current = e.button === 0 && e.target === e.currentTarget ? e.pointerId : null; }}
    onPointerUpCapture={e => { const dismiss = backdropPointer.current === e.pointerId && e.target === e.currentTarget; backdropPointer.current = null; if (dismiss) onClose(); }}
    onPointerCancel={() => { backdropPointer.current = null; }}>
    <section role="dialog" aria-modal="true" aria-labelledby="box-generator-title" className="flex h-[100dvh] sm:h-[95dvh] w-full max-w-[1600px] flex-col overflow-hidden bg-white sm:rounded-xl shadow-2xl">
      <header className="ui-page-header flex shrink-0 items-center gap-3 border-b px-4 py-3"><Box className="text-indigo-600" size={22}/><div className="min-w-0 flex-1"><h2 id="box-generator-title" className="font-bold text-slate-900">Generator de cutii</h2><p className="text-xs text-slate-500">13 modele · geometrie vectorială · dimensiuni în mm</p></div><button type="button" onClick={onClose} aria-label="Închide generatorul" className="p-2 rounded-lg hover:bg-slate-100"><X size={20}/></button></header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row overflow-auto md:overflow-hidden">
        <aside className="w-full md:w-[320px] xl:w-[350px] shrink-0 border-b md:border-b-0 md:border-r bg-slate-50 p-4 md:overflow-y-auto space-y-4">
          <div><label htmlFor="box-model" className="text-xs font-semibold text-slate-700">Modelul cutiei</label><select id="box-model" value={model} onChange={e => selectModel(e.target.value as BoxKind)} className="mt-1 w-full rounded-md border bg-white p-2 text-sm">{BOX_MODELS.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
          <div className="flex gap-3 items-center bg-white rounded-lg border p-2"><div className="w-28 h-24 shrink-0"><BoxModelIllustration model={model}/></div><div><p className="text-xs text-slate-600">{info.description}</p><button type="button" onClick={() => setGallery(g => !g)} className="mt-2 text-xs font-semibold text-indigo-600 flex items-center gap-1"><LayoutGrid size={13}/>{gallery ? 'Vezi desfășurata' : 'Bibliotecă modele'}</button></div></div>
          <div><p className="text-xs font-semibold text-slate-700 mb-2">Dimensiuni interioare · mm</p><div className="grid grid-cols-3 gap-2">{field('L','Lungime L',30)}{field('W','Lățime W',30)}{field('H','Înălțime H',10)}</div></div>
          <div className="grid grid-cols-2 gap-3">{field('T','Grosime material',0,10,.1)}{field('clearance','Joc de montaj',.2,5,.1)}{field('glue','Clapetă lipire',5,80)}{field('tuck',model === 'tray_lid' ? 'Clapetă rigidizare (max.)' : 'Clapetă închidere',5,100)}{field('angle','Teșire clapete (°)',0,35)}{model === 'tray_lid' && field('lidDepth','Adâncime capac',5,dimensions.H)}</div>
          {model === 'mailer_glue' && <div className="rounded-lg border bg-white p-3 space-y-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={options.mailerReinforced} onChange={e => setOptions(o => ({ ...o, mailerReinforced: e.target.checked }))}/>Clapete de rigidizare · 3 laturi</label>
            <p className="text-xs text-slate-500">Lateralele și partea frontală a corpului; câte un singur big.</p>
            {options.mailerReinforced && <div className="grid grid-cols-2 gap-3">
              <NumberField label="Adâncime rigidizare (mm)" value={options.mailerLipDepth} min={.5} max={500} step={.5} onChange={n => setOptions(o => ({ ...o, mailerLipDepth: n }))}/>
              <NumberField label="Unghi tăiere rigidizare (°)" value={options.mailerLipAngle} min={0} max={80} onChange={n => setOptions(o => ({ ...o, mailerLipAngle: n }))}/>
            </div>}
          </div>}
          {model === 'tray_lid' && <label className="flex items-center gap-2 rounded-lg border bg-white p-3 text-xs font-semibold text-slate-700"><input type="checkbox" checked={options.lidGlueTabs} onChange={e => setOptions(o => ({ ...o, lidGlueTabs: e.target.checked }))}/>Clapete de lipire la capac</label>}
          <details className="text-xs text-slate-600"><summary className="cursor-pointer font-semibold">Montaj și material</summary><p className="mt-2">{info.assembly}</p>{box?.warnings.map(w => <p key={w} className="mt-2">{w}</p>)}<p className="mt-2">Teșirea se limitează automat la clapetele înguste. Dimensiunile clapetelor sunt adaptate la spațiul disponibil.</p></details>
          <div className="border-t pt-3"><div className="flex justify-between mb-2"><p className="text-xs font-semibold text-slate-700">Coala de producție · mm</p><button type="button" onClick={() => { setLayoutMode(m => !m); setGallery(false); }} className="text-xs text-indigo-600">{layoutMode ? 'Vezi o cutie' : 'Vezi pe coală'}</button></div><div className="grid grid-cols-2 gap-2">{sheetField('width','Lățime coală',1)}{sheetField('height','Înălțime coală',1)}{sheetField('gap','Distanță între exemplare')}{sheetField('margin','Margine coală')}</div><p className="mt-2 text-xs text-slate-600" aria-live="polite">{layoutResult.error || (layout ? `${layout.count} ${box?.pieces.length === 2 ? 'seturi' : 'cutii'} / coală${layout.rotated ? ' · rotire 90°' : ''} · grilă ${layout.cols} × ${layout.rows}` : '')}</p>{layout && layout.count > 1000 && <p className="text-xs text-rose-600">Maximum 1000 de exemplare pe coală.</p>}</div>
          <button type="button" className="text-xs text-slate-500 flex items-center gap-1" onClick={() => { setDimensions({ ...DEFAULT_BOX_DIMENSIONS }); setOptions({ ...DEFAULT_BOX_OPTIONS }); setZoom(1); }}><RotateCcw size={13}/>Resetează dimensiunile</button>
        </aside>
        <main className="flex min-h-[500px] md:min-h-0 flex-1 min-w-0 flex-col bg-slate-100">
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b bg-white px-3 py-2 text-xs"><span className="font-semibold text-slate-700 flex-1">{gallery ? 'Alege forma cutiei asamblate' : `${info.name}${box ? ` · ${fmt(box.width)} × ${fmt(box.height)} mm` : ''}`}</span><span className="text-rose-600">━ Tăiere</span><span className="text-emerald-700">━ Biguire</span>{!gallery && <div className="flex items-center border rounded"><button type="button" aria-label="Micșorează desenul" className="p-1" onClick={() => setZoom(z => Math.max(.5,z-.25))}><Minus size={14}/></button><button type="button" onClick={() => setZoom(1)} className="px-1">{Math.round(zoom*100)}%</button><button type="button" aria-label="Mărește desenul" className="p-1" onClick={() => setZoom(z => Math.min(3,z+.25))}><Plus size={14}/></button></div>}</div>
          {(error || exportError) && <p role="alert" className="m-3 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">{error || exportError}</p>}
          <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-5">
            {gallery ? <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">{BOX_MODELS.map(m => <button key={m.id} type="button" onClick={() => selectModel(m.id)} className={`text-left rounded-xl border bg-white p-3 hover:border-indigo-400 hover:shadow-md transition ${model === m.id ? 'border-indigo-500 ring-1 ring-indigo-200' : 'border-slate-200'}`}><div className="h-32"><BoxModelIllustration model={m.id}/></div><p className="text-sm font-semibold text-slate-800">{m.name}</p><p className="mt-1 text-[12px] text-slate-500">{m.family}</p></button>)}</div> : box && <div style={{ width: `${zoom*100}%`, minWidth: 260 }}>
              {layoutMode ? canLayout && layout ? <svg role="img" aria-label="Încadrare pe coala de producție" viewBox={`0 0 ${sheet.width} ${sheet.height}`} className="w-full bg-white shadow-sm border"><rect x={sheet.margin} y={sheet.margin} width={sheet.width-2*sheet.margin} height={sheet.height-2*sheet.margin} fill="none" stroke="#cbd5e1" strokeDasharray="5 5" vectorEffect="non-scaling-stroke"/>{layout.positions.map((at,i) => <g key={i} transform={`translate(${at.x} ${at.y})${layout.rotated ? ` matrix(0 1 -1 0 ${box.height} 0)` : ''}`}>{paths}</g>)}</svg> : <p className="rounded-lg bg-white p-4 text-sm text-slate-600">{layoutResult.error || 'Modelul nu încape pe coala aleasă. Mărește coala sau micșorează dimensiunile cutiei.'}</p> : <svg role="img" aria-label="Desfășurată cutie" data-segment-count={box.segments.length} viewBox={`-10 -10 ${box.width+20} ${box.height+20}`} className="w-full bg-white shadow-sm border">{paths}{box.pieces.length > 1 && box.pieces.map(piece => <text key={piece.name} x={piece.x+piece.width/2} y={piece.height/2} textAnchor="middle" fill="#94a3b8" fontSize="10">{piece.name}</text>)}</svg>}
              <p className="mt-3 text-xs text-slate-500">{info.family} · {box.pieces.length} {box.pieces.length === 1 ? 'piesă' : 'piese'} / cutie. Desenul asamblat este schematic.</p>
            </div>}
          </div>
          <footer className="shrink-0 border-t bg-white px-3 py-3"><div className="flex flex-wrap gap-2"><button type="button" disabled={!box} onClick={() => exportFile('pdf')} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40 flex items-center gap-1"><Download size={14}/>PDF · o cutie 1:1</button><button type="button" disabled={!box || !canLayout} onClick={() => exportFile('pdf',true)} className="rounded-lg border px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40">PDF · coală 1:1</button>{(['svg','dxf'] as const).map(format => <button key={format} type="button" disabled={!box || (layoutMode && !canLayout)} onClick={() => exportFile(format,layoutMode)} className="rounded-lg border px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40">{format.toUpperCase()}{layoutMode ? ' · coală' : ' · o cutie'}</button>)}</div><p className="mt-2 text-[12px] text-slate-500">PDF la scară 1:1: tipărește la 100%, fără „Fit to page”. SVG și DXF în mm, cu tăierea și biguirea separate. Verifică o probă pe material înainte de producție.</p></footer>
        </main>
      </div>
    </section>
  </div>;
}
