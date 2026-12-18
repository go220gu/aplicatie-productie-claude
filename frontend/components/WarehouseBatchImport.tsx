"use client";
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import pb from '@/lib/pocketbase';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import { commitWarehouseBatch, loadBatchCatalog, planWarehouseBatch, readWarehouseBatch, warehouseBatchTemplate, type BatchPlan, type BatchProgress } from '@/lib/warehouseBatchImport';

export default function WarehouseBatchImport({ onSaved }: { onSaved: () => void | Promise<void> }) {
  const input = useRef<HTMLInputElement>(null), progress = useRef<BatchProgress>({ records: {}, done: [], skipped: [] }), lock = useRef(false);
  const [open,setOpen] = useState(false), [busy,setBusy] = useState(false), [plan,setPlan] = useState<BatchPlan | null>(null), [approved,setApproved] = useState<Set<string>>(new Set()), [error,setError] = useState(''), [finished,setFinished] = useState(false), [page,setPage] = useState(0), [,redraw] = useState(0);
  useUnsavedChanges(() => busy || !finished && Object.keys(progress.current.records).length > 0);
  const close = () => { if (!busy && (finished || !Object.keys(progress.current.records).length || confirm('Importul este parțial. Materialele create rămân în magazie; folosește „Continuă importul” înainte de a părăsi pagina. Închizi fereastra?'))) setOpen(false); };
  const download = async () => {
    if (lock.current) return; lock.current = true; setBusy(true); setError('');
    try { const blob = await warehouseBatchTemplate(), url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = 'Template-materiale.xlsx'; link.click(); setTimeout(() => URL.revokeObjectURL(url),10000); }
    catch (error) { setError((error as Error).message); } finally { lock.current = false; setBusy(false); }
  };
  const upload = async (file?: File) => {
    if (!file || lock.current) return; lock.current = true; setBusy(true); setOpen(true); setError(''); setFinished(false); setPlan(null); setPage(0); setApproved(new Set()); progress.current = { records: {}, done: [], skipped: [] };
    try { const [rows,catalog] = await Promise.all([readWarehouseBatch(file),loadBatchCatalog(pb)]); setPlan(planWarehouseBatch(rows,catalog)); }
    catch (error) { setError((error as Error).message); } finally { lock.current = false; setBusy(false); if (input.current) input.current.value = ''; }
  };
  const save = async () => {
    if (!plan || lock.current) return; lock.current = true; setBusy(true); setError('');
    try { await commitWarehouseBatch(pb,plan,approved,progress.current,() => redraw(value => value + 1)); setFinished(true); await onSaved(); }
    catch (error) { setError((error as Error).message); await Promise.resolve(onSaved()).catch(() => {}); } finally { lock.current = false; setBusy(false); }
  };
  const pending = !!Object.keys(progress.current.records).length && !finished;
  const ready = !!plan && !plan.errors.length && plan.missing.every(path => approved.has(path));
  return <><button type="button" disabled={busy} onClick={() => void download()} className="rounded-lg border bg-white px-3 py-2 text-sm">Download template</button><button type="button" disabled={busy} onClick={() => pending ? setOpen(true) : input.current?.click()} className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-800">{pending ? 'Continuă importul' : 'Upload template'}</button><input ref={input} type="file" accept=".xlsx" aria-label="Încarcă Excel materiale" className="hidden" onChange={event => void upload(event.target.files?.[0])}/>{!open && error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    {open && createPortal(<div className="fixed inset-0 z-[240] flex items-center justify-center bg-black/40 p-3" onClick={close}><section role="dialog" aria-modal="true" aria-label="Import materiale Excel" className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl" onClick={event => event.stopPropagation()}><header className="flex shrink-0 items-center justify-between border-b p-3"><h2 className="font-bold">Import materiale · previzualizare</h2><button type="button" disabled={busy} onClick={close}>Închide</button></header><div className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
      {busy && <p role="status">{plan ? 'Se creează materialele…' : 'Se citește fișierul…'}</p>}{error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-2 text-red-800">{error}</p>}
      {plan && <><p className="text-sm">{plan.materials.filter(item => !item.existing).length} materiale noi · {plan.materials.filter(item => item.existing).length} existente, omise · stoc inițial zero</p>
        {!!plan.errors.length && <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm"><p className="font-bold">Corectează Excelul și încarcă-l din nou:</p>{plan.errors.slice(0,30).map((message,index) => <p key={index}>{message}</p>)}{plan.errors.length>30 && <p>… încă {plan.errors.length-30} erori</p>}</div>}
        {!!plan.missing.length && <fieldset disabled={busy || pending || finished} className="max-h-48 overflow-auto rounded border border-amber-200 bg-amber-50 p-3 text-sm"><legend>Categorii lipsă — alegi explicit ce se creează</legend>{plan.missing.map(path => <label key={path} className="flex items-center gap-2 py-1"><input type="checkbox" checked={approved.has(path)} onChange={() => setApproved(previous => { const next = new Set(previous); if (next.has(path)) next.delete(path); else next.add(path); return next; })}/>Creează {path}</label>)}</fieldset>}
        <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr>{['Acțiune','Rânduri','Categorie / subcategorie','Nume','Cod','UM','Preț','Formate × multiplicator'].map(title => <th key={title} className="border-b p-2">{title}</th>)}</tr></thead><tbody>{plan.materials.slice(page*100,(page+1)*100).map(item => <tr key={item.key} className="border-b odd:bg-slate-50"><td className="p-2">{progress.current.done.includes(item.key) ? 'Creat' : item.existing || progress.current.skipped.includes(item.key) ? 'Deja există — omis' : 'Creează'}</td><td className="p-2">{item.rows.join(', ')}</td><td className="p-2">{item.path.join(' / ')}</td><td className="p-2 font-semibold">{item.name}</td><td className="p-2">{item.code}</td><td className="p-2">{item.unit}</td><td className="p-2">{item.price ?? '—'} {item.currency}</td><td className="p-2">{item.formats.map(row => `${row.name} × ${row.factor}`).join('; ') || '—'}</td></tr>)}</tbody></table></div>
        {plan.materials.length>100 && <div className="flex gap-2"><button disabled={page===0} onClick={() => setPage(value => value-1)}>←</button><span>{page+1} / {Math.ceil(plan.materials.length/100)}</span><button disabled={(page+1)*100>=plan.materials.length} onClick={() => setPage(value => value+1)}>→</button></div>}
      </>}
      {(pending || finished) && <p role="status" className="text-sm text-emerald-800">{progress.current.done.length} materiale create · {progress.current.skipped.length} omise{finished ? ' · Import încheiat.' : ' · Poți reîncerca fără să dublezi înregistrările create în această încercare.'}</p>}
    </div><footer className="flex shrink-0 justify-end gap-2 border-t p-3"><button disabled={busy} onClick={close} className="rounded border px-3 py-2">Închide</button><button disabled={!ready || busy || finished} onClick={() => void save()} className="rounded bg-indigo-600 px-3 py-2 font-semibold text-white disabled:opacity-40">{pending ? 'Reîncearcă importul' : 'Confirmă și creează materialele'}</button></footer></section></div>,document.body)}
  </>;
}
