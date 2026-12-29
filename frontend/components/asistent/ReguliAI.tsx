"use client";
import { useRef, useState } from 'react';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { Avertizare, Buton, Comutator, Dialog, Intrare, Text } from '@/components/ui/Baza';
import { useAuth } from '@/context/AuthProvider';
import { mesajEroare } from '@/lib/apel';
import { BUILTIN_QUOTE_RULES, exportQuoteRules, importQuoteRules, NUME_REGULI, restoreQuoteRules, type QuickQuoteRules } from '@/lib/asistent/reguli';
import { asistent, descarca } from './fisiere';

/** Regulile sunt ale firmei: le respectă orice analiză, oricine ar porni-o. */
export default function ReguliAI({ reguli, scrise, onInchide, onSalvat }: { reguli: QuickQuoteRules; scrise: boolean; onInchide: () => void; onSalvat: (r: QuickQuoteRules) => void }) {
  const [r, setR] = useState(reguli), [ocupat, setOcupat] = useState(false), [eroare, setEroare] = useState(''), { user } = useAuth(), fisier = useRef<HTMLInputElement>(null);
  const vechi = (() => { try { const v = ((typeof user?.table_config === 'string' ? JSON.parse(user.table_config) : user?.table_config) as { quickQuoteRulesV1?: { rules?: unknown } } | undefined)?.quickQuoteRulesV1?.rules; return v ? restoreQuoteRules(v) : null; } catch { return null; } })();
  const custom = (id: string, x: Partial<QuickQuoteRules['custom'][number]>) => setR(v => ({ ...v, custom: v.custom.map(c => c.id === id ? { ...c, ...x } : c) }));
  const salveaza = async () => { setOcupat(true); setEroare(''); try { onSalvat((await asistent<{ reguli: QuickQuoteRules }>('reguli', { reguli: r })).reguli); } catch (e) { setEroare(mesajEroare(e)); setOcupat(false); } };
  return <Dialog lat titlu="Regulile cotațiilor AI" descriere="Sunt ale firmei și se aplică la fiecare analiză. În răspuns vezi, pentru fiecare regulă, cum a fost respectată." onInchide={onInchide} actiuni={<><Buton onClick={onInchide}>Renunță</Buton><Buton fel="principal" ocupat={ocupat} onClick={() => void salveaza()}>Salvează regulile</Buton></>}>
    <Avertizare ton="red">{eroare}</Avertizare>
    {vechi && !scrise && <Avertizare ton="blue"><p>Ai reguli din varianta veche a cotațiilor.</p><Buton mic className="mt-2" onClick={() => setR(vechi)}>Preia-le aici</Buton></Avertizare>}
    <section><h3 className="mb-1 text-sm font-semibold text-slate-900">Reguli gata făcute</h3><ul className="divide-y divide-slate-100">{BUILTIN_QUOTE_RULES.map(k => <li key={k} className="flex items-start gap-3 py-2.5"><span className="mt-0.5"><Comutator eticheta={NUME_REGULI[k].nume} pornit={!!r[k]} onSchimba={v => setR(x => ({ ...x, [k]: v }))}/></span><div className="min-w-0 flex-1"><p className="text-sm font-medium text-slate-800">{NUME_REGULI[k].nume}</p><p className="text-xs text-slate-500">{NUME_REGULI[k].ajutor}</p></div>
      {k === 'marginEnabled' && r.marginEnabled && <label className="flex items-center gap-1 text-sm"><Intrare type="number" min={0} max={100} aria-label="Procentul rezervei" value={r.marginPercent} onChange={e => setR(x => ({ ...x, marginPercent: Number(e.target.value) }))} className="!w-20 text-right"/>%</label>}
      {k === 'laborEnabled' && r.laborEnabled && <Intrare type="number" min={1} max={100} aria-label="Oameni în echipă" value={r.laborPeople} onChange={e => setR(x => ({ ...x, laborPeople: Number(e.target.value) }))} className="!w-20 text-right"/>}</li>)}</ul></section>
    <section><h3 className="mb-1 text-sm font-semibold text-slate-900">Regulile tale</h3><p className="mb-2 text-xs text-slate-500">Scrie-le ca pentru un coleg nou: „La casete folosim LED 6500K”, „Montajul în București se face cu doi oameni”.</p>
      <ul className="space-y-2">{r.custom.map((c, i) => <li key={c.id} className="flex items-start gap-3"><span className="mt-2.5"><Comutator eticheta={`Regula ${i + 1}`} pornit={c.enabled} onSchimba={enabled => custom(c.id, { enabled })}/></span><div className="min-w-0 flex-1"><Text rows={2} maxLength={2000} aria-label={`Textul regulii ${i + 1}`} value={c.text} onChange={e => custom(c.id, { text: e.target.value })}/>{r.categories?.find(x => x.id === c.categoryId) && <span className="text-xs text-slate-500">{r.categories.find(x => x.id === c.categoryId)!.name}</span>}</div><button type="button" aria-label={`Șterge regula ${i + 1}`} onClick={() => setR(v => ({ ...v, custom: v.custom.filter(x => x.id !== c.id) }))} className="mt-2 p-1 text-slate-400 hover:text-red-600"><Trash2 size={16}/></button></li>)}</ul>
      <div className="mt-3 flex flex-wrap gap-2"><Buton mic icon={Plus} onClick={() => setR(v => ({ ...v, custom: [...v.custom, { id: crypto.randomUUID?.() || String(Date.now()), text: '', enabled: true }] }))}>Adaugă o regulă</Buton><Buton mic fel="discret" icon={Upload} onClick={() => fisier.current?.click()}>Încarcă din fișier</Buton><Buton mic fel="discret" icon={Download} onClick={() => descarca(exportQuoteRules(r), 'reguli-cotatii.json', 'application/json')}>Descarcă</Buton><input ref={fisier} type="file" accept=".json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) try { setR(importQuoteRules(await f.text())); setEroare(''); } catch (x) { setEroare(mesajEroare(x)); } }}/></div></section>
  </Dialog>;
}
