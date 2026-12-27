"use client";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Edit2, LockKeyhole, Plus, RefreshCw, Save, Shuffle, Trash2, X } from 'lucide-react';
import pb from '@/lib/pocketbase';
import Sidebar from '@/components/Sidebar';
import SaveFeedback from '@/components/ui/SaveFeedback';
import { usePermissions } from '@/hooks/usePermissions';
import { useSetariFirma } from '@/hooks/useSetariFirma';
import useManualSave from '@/hooks/useManualSave';
import useSaveAction from '@/hooks/useSaveAction';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import { useLanguage } from '@/context/LanguageContext';
import { deleteWorkflowDefinition, isProtectedDefinition, saveWorkflowDefinition, sortWorkflowDefinitions, workflowForm, workflowPayload, WORKFLOW_COLORS, type WorkflowDefinition, type WorkflowKind } from '@/lib/workflowDefinitions';

const COPY = {
  ro: {
    title: 'Statusuri și priorități', subtitle: 'Gestionează denumirile, culorile și ordinea folosite în comenzi.', status: 'Statusuri', prioritate: 'Priorități',
    addStatus: 'Adaugă status', addPriority: 'Adaugă prioritate', edit: 'Editează', remove: 'Șterge', refresh: 'Reîncarcă lista', loading: 'Se încarcă definițiile…', denied: 'Nu ai acces la această secțiune.', readonly: 'Ai acces doar pentru vizualizare.',
    empty: 'Nu există definiții în această categorie.', select: 'Alege o definiție pentru editare sau adaugă una nouă.', newStatus: 'Status nou', newPriority: 'Prioritate nouă', name: 'Denumire', code: 'Cod', codeHint: 'Codul existent este păstrat, fiind folosit în comenzi și configurări.', automatic: 'Se generează din denumire', order: 'Ordine în listă', level: 'Nivel prioritate', orderHint: 'Ordinea stabilește poziția în liste; nivelul indică prioritatea.',
    color: 'Culoare', random: 'Culoare aleatorie', preview: 'Previzualizare', system: 'Definiție de sistem', systemHint: 'Poți modifica denumirea și culoarea; codul și protecția se păstrează.', save: 'Salvează', cancel: 'Închide editorul', discard: 'Ai modificări nesalvate. Renunți la ele?', confirmDelete: 'Ștergi definiția', saved: 'Definiția a fost salvată.', deleted: 'Definiția a fost ștearsă.', retry: 'Reîncearcă ștergerea', error: 'Lista nu a putut fi încărcată. Reîncearcă.', colorNames: ['Albastru', 'Verde', 'Galben', 'Roșu', 'Mov', 'Portocaliu', 'Gri', 'Indigo'],
  },
  en: {
    title: 'Statuses and priorities', subtitle: 'Manage the names, colors and order used in orders.', status: 'Statuses', prioritate: 'Priorities',
    addStatus: 'Add status', addPriority: 'Add priority', edit: 'Edit', remove: 'Delete', refresh: 'Reload list', loading: 'Loading definitions…', denied: 'You do not have access to this section.', readonly: 'You have view-only access.',
    empty: 'There are no definitions in this category.', select: 'Choose a definition to edit or add a new one.', newStatus: 'New status', newPriority: 'New priority', name: 'Name', code: 'Code', codeHint: 'Existing codes are retained because orders and settings reference them.', automatic: 'Generated from the name', order: 'List order', level: 'Priority level', orderHint: 'Order sets the position in lists; level indicates priority.',
    color: 'Color', random: 'Random color', preview: 'Preview', system: 'System definition', systemHint: 'You can change its name and color; its code and protection are retained.', save: 'Save', cancel: 'Close editor', discard: 'You have unsaved changes. Discard them?', confirmDelete: 'Delete definition', saved: 'The definition was saved.', deleted: 'The definition was deleted.', retry: 'Retry deletion', error: 'The list could not be loaded. Please retry.', colorNames: ['Blue', 'Green', 'Yellow', 'Red', 'Purple', 'Orange', 'Gray', 'Indigo'],
  },
};
const isCssColor = (color: string) => /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(color) || /^(?:rgb|hsl)a?\(/.test(color);
function Preview({ color, name }: { color: string; name: string }) {
  return <span className={`inline-block max-w-full break-words rounded-md border px-2.5 py-1 text-xs font-semibold ${isCssColor(color) ? 'border-transparent' : color || 'bg-slate-100 text-slate-700'}`} style={isCssColor(color) ? { backgroundColor: color, color: '#fff' } : undefined}>{name}</span>;
}
const input = 'mt-1 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-500';

export default function AdminStatusPage() {
  const { locale } = useLanguage(), copy = COPY[locale === 'en' ? 'en' : 'ro'];
  const { can, loading: drepturiInCurs } = usePermissions(), setari = useSetariFirma(), permissionsLoading = drepturiInCurs || !setari.incarcat, access = setari.poate('statusuri') ? 'edit' : can('zona_admin');
  const [activeTab, setActiveTab] = useState<WorkflowKind>('status');
  const [lists, setLists] = useState<Record<WorkflowKind, WorkflowDefinition[]>>({ status: [], prioritate: [] });
  const [loading, setLoading] = useState(true), [loadError, setLoadError] = useState(''), [reload, setReload] = useState(0);
  const [visible, setVisible] = useState(false), [currentId, setCurrentId] = useState<string | null>(null), [session, setSession] = useState(0);
  const [form, setForm] = useState(() => workflowForm('status'));
  const save = useManualSave(form, `workflow:${session}`, visible && access === 'edit');
  const deletion = useSaveAction(), createId = useRef(''), formElement = useRef<HTMLFormElement>(null);
  const deleteAttempts = useRef(new Set<string>());
  const busy = save.saving || deletion.saving;
  const selection = useRef({ kind: activeTab, id: currentId });
  useLayoutEffect(() => { selection.current = { kind: activeTab, id: currentId }; }, [activeTab, currentId]);
  useUnsavedChanges(() => save.hasChanges() || save.isSaving() || deletion.saving, copy.discard);

  useEffect(() => {
    if (permissionsLoading || access === 'none') return;
    let live = true;
    (async () => {
      setLoading(true); setLoadError('');
      try {
        const [statuses, priorities] = await Promise.all([
          pb.collection('workflow_statuses').getFullList<WorkflowDefinition>({ sort: 'created', requestKey: null }),
          pb.collection('workflow_priorities').getFullList<WorkflowDefinition>({ sort: 'created', requestKey: null }),
        ]);
        if (live) setLists({ status: sortWorkflowDefinitions('status', statuses), prioritate: sortWorkflowDefinitions('prioritate', priorities) });
      } catch { if (live) setLoadError(copy.error); }
      finally { if (live) setLoading(false); }
    })();
    return () => { live = false; };
  }, [permissionsLoading, access, reload, copy.error]);
  useEffect(() => {
    if (visible) { formElement.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); formElement.current?.querySelector<HTMLInputElement>('input')?.focus(); }
  }, [session, visible]);

  const canLeave = () => !busy && (!save.hasChanges() || window.confirm(copy.discard));
  const closeEditor = () => { if (canLeave()) { setVisible(false); save.clearMessage(); } };
  const changeTab = (kind: WorkflowKind) => { if (kind !== activeTab && canLeave()) { setVisible(false); save.clearMessage(); setActiveTab(kind); } };
  const openEditor = (record?: WorkflowDefinition) => {
    if (access !== 'edit' || !canLeave()) return;
    setCurrentId(record?.id || null); setSession(value => value + 1);
    createId.current = crypto.randomUUID().replace(/-/g, '').slice(0, 15);
    const nextOrder = Math.max(0, ...lists[activeTab].map(item => item.ordine ?? (activeTab === 'prioritate' ? item.nivel ?? 0 : 0))) + 10;
    setForm(workflowForm(activeTab, record, nextOrder)); setVisible(true);
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (access !== 'edit' || busy || save.isSaving()) return;
    const record = currentId ? lists[activeTab].find(item => item.id === currentId) : undefined;
    let normalized;
    try { normalized = workflowPayload(activeTab, form, record).normalized; }
    catch (error) { save.failed(null, error); return; }
    const ticket = save.begin(normalized); if (!ticket) return;
    setForm(normalized);
    try {
      const saved = await saveWorkflowDefinition(pb, activeTab, normalized, currentId, createId.current);
      setLists(previous => ({ ...previous, [activeTab]: sortWorkflowDefinitions(activeTab, [...previous[activeTab].filter(item => item.id !== saved.id), saved]) }));
      setCurrentId(saved.id); save.saved(ticket, copy.saved);
    } catch (error) { save.failed(ticket, error); }
  };
  const remove = async (record: WorkflowDefinition) => {
    if (access !== 'edit' || busy || isProtectedDefinition(activeTab, record) || !window.confirm(`${copy.confirmDelete} „${record.nume}”?`)) return;
    const kind = activeTab;
    deleteAttempts.current.add(`${kind}:${record.id}`);
    await deletion.run(`${kind}:${record.id}`, locale === 'en' ? 'Deleting definition' : 'Ștergerea definiției', async () => {
      await deleteWorkflowDefinition(pb, kind, record.id);
      setLists(previous => ({ ...previous, [kind]: previous[kind].filter(item => item.id !== record.id) }));
      if (selection.current.kind === kind && selection.current.id === record.id) { setVisible(false); save.clearMessage(); }
    });
  };
  const current = lists[activeTab].find(item => item.id === currentId);
  const protectedRecord = current && isProtectedDefinition(activeTab, current);

  return <div className="flex min-h-screen bg-slate-50"><Sidebar /><main className="w-full min-w-0 p-4 pb-24 md:ml-64 md:p-8">
    <div className="mx-auto max-w-6xl space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-2xl font-bold text-slate-800">{copy.title}</h1><p className="mt-1 text-sm text-slate-500">{copy.subtitle}</p></div><button type="button" aria-label={copy.refresh} title={copy.refresh} disabled={busy || loading || access === 'none'} onClick={() => setReload(value => value + 1)} className="rounded-lg border bg-white p-2 text-slate-500 disabled:opacity-40"><RefreshCw size={17} /></button></header>
      {permissionsLoading ? <p role="status" className="p-4 text-sm text-slate-500">{copy.loading}</p> : access === 'none' ? <p role="alert" className="rounded-lg border bg-white p-4 text-sm text-slate-600">{copy.denied}</p> : <>
        {access === 'view' && <p className="text-xs text-slate-500">{copy.readonly}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3"><div role="tablist" aria-label={copy.title} className="flex gap-1 rounded-lg bg-slate-100 p-1">{(['status', 'prioritate'] as const).map(kind => <button key={kind} type="button" role="tab" aria-selected={activeTab === kind} disabled={busy} onClick={() => changeTab(kind)} className={`rounded-md px-3 py-2 text-sm font-semibold transition ${activeTab === kind ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{copy[kind]} <span className="ml-1 text-xs opacity-60">{lists[kind].length}</span></button>)}</div>{access === 'edit' && <button type="button" disabled={busy || loading || !!loadError} onClick={() => openEditor()} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"><Plus size={16} />{activeTab === 'status' ? copy.addStatus : copy.addPriority}</button>}</div>
        {loadError && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{loadError}<button type="button" onClick={() => setReload(value => value + 1)} className="ml-2 font-semibold underline">{copy.refresh}</button></div>}
        {(deletion.saving || deletion.error || deletion.savedAt) && <div aria-label="Stare ștergere"><SaveFeedback {...deletion} message={!deletion.saving && !deletion.error && deletion.message ? copy.deleted : ''} onDismiss={() => { for (const key of deleteAttempts.current) deletion.clearFailure(key); deletion.clearMessage(); }} />{deletion.error && <button type="button" disabled={busy || save.dirty} onClick={() => void deletion.retry()} className="mt-1 text-xs font-semibold text-indigo-700 disabled:opacity-40">{copy.retry}</button>}</div>}
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
          <section role="tabpanel" aria-label={copy[activeTab]} className="min-w-0 self-start overflow-hidden rounded-xl border border-slate-200 bg-white">
            {loading ? <p role="status" className="p-5 text-sm text-slate-500">{copy.loading}</p> : !lists[activeTab].length ? <p className="p-5 text-sm text-slate-500">{copy.empty}</p> : <ul className="divide-y divide-slate-100">{lists[activeTab].map(record => <li key={record.id} data-definition-id={record.id} className={`flex min-w-0 items-start gap-3 p-3 ${visible && record.id === currentId ? 'bg-indigo-50/60' : ''}`}>
              <span className="w-8 shrink-0 pt-1 text-center font-mono text-xs text-slate-400" title={copy.order}>{record.ordine ?? '—'}</span><div className="min-w-0 flex-1"><Preview name={record.nume} color={record.culoare} /><p className="mt-1 break-all font-mono text-[11px] text-slate-400">{record.slug}</p>{activeTab === 'prioritate' && <p className="mt-1 text-xs text-slate-500">{copy.level}: {record.nivel ?? '—'}</p>}</div>
              <div className="flex shrink-0 items-center gap-1">{isProtectedDefinition(activeTab, record) && <LockKeyhole size={14} className="m-2 text-slate-400" aria-label={copy.system} />}{access === 'edit' && <><button type="button" disabled={busy || !!loadError} aria-label={`${copy.edit} ${record.nume}`} onClick={() => openEditor(record)} className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-40"><Edit2 size={16} /></button>{!isProtectedDefinition(activeTab, record) && <button type="button" disabled={busy || !!loadError} aria-label={`${copy.remove} ${record.nume}`} onClick={() => void remove(record)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"><Trash2 size={16} /></button>}</>}</div>
            </li>)}</ul>}
          </section>
          {visible && access === 'edit' ? <form ref={formElement} onSubmit={event => void submit(event)} aria-label="Editor definiție" className="min-w-0 self-start rounded-xl border border-slate-200 bg-white p-4 lg:sticky lg:top-4"><div className="mb-3 flex items-start justify-between gap-2"><h2 className="text-base font-semibold text-slate-800">{currentId ? `${copy.edit} ${copy[activeTab].toLowerCase()}` : activeTab === 'status' ? copy.newStatus : copy.newPriority}</h2><button type="button" disabled={busy} aria-label={copy.cancel} onClick={closeEditor} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X size={17} /></button></div>
            <SaveFeedback {...save} message={save.dirty ? save.message : ''} onDismiss={save.clearMessage} />
            <fieldset disabled={save.saving} className="mt-3 min-w-0 space-y-3 disabled:opacity-60">
              <label className="block text-xs font-semibold text-slate-600">{copy.name}<input required aria-label={copy.name} value={form.nume} onChange={event => setForm(previous => ({ ...previous, nume: event.target.value }))} className={input} /></label>
              <label className="block text-xs font-semibold text-slate-600">{copy.code}<input aria-label={copy.code} readOnly={!!currentId} placeholder={copy.automatic} value={form.slug} onChange={event => setForm(previous => ({ ...previous, slug: event.target.value }))} className={`${input} font-mono`} /></label>{currentId && <p className="text-[11px] leading-relaxed text-slate-400">{copy.codeHint}</p>}
              <div className={`grid gap-3 ${activeTab === 'prioritate' ? 'grid-cols-2' : ''}`}><label className="block text-xs font-semibold text-slate-600">{copy.order}<input required type="number" step="any" aria-label={copy.order} value={form.ordine} onChange={event => setForm(previous => ({ ...previous, ordine: event.target.value }))} className={input} /></label>{activeTab === 'prioritate' && <label className="block text-xs font-semibold text-slate-600">{copy.level}<input required type="number" min={Math.min(1, current?.nivel ?? 1)} step="any" aria-label={copy.level} value={form.nivel} onChange={event => setForm(previous => ({ ...previous, nivel: event.target.value }))} className={input} /></label>}</div>{activeTab === 'prioritate' && <p className="text-[11px] text-slate-400">{copy.orderHint}</p>}
              <div><p className="mb-2 text-xs font-semibold text-slate-600">{copy.color}</p><div className="flex flex-wrap items-center gap-2">{WORKFLOW_COLORS.map((color, index) => <button key={color.hex} type="button" aria-label={`${copy.color}: ${copy.colorNames[index]}`} aria-pressed={form.culoare === color.hex || form.culoare === color.legacy} onClick={() => setForm(previous => ({ ...previous, culoare: color.hex }))} style={{ backgroundColor: color.hex }} className={`h-7 w-7 rounded-full border-2 ${form.culoare === color.hex || form.culoare === color.legacy ? 'border-slate-700 ring-2 ring-slate-200' : 'border-white'}`} />)}<input type="color" aria-label={copy.color} value={/^#[\da-f]{6}$/i.test(form.culoare) ? form.culoare : '#64748b'} onChange={event => setForm(previous => ({ ...previous, culoare: event.target.value }))} className="h-8 w-9 rounded border p-0.5" /><button type="button" aria-label={copy.random} title={copy.random} onClick={() => setForm(previous => ({ ...previous, culoare: `#${Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0')}` }))} className="rounded-lg border p-1.5 text-slate-500"><Shuffle size={15} /></button></div></div>
              <div className="rounded-lg bg-slate-50 p-3"><p className="mb-2 text-[11px] text-slate-400">{copy.preview}</p><Preview name={form.nume || copy.name} color={form.culoare} /></div>
              {protectedRecord && <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800"><LockKeyhole size={14} className="mt-0.5 shrink-0" />{copy.systemHint}</p>}
              <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"><Save size={15} />{copy.save}</button>
            </fieldset>
          </form> : <p className="rounded-xl border border-dashed border-slate-200 p-5 text-sm text-slate-400">{copy.select}</p>}
        </div>
      </>}
    </div>
  </main></div>;
}
