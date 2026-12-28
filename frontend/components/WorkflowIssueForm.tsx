"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import pb from '@/lib/pocketbase';
import useManualSave from '@/hooks/useManualSave';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import SaveFeedback from '@/components/ui/SaveFeedback';
import { ISSUE_CATEGORIES, issueUserName, localIssueDate, newWorkflowIssue, workflowIssueRequest, type IssueUser, type WorkflowIssue, type IssueRecipientGroups } from '@/lib/workflowIssues';

const input = 'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm disabled:opacity-50';
type Order = { id: string; client: string; titlu: string; ibee_id?: string; numar?: string };
const orderName = (order: Order) => [order.ibee_id ? '#'+order.ibee_id : '', order.client, order.titlu].filter(Boolean).join(' · ');

export default function WorkflowIssueForm({ users, defaultOrder, onClose, onCreated }: { users: IssueUser[]; defaultOrder: string; onClose: () => void; onCreated: (issue: WorkflowIssue) => void }) {
  const [draft, setDraft] = useState({ title: '', description: '', category: 'other', severity: 'normal', owner: '', escalate_to: '', response_due: localIssueDate(''), asap: false, order_ref: defaultOrder, watchers: [] as string[] });
  const [orderQuery, setOrderQuery] = useState(''), [orders, setOrders] = useState<Order[]>([]), [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [sort, setSort] = useState({ field: 'created', desc: true }), [searching, setSearching] = useState(false), [searchError, setSearchError] = useState('');
  const [groups, setGroups] = useState<IssueRecipientGroups>({ groups: [], revision: 0 }), [groupName, setGroupName] = useState(''), [groupBusy, setGroupBusy] = useState(false), [groupError, setGroupError] = useState(''), [peopleQuery, setPeopleQuery] = useState('');
  const [id] = useState(() => crypto.randomUUID().replaceAll('-', '').slice(0, 15));
  const form = useRef<HTMLFormElement>(null);
  const save = useManualSave(draft, `new-issue:${id}`); useUnsavedChanges(() => save.isSaving() || save.hasChanges());
  const close = () => { if (!save.isSaving() && (!save.hasChanges() || confirm('Renunți la problema nesalvată?'))) onClose(); };
  useEffect(() => { form.current?.querySelector<HTMLElement>('input')?.focus(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    void workflowIssueRequest<IssueRecipientGroups>('/recipient-groups', { signal: controller.signal }).then(setGroups).catch(() => { if (!controller.signal.aborted) setGroupError('Grupurile nu au putut fi încărcate.'); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!defaultOrder) return;
    const controller = new AbortController();
    void pb.collection('comenzi').getOne<Order>(defaultOrder, { fields: 'id,client,titlu,ibee_id,numar', signal: controller.signal, requestKey: null }).then(setSelectedOrder).catch(() => {});
    return () => controller.abort();
  }, [defaultOrder]);
  useEffect(() => {
    if (orderQuery.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true); setSearchError('');
      void pb.collection('comenzi').getList<Order>(1, 30, { filter: pb.filter('status != "cerere" && (titlu ~ {:q} || client ~ {:q} || ibee_id ~ {:q} || numar ~ {:q})', { q: orderQuery.trim() }), fields: 'id,client,titlu,ibee_id,numar', sort: `${sort.desc ? '-' : ''}${sort.field},id`, signal: controller.signal, requestKey: null, skipTotal: true }).then(result => { if (!controller.signal.aborted) setOrders(result.items); }).catch(() => { if (!controller.signal.aborted) setSearchError('Căutarea comenzilor nu a reușit.'); }).finally(() => { if (!controller.signal.aborted) setSearching(false); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [orderQuery, sort]);
  const saveGroup = async (deleteId?: string) => {
    if (groupBusy) return;
    if (deleteId && !confirm('Ștergi acest grup de colegi?')) return;
    setGroupBusy(true); setGroupError('');
    try {
      setGroups(await workflowIssueRequest<IssueRecipientGroups>('/recipient-groups', { method: 'POST', body: { revision: groups.revision, ...(deleteId ? { action: 'delete', id: deleteId } : { action: 'save', name: groupName, members: draft.watchers }) } }));
      if (!deleteId) setGroupName('');
    } catch (failure) {
      setGroupError(failure instanceof Error ? failure.message : 'Grupul nu a putut fi salvat.');
      try { setGroups(await workflowIssueRequest<IssueRecipientGroups>('/recipient-groups')); } catch { /* preserve selection and typed group name */ }
    } finally { setGroupBusy(false); }
  };
  const options = users.map(person => <option key={person.id} value={person.id}>{issueUserName(person)}</option>);
  const change = (key: string, value: string) => setDraft(previous => ({ ...previous, [key]: value }));
  const trapTab = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== 'Tab') return;
    const nodes = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary')).filter(node => node.getClientRects().length > 0);
    if (document.activeElement === (event.shiftKey ? nodes[0] : nodes.at(-1))) { event.preventDefault(); (event.shiftKey ? nodes.at(-1) : nodes[0])?.focus(); }
  };
  return <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/50 p-3" onClick={event => { if (event.target === event.currentTarget) close(); }}><form ref={form} role="dialog" aria-modal="true" aria-label="Semnalează problemă" onSubmit={async event => {
    event.preventDefault(); if (save.saving) return; const ticket = save.begin(); if (!ticket) return;
    try { const issue = await newWorkflowIssue({ ...draft, id, response_due: !draft.asap && draft.response_due ? new Date(draft.response_due).toISOString() : '' }); save.saved(ticket); onCreated(issue); } catch (failure) { save.failed(ticket, failure); }
  }} onKeyDown={event => { trapTab(event); if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } }} className="max-h-[90dvh] w-full max-w-2xl space-y-3 overflow-y-auto overscroll-contain rounded-xl bg-white p-4 shadow-xl">
    <div className="flex items-center justify-between"><h2 className="text-base font-bold">Semnalează problemă</h2><button type="button" aria-label="Închide raportarea" onClick={close}><X size={18} /></button></div>
    <fieldset disabled={save.saving} className="space-y-2">
      <input aria-label="Titlu problemă" required maxLength={180} className={input} placeholder="Ce blochează lucrarea?" value={draft.title} onChange={event => change('title', event.target.value)} />
      <textarea aria-label="Descriere problemă" maxLength={4000} className={input} rows={2} placeholder="Ce lipsește sau ce trebuie corectat? (opțional)" value={draft.description} onChange={event => change('description', event.target.value)} />
      <div className="grid grid-cols-2 gap-2"><label className="text-xs">Categorie<select aria-label="Categorie problemă" className={input} value={draft.category} onChange={event => change('category', event.target.value)}>{Object.entries(ISSUE_CATEGORIES).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label><label className="text-xs">Importanță<select aria-label="Importanță problemă" className={input} value={draft.severity} onChange={event => change('severity', event.target.value)}><option value="normal">Normală</option><option value="critical">Critică</option></select></label></div>
      <label className="block text-xs">Responsabil<select aria-label="Responsabil problemă" required className={input} value={draft.owner} onChange={event => change('owner', event.target.value)}><option value="">— Alege —</option>{options}</select></label>
      <div className="grid gap-2 sm:grid-cols-2"><div className="text-xs"><div className="mb-1 flex items-center justify-between"><span>Preluare până la</span><label className="flex items-center gap-1 font-semibold text-rose-700"><input type="checkbox" aria-label="Preluare ASAP" checked={draft.asap} onChange={event => setDraft(previous => ({ ...previous, asap: event.target.checked }))} />ASAP</label></div>{draft.asap ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-800">Cât mai repede posibil</p> : <input aria-label="Termen de preluare" type="datetime-local" className={input} value={draft.response_due} onChange={event => change('response_due', event.target.value)} />}</div><label className="text-xs">Escaladare către<select aria-label="Coordonator escaladare" className={input} value={draft.escalate_to} onChange={event => change('escalate_to', event.target.value)}><option value="">Fără escaladare automată</option>{options}</select></label></div>
      <p className="text-[11px] text-slate-500">Toți destinatarii deschid și verifică problema înainte să poată continua. ASAP permite escaladarea de la următoarea verificare, dacă ai ales un coordonator.</p>
      <label className="block text-xs">Comandă asociată (opțional)<input aria-label="Caută comanda problemei" className={input} value={orderQuery} onChange={event => { setOrderQuery(event.target.value); setOrders([]); }} placeholder="Număr, client sau titlu…" /></label>
      {orderQuery.trim().length >= 2 && <div className="rounded-lg border border-slate-200 p-2"><div className="mb-1 flex flex-wrap items-center gap-1 text-[11px]"><span>Sortează:</span>{[['created', 'Data creării'], ['termen_limita', 'Deadline'], ['ibee_id', 'IBEE'], ['client', 'Client']].map(([field, label]) => <button key={field} type="button" aria-pressed={sort.field === field} className={`rounded border px-2 py-1 ${sort.field === field ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-slate-200'}`} onClick={() => { setOrders([]); setSort(previous => ({ field, desc: previous.field === field ? !previous.desc : field === 'created' })); }}>{label}{sort.field === field ? sort.desc ? ' ↓' : ' ↑' : ''}</button>)}</div>{searchError ? <p role="alert" className="text-xs text-rose-700">{searchError}</p> : searching ? <p className="text-xs text-slate-500">Se caută…</p> : <ul className="max-h-36 overflow-y-auto">{orders.map(order => <li key={order.id}><button type="button" className="w-full rounded p-2 text-left text-xs hover:bg-indigo-50" onClick={() => { change('order_ref', order.id); setSelectedOrder(order); setOrderQuery(''); }}>{orderName(order)}</button></li>)}{!orders.length && <li className="p-2 text-xs text-slate-500">Nicio comandă găsită.</li>}</ul>}</div>}
      {draft.order_ref && <p className="break-words text-xs text-indigo-700">Comandă selectată: <strong>{selectedOrder ? orderName(selectedOrder) : 'Se încarcă denumirea…'}</strong> <button type="button" onClick={() => { change('order_ref', ''); setSelectedOrder(null); }} className="underline">Elimină</button></p>}
      <details><summary className="cursor-pointer text-xs font-semibold">Informează și alți colegi ({draft.watchers.length})</summary><div className="mt-2 space-y-2">
        {!!groups.groups.length && <div className="grid grid-cols-2 gap-1">{groups.groups.map(group => <div key={group.id} className="flex min-w-0 items-center rounded-lg border border-indigo-100 bg-indigo-50"><button type="button" title={group.name} className="min-w-0 flex-1 truncate px-2 py-1.5 text-left text-xs font-semibold text-indigo-700" onClick={() => setDraft(previous => ({ ...previous, watchers: [...new Set([...previous.watchers, ...group.members.filter(id => users.some(person => person.id === id))])] }))}>{group.name} ({group.members.length})</button><button type="button" disabled={groupBusy} aria-label={`Șterge grupul ${group.name}`} className="px-2 py-1.5 text-slate-400 hover:text-rose-700" onClick={() => void saveGroup(group.id)}>×</button></div>)}</div>}
        <input aria-label="Caută colegi de informat" className={`${input} !py-1.5 !text-xs`} value={peopleQuery} onChange={event => setPeopleQuery(event.target.value)} placeholder="Filtrează colegii…" />
        <div className="grid max-h-44 grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto rounded-lg border border-slate-100 p-2" aria-label="Colegi de informat">{users.filter(person => issueUserName(person).toLocaleLowerCase().includes(peopleQuery.toLocaleLowerCase())).map(person => <label key={person.id} className="flex min-w-0 items-start gap-1.5 text-xs"><input type="checkbox" className="mt-0.5 shrink-0" checked={draft.watchers.includes(person.id)} onChange={event => setDraft(previous => ({ ...previous, watchers: event.target.checked ? [...previous.watchers, person.id] : previous.watchers.filter(id => id !== person.id) }))} /><span className="min-w-0 break-words">{issueUserName(person)}</span></label>)}</div>
        <div className="flex gap-1"><input aria-label="Nume grup colegi" maxLength={40} value={groupName} onChange={event => setGroupName(event.target.value)} className={`${input} !py-1.5 !text-xs`} placeholder="Nume grup: Vânzări, Producție…" /><button type="button" disabled={groupBusy || !groupName.trim() || !draft.watchers.length} onClick={() => void saveGroup()} className="shrink-0 rounded-lg border border-indigo-200 px-2 text-[11px] font-semibold text-indigo-700 disabled:opacity-40">Salvează selecția</button></div>
        <p className="text-[10px] text-slate-500">Grupurile sunt păstrate pentru contul tău. Apăsarea unui grup adaugă colegii la selecția curentă.</p>
        {groupError && <p role="alert" className="text-xs text-rose-700">{groupError}</p>}
      </div></details>
    </fieldset><SaveFeedback {...save} /><button type="submit" disabled={save.saving} className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">{save.saving ? 'Se salvează…' : 'Raportează problema'}</button>
  </form></div>;
}
