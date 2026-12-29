"use client";
import { trSelector } from '@/lib/limba/motor';
import { FeatureGate, useAppFeature } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';

import WorkflowIssueResolveButton from "@/components/WorkflowIssueResolveButton";

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbase';
import { usePermissions } from '@/hooks/usePermissions';
import useManualSave from '@/hooks/useManualSave';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import SaveFeedback from '@/components/ui/SaveFeedback';
import ServerPathBrowseButton from '@/components/ServerPathBrowseButton';
import { MATERIAL_UNITS } from '@/lib/materialCreation';
import { sendFromRule, sendStatusNotificationRules } from '@/lib/notifications';
import { QUICK_FLUX, FLUX_STATES, quickDraft, saveQuickFields, saveQuickFormats, type QuickSection, type QuickRecord, type QuickFormat } from '@/lib/searchQuickActions';
import type { WarehouseCreationProgress } from '@/lib/warehouseSaving';
import type { SearchResult } from '@/lib/globalSearch';
import type { MutableRefObject } from 'react';
import { saveFingerprint } from '@/lib/saveFeedback';
import { openWorkflowIssueForm } from '@/lib/workflowIssueLauncher';

const actions: { id: QuickSection; label: string; type: 'comanda' | 'material' }[] = [
  { id: 'status', label: 'Status comandă', type: 'comanda' }, { id: 'deadline', label: 'Deadline', type: 'comanda' },
  { id: 'flux', label: 'Status flux', type: 'comanda' }, { id: 'files', label: 'Gestionare fișiere', type: 'comanda' },
  { id: 'price', label: 'Preț material', type: 'material' }, { id: 'formats', label: 'Formate', type: 'material' }, { id: 'unit', label: 'Unitate de bază', type: 'material' },
];
const fieldClass = 'w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800 disabled:opacity-60';

function SearchQuickActionsContent({ result, onClose, onSaved }: { result: SearchResult; onClose: () => void; onSaved: () => void }) {
  const { can } = usePermissions();
  const issuesEnabled=useAppFeature('workflowIssues');
  const [section, setSection] = useState<QuickSection | null>(null);
  const panel = useRef<HTMLDivElement>(null), canLeave = useRef<() => boolean>(() => true);
  const items = actions.filter(action => action.type === result.type);
  const editable = result.type === 'material' ? can('magazie') === 'edit' : can('meniu_contextual') === 'edit' && can('fise_comanda') !== 'none';
  const allowed = result.type === 'material' ? can('magazie') !== 'none' : can('meniu_contextual') !== 'none' && can('fise_comanda') !== 'none';
  const back = () => { if (canLeave.current()) { if (section) setSection(null); else onClose(); } };
  const close = () => { if (canLeave.current()) onClose(); };
  useEffect(() => { if (!section) panel.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus(); else panel.current?.focus(); }, [section]);
  if (!allowed) return null;
  return <div className="fixed inset-0 z-[120] flex items-start justify-center bg-slate-950/25 px-3 pt-[12vh]" onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) close(); }}>
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Editare rapidă din căutare" className="flex max-h-[76dvh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl" onKeyDown={event => {
      if (!panel.current?.contains(event.target as Node)) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); back(); return; }
      if (!section && ['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Enter'].includes(event.key)) {
        event.preventDefault(); event.stopPropagation();
        const buttons = Array.from(panel.current.querySelectorAll<HTMLButtonElement>('[role=menuitem]'));
        const index = Math.max(0, buttons.indexOf(document.activeElement as HTMLButtonElement));
        if (event.key === 'ArrowLeft') close();
        else if (event.key === 'ArrowRight' || event.key === 'Enter') buttons[index]?.click();
        else buttons[(index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length]?.focus();
      }
      if (event.key === 'Tab') {
        const controls = Array.from(panel.current.querySelectorAll<HTMLElement>('input,select,textarea,button')).filter(node => !node.matches(':disabled') && node.getClientRects().length);
        if (!controls.includes(document.activeElement as HTMLElement)) { event.preventDefault(); (event.shiftKey ? controls.at(-1) : controls[0])?.focus(); }
        else if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
      }
    }}>
      <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
        <button type="button" onClick={back} aria-label="Înapoi în meniul rapid" className="rounded-md border px-2 py-1 text-sm">←</button>
        <div className="min-w-0 flex-1"><h2 className="break-words text-sm font-bold text-slate-800">{result.number ? `#${result.number} · ` : ''}{result.title}</h2><p className="text-xs text-slate-500">{section ? actions.find(action => action.id === section)?.label : 'Acțiuni rapide'}{!editable ? ' · Doar vizualizare' : ''}</p></div>
        <button type="button" onClick={close} aria-label="Închide meniul rapid" className="rounded-md px-2 py-1 text-slate-500">✕</button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-3">
        {!section ? <div role="menu" aria-label="Acțiuni pentru rezultatul selectat" className="space-y-1">{items.map(action => <button key={action.id} type="button" role="menuitem" onClick={() => setSection(action.id)} className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-indigo-50 focus:bg-indigo-50 focus:outline-none"><span>{action.label}</span><span>→</span></button>)}{issuesEnabled && <button type="button" role="menuitem" onClick={() => { if (canLeave.current() && openWorkflowIssueForm(result.type === 'comanda' ? result.recordId || result.id : undefined)) onClose(); }} className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50 focus:bg-rose-50 focus:outline-none"><span>Semnalează problemă</span><span>→</span></button>}{result.type === 'comanda' && <WorkflowIssueResolveButton orderId={result.recordId || result.id} onResolved={onSaved} />}</div> : <QuickEditor key={section} id={result.recordId || result.id} section={section} editable={editable} canLeave={canLeave} onSaved={onSaved} />}
      </div>
      <p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-500">{section ? 'Tab: următorul câmp · Ctrl+Enter: salvează · Esc: înapoi' : '↑ ↓ selectează · → / Enter deschide · ← / Esc revine la căutare'}</p>
    </div>
  </div>;
}

function QuickEditor({ id, section, editable, canLeave, onSaved }: { id: string; section: QuickSection; editable: boolean; canLeave: MutableRefObject<() => boolean>; onSaved: () => void }) {
  const [data, setData] = useState<{ record: QuickRecord; statuses: { slug: string; nume: string }[]; formats: QuickFormat[] } | null>(null);
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(), options = { requestKey: null, signal: controller.signal };
    const material = ['price', 'unit', 'formats'].includes(section);
    void Promise.all([
      pb.collection(material ? 'materiale' : 'comenzi').getOne(id, options),
      section === 'status' ? pb.collection('workflow_statuses').getFullList({ ...options, sort: 'ordine', fields: 'id,slug,nume' }) : Promise.resolve([]),
      section === 'formats' ? pb.collection('formate').getFullList({ ...options, filter: pb.filter('material_id = {:id}', { id }), sort: 'nume' }) : Promise.resolve([]),
    ]).then(([record, statuses, formats]) => {
      if (!controller.signal.aborted) setData({ record, statuses: statuses.map(row => ({ slug: row.slug, nume: row.nume })), formats: formats.map(row => ({ id: row.id, nume: row.nume, factor: String(row.factor_conversie ?? ''), existing: true, removed: false })) });
    }).catch(() => { if (!controller.signal.aborted) setError('Datele nu au putut fi încărcate.'); });
    return () => controller.abort();
  }, [id, section, attempt]);
  if (error) return <div role="alert" className="text-sm text-rose-700">{error} <button type="button" onClick={() => { setError(''); setAttempt(value => value + 1); }} className="underline">Reîncearcă</button></div>;
  if (!data) return <p role="status" className="p-3 text-sm text-slate-500">Se încarcă…</p>;
  return <QuickForm id={id} section={section} editable={editable} canLeave={canLeave} onSaved={onSaved} {...data} />;
}

function QuickForm({ id, section, editable, record, statuses, formats, canLeave, onSaved }: {
  id: string; section: QuickSection; editable: boolean; record: QuickRecord; statuses: { slug: string; nume: string }[]; formats: QuickFormat[];
  canLeave: MutableRefObject<() => boolean>; onSaved: () => void;
}) {
  const [draft, setDraft] = useState(() => quickDraft(section, record));
  const baseline = useRef(quickDraft(section, record));
  const [rows, setRows] = useState(formats);
  const progress = useRef<WarehouseCreationProgress>({});
  const form = useRef<HTMLFormElement>(null);
  const save = useManualSave(section === 'formats' ? rows : draft, `quick:${id}:${section}`, editable);
  useUnsavedChanges(() => save.isSaving() || save.hasChanges());
  useLayoutEffect(() => {
    canLeave.current = () => !save.isSaving() && (!save.hasChanges() || window.confirm('Ai modificări nesalvate. Renunți la ele?'));
    return () => { canLeave.current = () => true; };
  }, [canLeave, save]);
  useEffect(() => { if (!save.saving) (form.current?.querySelector<HTMLElement>('input:not(:disabled),select:not(:disabled),button:not(:disabled)') || form.current)?.focus(); }, [save.saving]);
  const change = (key: string, value: string) => setDraft(previous => ({ ...previous, [key]: value }));
  const submit = async () => {
    if (!editable || save.saving || !save.dirty) return;
    if (rows.some(row => row.existing && row.removed) && section === 'formats' && !window.confirm('Ștergi formatele marcate? Operațiunea va fi salvată în magazie.')) return;
    const ticket = save.begin(); if (!ticket) return;
    try {
      let notice = 'Salvat.';
      if (section === 'formats') {
        await saveQuickFormats(pb, id, rows, progress.current, editable);
        // Keep recovered IDs when continuing to edit after a successful save.
        const persisted = rows.filter(row => !row.removed).map(row => ({ ...row, id: progress.current[row.id]?.id || row.id, existing: true }));
        setRows(persisted);
        // useManualSave baseline must match the canonical persisted rows.
        save.saved({ ...ticket, signature: saveFingerprint(persisted) }, notice);
      } else {
        const previousStatus = baseline.current.status;
        const saved = await saveQuickFields(pb, id, section, draft, baseline.current, editable);
        baseline.current = { ...draft };
        if (section === 'status' && previousStatus !== draft.status) {
          const context = { titlu: saved.titlu || record.titlu, client: saved.client || record.client, status: statuses.find(status => status.slug === draft.status)?.nume || draft.status };
          const outcomes = await Promise.allSettled([sendFromRule('comanda_status', context, { comandaId: id, link: `/comenzi/${id}` }), sendStatusNotificationRules(id, draft.status, context)]);
          if (outcomes.some(outcome => outcome.status === 'rejected')) notice = 'Status salvat. Unele notificări nu au putut fi trimise.';
        }
        save.saved(ticket, notice);
      }
      onSaved();
      window.dispatchEvent(new CustomEvent(section === 'price' || section === 'unit' || section === 'formats' ? 'magazie-updated' : 'comenzi-updated'));
    } catch (error) { save.failed(ticket, error); }
  };
  const select = (key: string, label: string, options: { key: string; label: string }[]) => <label className="block space-y-1 text-xs font-semibold text-slate-600">{label}<select aria-label={label} className={fieldClass} value={draft[key]} onChange={event => change(key, event.target.value)}>{!options.some(option => option.key === draft[key]) && <option value={draft[key]}>{draft[key] || '— Alege —'}</option>}{options.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}</select></label>;
  return <form ref={form} tabIndex={-1} onSubmit={event => { event.preventDefault(); void submit(); }} onKeyDown={event => { if (event.key === 'Enter' && event.ctrlKey) { event.preventDefault(); void submit(); } }} className="space-y-3">
    <fieldset disabled={!editable || save.saving} className="min-w-0 space-y-3">
      {section === 'status' && select('status', 'Status comandă', statuses.map(status => ({ key: status.slug, label: status.nume })))}
      {section === 'deadline' && <><label className="block space-y-1 text-xs font-semibold text-slate-600">Deadline<input aria-label="Deadline" type="date" className={fieldClass} value={draft.date} onChange={event => change('date', event.target.value)} /></label>{select('type', 'Tip deadline', [{ key: 'fix', label: 'Fix' }, { key: 'estimat', label: 'Estimat' }, { key: 'in_transe', label: 'În tranșe' }, { key: 'tbd', label: 'De stabilit' }])}</>}
      {section === 'flux' && QUICK_FLUX.map(item => <div key={item.key}>{select(item.key, item.label, FLUX_STATES)}</div>)}
      {section === 'files' && (['production', 'print'] as const).map(key => <div key={key}><label className="block space-y-1 text-xs font-semibold text-slate-600">{key === 'print' ? 'Fișiere print' : 'Fișiere tăiere și prelucrare'}<input aria-label={key === 'print' ? 'Fișiere print' : 'Fișiere tăiere și prelucrare'} className={fieldClass} value={draft[key]} onChange={event => change(key, event.target.value)} /></label><div className="mt-1 flex flex-wrap gap-1"><ServerPathBrowseButton value={draft[key]} onSelect={path => change(key, path)} purpose={key === 'print' ? 'print' : 'production'} disabled={!editable || save.saving} /><button type="button" className="rounded border px-2 text-xs" onClick={() => void navigator.clipboard.writeText(draft[key])}>Copiază</button></div></div>)}
      {section === 'price' && <><label className="block space-y-1 text-xs font-semibold text-slate-600">Preț pe unitatea de bază ({record.unitate_masura || '—'})<input aria-label="Preț material" className={fieldClass} inputMode="decimal" value={draft.price} onChange={event => change('price', event.target.value)} /></label>{select('currency', 'Monedă', [{ key: 'EUR', label: 'EUR' }, { key: 'RON', label: 'RON' }])}</>}
      {section === 'unit' && <>{select('unit', 'Unitate de bază', MATERIAL_UNITS.map(unit => ({ key: unit, label: unit })))}<p className="text-xs text-amber-800">Corectează eticheta unității. Stocul, prețul și factorii formatelor păstrează valorile numerice existente.</p></>}
      {section === 'formats' && <><p className="text-xs text-slate-500">Formatele proprii materialului. Formatele noi pornesc cu stoc 0. Asocierile cu catalogul comun se gestionează în magazie.</p>{rows.filter(row => !row.removed).map(row => <div key={row.id} className="space-y-2 rounded-lg border border-slate-200 p-2">
        {row.existing ? <p className="text-sm font-semibold">{row.nume} <span className="text-xs font-normal text-slate-500">· factor {row.factor}</span></p> : <><input aria-label="Denumire format nou" className={fieldClass} placeholder="Denumire format" value={row.nume} onChange={event => setRows(previous => previous.map(item => item.id === row.id ? { ...item, nume: event.target.value } : item))} /><input aria-label="Factor format nou" className={fieldClass} inputMode="decimal" placeholder="Factor conversie în unitatea de bază" value={row.factor} onChange={event => setRows(previous => previous.map(item => item.id === row.id ? { ...item, factor: event.target.value } : item))} /></>}
        <button type="button" aria-label={`Șterge format ${row.nume || 'nou'}`} className="text-xs text-rose-700 underline" onClick={() => { setRows(previous => previous.map(item => item.id === row.id ? { ...item, removed: true } : item)); requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('input:not(:disabled),button:not(:disabled)')?.focus()); }}>Marchează pentru ștergere</button>
      </div>)}{rows.some(row => row.removed) && <p className="text-xs text-amber-800">{rows.filter(row => row.removed).length} formate vor fi eliminate la salvare. <button type="button" className="underline" onClick={() => setRows(previous => previous.map(row => ({ ...row, removed: false })))}>Anulează marcarea</button></p>}<button type="button" onClick={() => { setRows(previous => [...previous, { id: crypto.randomUUID(), nume: '', factor: '', existing: false, removed: false }]); requestAnimationFrame(() => { const fields = form.current?.querySelectorAll<HTMLInputElement>(trSelector('input[aria-label="Denumire format nou"]')); fields?.[fields.length - 1]?.focus(); }); }} className="rounded-md border border-indigo-200 px-3 py-2 text-xs font-semibold text-indigo-700">+ Format nou</button></>}
    </fieldset>
    {editable && <button type="submit" disabled={!save.dirty || save.saving} className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">{save.saving ? 'Se salvează…' : 'Salvează'}</button>}
    <SaveFeedback {...save} />
  </form>;
}

export default function SearchQuickActions(props: ComponentProps<typeof SearchQuickActionsContent>) {
  return <FeatureGate id="searchQuickActions"><SearchQuickActionsContent {...props} /></FeatureGate>;
}
