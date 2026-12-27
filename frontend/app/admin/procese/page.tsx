"use client";
import { useEffect, useState } from 'react';
import { Trash2, Plus, Save, Search, LoaderCircle } from 'lucide-react';
import pb from '@/lib/pocketbase';
import Sidebar from '@/components/Sidebar';
import PazaSetare from '@/components/PazaSetare';
import { loadProcessCurrency, saveProcessCurrency, processSavePayload, type ProcessCurrency } from '@/lib/processPricing';

type Process = { id: string; nume: string; um: string; pret_implicit: number | null; utilaj_asociat: string };
type Machine = { id: string; nume: string };
const message = (error: unknown) => error instanceof Error ? error.message : 'Salvarea nu a reușit.';
function AdminProcese() {
  const [rows, setRows] = useState<Process[]>([]), [machines, setMachines] = useState<Machine[]>([]), [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true), [saving, setSaving] = useState<string | null>(null), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [currency, setCurrency] = useState<ProcessCurrency>('RON'), [savedCurrency, setSavedCurrency] = useState<ProcessCurrency>('RON');
  const [dirty, setDirty] = useState<string[]>([]), [sidebar, setSidebar] = useState(true), [reload, setReload] = useState(0);
  useEffect(() => {
    let current = true;
    void Promise.all([pb.collection('procese_definitii').getFullList({ sort: 'nume', requestKey: null }), pb.collection('global_tags').getFullList<Machine>({ sort: 'nume', requestKey: null }), loadProcessCurrency(pb)]).then(([processes, machines, currency]) => {
      if (!current) return;
      setRows(processes.map(row => ({ id: row.id, nume: row.nume || '', um: row.um || 'op', pret_implicit: Number(row.pret_implicit) > 0 ? Number(row.pret_implicit) : null, utilaj_asociat: row.utilaj_asociat || '' })));
      setMachines(machines); setCurrency(currency); setSavedCurrency(currency); setDirty([]); setError('');
    }).catch(error => { if (current) setError(message(error)); }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [reload]);
  const patch = (id: string, value: Partial<Process>) => { setRows(current => current.map(row => row.id === id ? { ...row, ...value } : row)); setDirty(current => [...new Set([...current, id])]); setNotice(''); };
  const saveRow = async (row: Process) => {
    const payload = processSavePayload(row);
    const saved = row.id.startsWith('new_') ? await pb.collection('procese_definitii').create(payload, { requestKey: null }) : await pb.collection('procese_definitii').update(row.id, payload, { requestKey: null });
    if (row.id.startsWith('new_') && saved.id) {
      setRows(current => current.map(item => item.id === row.id ? { ...item, id: saved.id } : item));
      setDirty(current => current.map(id => id === row.id ? saved.id : id));
    }
    if (saved.nume !== payload.nume || saved.um !== payload.um || Number(saved.pret_implicit || 0) !== payload.pret_implicit || (saved.utilaj_asociat || '') !== payload.utilaj_asociat) throw new Error(`Procesul „${row.nume}” nu a fost reținut complet. Verifică permisiunile PocketBase.`);
    setRows(current => current.map(item => item.id === row.id || item.id === saved.id ? { ...payload, id: saved.id, pret_implicit: payload.pret_implicit || null } : item));
    setDirty(current => current.filter(id => id !== row.id && id !== saved.id));
  };
  const save = async (row?: Process) => {
    setSaving(row?.id || 'all'); setError(''); setNotice('');
    try {
      const pending = row ? [row] : rows.filter(row => dirty.includes(row.id));
      for (const item of pending) processSavePayload(item);
      if (currency !== savedCurrency) { await saveProcessCurrency(pb, currency); setSavedCurrency(currency); }
      for (const item of pending) await saveRow(item);
      setNotice(row ? 'Procesul a fost salvat.' : 'Modificările au fost salvate.');
    } catch (error) { setError(message(error) + ' Modificările nesalvate rămân în tabel.'); }
    finally { setSaving(null); }
  };
  return <div className="flex min-h-dvh bg-slate-50"><Sidebar onToggle={setSidebar} /><main className={`min-w-0 flex-1 p-4 sm:p-8 ${sidebar ? 'lg:ml-64' : ''}`}>
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3"><h1 className="text-xl font-bold text-slate-900">Configurare servicii</h1><div className="flex flex-wrap items-center gap-2"><label className="relative"><Search size={15} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Caută proces" placeholder="Caută serviciu…" className="rounded-lg border bg-white py-2 pl-9 pr-3 text-sm" value={search} onChange={event => setSearch(event.target.value)} /></label><button type="button" disabled={loading || !!saving || (!dirty.length && currency === savedCurrency)} onClick={() => void save()} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">{saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}Salvează modificările</button></div></header>
    {error && <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error} <button type="button" onClick={() => { if (!dirty.length || confirm('Reîncarci lista și renunți la modificările nesalvate?')) { setLoading(true); setReload(value => value + 1); } }} className="underline">Reîncarcă</button></p>}
    {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    <fieldset disabled={loading || !!saving} className="space-y-4"><section className="rounded-xl border bg-white p-4"><label className="flex flex-wrap items-center gap-3 text-sm font-semibold">Moneda implicită a tarifelor<select aria-label="Monedă implicită procese" value={currency} onChange={event => { setCurrency(event.target.value as ProcessCurrency); setNotice(''); }} className="rounded-lg border px-3 py-2"><option>RON</option><option>EUR</option></select>{currency !== savedCurrency && <span className="text-xs font-normal text-amber-700">Modificare nesalvată</span>}</label><p className="mt-2 text-xs text-slate-500">Setare comună pentru toate tarifele din Configurare servicii, folosită și de AI, produse standardizate și estimările noi. Schimbarea monedei nu convertește sumele existente. Salvează pentru aplicare.</p></section>
    <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full min-w-[760px] text-sm"><thead className="border-b bg-slate-100 text-left text-xs text-slate-500"><tr><th className="p-3">Proces</th><th className="p-3">UM</th><th className="p-3">Preț / UM · {currency}</th><th className="p-3">Departament asociat</th><th className="p-3">Acțiuni</th></tr></thead><tbody>{rows.filter(row => row.nume.toLocaleLowerCase('ro').includes(search.toLocaleLowerCase('ro'))).map(row => <tr key={row.id} className={`border-b ${dirty.includes(row.id) ? 'bg-amber-50/40' : ''}`}><td className="p-2"><input aria-label={`Denumire proces ${row.id}`} className="w-full rounded-md border border-slate-200 p-2" value={row.nume} onChange={event => patch(row.id, { nume: event.target.value })} /></td><td className="w-24 p-2"><input aria-label={`UM proces ${row.id}`} className="w-full rounded-md border border-slate-200 p-2" value={row.um} onChange={event => patch(row.id, { um: event.target.value })} /></td><td className="w-36 p-2"><input aria-label={`Preț proces ${row.id}`} type="number" min="0" step="any" placeholder="Necompletat" className="w-full rounded-md border border-slate-200 p-2 text-right" value={row.pret_implicit ?? ''} onChange={event => patch(row.id, { pret_implicit: event.target.value ? event.target.valueAsNumber : null })} /></td><td className="p-2"><select aria-label={`Departament proces ${row.id}`} className="w-full rounded-md border border-slate-200 p-2" value={row.utilaj_asociat} onChange={event => patch(row.id, { utilaj_asociat: event.target.value })}><option value="">Fără departament</option>{machines.map(machine => <option key={machine.id} value={machine.id}>{machine.nume}</option>)}</select></td><td className="p-2"><div className="flex items-center gap-2"><button type="button" disabled={!dirty.includes(row.id)} onClick={() => void save(row)} className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 disabled:opacity-40"><Save size={14} />Salvează</button><button type="button" aria-label={`Șterge procesul ${row.nume}`} onClick={async () => { if (!confirm(`Ștergi procesul „${row.nume}”?`)) return; setSaving(row.id); setError(''); try { if (!row.id.startsWith('new_')) await pb.collection('procese_definitii').delete(row.id); setRows(current => current.filter(item => item.id !== row.id)); setDirty(current => current.filter(id => id !== row.id)); } catch (error) { setError(message(error)); } finally { setSaving(null); } }} className="rounded-lg p-2 text-slate-400 hover:text-rose-600"><Trash2 size={15} /></button></div></td></tr>)}</tbody></table>
    {loading && <p className="p-5 text-sm text-slate-500">Se încarcă procesele…</p>}
    <button type="button" onClick={() => { const id = `new_${crypto.randomUUID()}`; setRows(current => [...current, { id, nume: '', um: 'op', pret_implicit: null, utilaj_asociat: '' }]); setDirty(current => [...current, id]); setSearch(''); }} className="m-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold text-indigo-700"><Plus size={14} />Adaugă proces</button></div></fieldset>
  </main></div>;
}

export default function Pagina() { return <PazaSetare id="servicii"><AdminProcese/></PazaSetare>; }
