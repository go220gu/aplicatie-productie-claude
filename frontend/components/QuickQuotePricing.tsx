"use client";
import { useEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbase';
import { DIRECT_QUOTE_PRICING, restoreQuotePricing, type QuotePricing } from '@/lib/standardProducts';
import { quoteUserSettings } from '@/lib/quickQuoteRuleSharing';

type Preset = { id: string; name: string; client: string; pricing: QuotePricing };
const key = 'quickQuotePricingV1';
function restorePresets(value: unknown): Preset[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 100).flatMap(raw => { try { if (typeof raw?.id !== 'string' || typeof raw.name !== 'string' || typeof raw.client !== 'string') return []; return [{ id: raw.id.slice(0, 80), name: raw.name.slice(0, 120), client: raw.client.slice(0, 300), pricing: restoreQuotePricing(raw.pricing) }]; } catch { return []; } });
}
export default function QuickQuotePricingEditor({ userId, client, value, onChange }: { userId: string; client: string; value?: QuotePricing; onChange: (pricing: QuotePricing | undefined) => void }) {
  const pricing = value || DIRECT_QUOTE_PRICING;
  const [presets, setPresets] = useState<Preset[]>([]), [name, setName] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [number, setNumber] = useState('2');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { let active = true; void pb.collection('users').getOne(userId, { fields: 'id,table_config', requestKey: null }).then(user => { if (active) setPresets(restorePresets(quoteUserSettings(user.table_config)[key])); }).catch(() => { if (active) setMessage('Formulele salvate nu au putut fi încărcate.'); }); return () => { active = false; }; }, [userId]);
  const normalized = client.trim().toLocaleLowerCase('ro');
  const visible = presets.filter(p => p.client.toLocaleLowerCase('ro') === normalized);
  let validation = '';
  if (value) try { restoreQuotePricing(value); } catch (error) { validation = error instanceof Error ? error.message : 'Formulă invalidă.'; }
  const insert = (token: string) => { const field = input.current, start = field?.selectionStart ?? pricing.expression.length, end = field?.selectionEnd ?? start; const text = ` ${token} `; onChange({ ...pricing, expression: pricing.expression.slice(0, start) + text + pricing.expression.slice(end) }); requestAnimationFrame(() => { field?.focus(); field?.setSelectionRange(start + text.length, start + text.length); }); };
  const persist = async (removeId?: string) => {
    setBusy(true); setMessage('');
    try {
      if (!removeId && (!client.trim() || !name.trim())) throw new Error('Completează clientul și numele formulei.');
      if (!removeId) restoreQuotePricing(pricing);
      const user = await pb.collection('users').getOne(userId, { fields: 'id,table_config', requestKey: null }), config = quoteUserSettings(user.table_config), current = restorePresets(config[key]);
      const next = removeId ? current.filter(p => p.id !== removeId) : [...current.filter(p => !(p.client.toLocaleLowerCase('ro') === normalized && p.name === name.trim())), { id: crypto.randomUUID(), name: name.trim(), client: client.trim(), pricing }];
      if (next.length > 100) throw new Error('Poți salva maximum 100 de formule.');
      await pb.collection('users').update(userId, { table_config: { ...config, [key]: next } }, { requestKey: null }); setPresets(next); setName(''); setMessage(removeId ? 'Formula a fost ștearsă.' : `Formula a fost salvată pentru ${client}.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Salvarea formulei a eșuat.'); } finally { setBusy(false); }
  };
  return <section aria-label="Formulă preț de vânzare" className="space-y-2 rounded-xl border border-indigo-100 bg-white p-3 text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-indigo-800">Formulă preț de vânzare</h3><button type="button" className="text-[11px] text-slate-500" onClick={() => onChange({ ...DIRECT_QUOTE_PRICING })}>Reset: cost direct</button></div>
    {!value && <p className="text-[11px] text-slate-500">Cost direct pentru produsele noi. Pentru drafturile vechi se păstrează adaosul existent până alegi o formulă.</p>}
    <div className="flex flex-wrap gap-1">{['materiale', 'procese', 'ambalare', 'multiplicator', '+', '-', '*', '/', '(', ')'].map(token => <button type="button" key={token} className={`rounded border px-2 py-1 ${/^[a-z]/.test(token) ? 'border-indigo-100 bg-indigo-50 text-indigo-700' : 'bg-slate-50'}`} onClick={() => insert(token)}>{token}</button>)}<input aria-label="Constantă pentru formulă" type="number" value={number} step="any" className="w-16 rounded border px-1" onChange={e => setNumber(e.target.value)} /><button type="button" className="rounded border px-2" onClick={() => { if (number !== '' && Number.isFinite(Number(number))) insert(String(Number(number))); }}>+ Număr</button></div>
    <input ref={input} aria-label="Formula de calcul" className="w-full rounded-md border bg-slate-50 px-3 py-2 font-mono text-xs" maxLength={500} value={pricing.expression} onChange={e => onChange({ ...pricing, expression: e.target.value })} />
    <div className="flex flex-wrap items-center gap-3"><label>Multiplicator <input type="number" min="0" max="10000" step="any" value={Number.isFinite(pricing.multiplier) ? pricing.multiplier : ''} onChange={e => onChange({ ...pricing, multiplier: e.target.valueAsNumber })} className="w-20 rounded border px-2 py-1" /></label><label>Discount % <input type="number" min="0" max="100" step="any" value={Number.isFinite(pricing.discount) ? pricing.discount : ''} onChange={e => onChange({ ...pricing, discount: e.target.valueAsNumber })} className="w-20 rounded border px-2 py-1" /></label></div>
    <p className="text-[10px] text-slate-500">Formula se aplică separat fiecărui produs, la costul lotului în moneda aleasă; rezultatul se împarte la cantitate. Multiplicatorul se aplică acolo unde îl inserezi; discountul se aplică la final.</p>
    <details><summary className="cursor-pointer text-[11px] font-semibold text-indigo-700">Formule salvate pentru {client || 'client'}</summary><div className="mt-2 space-y-2">{visible.map(p => <div key={p.id} className="flex items-center justify-between gap-2"><button type="button" className="min-w-0 break-words text-left text-indigo-700" onClick={() => onChange(p.pricing)}>{p.name} · {p.pricing.expression}</button><button type="button" disabled={busy} className="text-rose-600" onClick={() => { if (confirm(`Ștergi formula ${p.name}?`)) void persist(p.id); }}>Șterge</button></div>)}{!visible.length && <p className="text-slate-400">Nu ai formule salvate pentru acest client.</p>}<div className="flex gap-2"><input aria-label="Nume formulă" value={name} maxLength={120} onChange={e => setName(e.target.value)} placeholder="Nume formulă" className="min-w-0 flex-1 rounded border px-2 py-1" /><button type="button" disabled={busy || !!validation || !client.trim()} onClick={() => void persist()} className="rounded border px-2 py-1 font-semibold text-indigo-700 disabled:opacity-40">Salvează pentru client</button></div><p className="text-[10px] text-slate-400">Formulele sunt păstrate în contul tău, separat pentru fiecare client.</p></div></details>
    {(validation || message) && <p role="status" className={validation ? 'text-rose-700' : 'text-slate-500'}>{validation || message}</p>}
  </section>;
}
