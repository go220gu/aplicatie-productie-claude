"use client";
import { useRef, useState } from 'react';
import { Copy, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { NOTICE_SLUGS } from '@/lib/notificationEvents';
import { CENTER_EVENTS, CONDITION_FIELDS, LISTE_REZUMAT, RECIPIENT_GROUPS, ROLURI_REGULA, centerTemplate, validateCenterSettings, type CenterRule, type Condition } from '@/lib/notificationCenter';
import { regulaImplicita, ZONE_NOTIFICARI } from '@/lib/notificationDefaults';
import { numeOperator, operatori, valoriConditie, ZILE, type NumeReguli } from '@/lib/notificationText';
import { SECTIUNI_ZI } from '@/lib/ziuaMea';
import { Alegere, Avertizare, Buton, Camp, Dialog, Intrare, Text } from '@/components/ui/Baza';

type Eveniment = CenterRule['event'];
const anunt = (e: Eveniment) => Object.hasOwn(NOTICE_SLUGS, e), LA_ORA: Eveniment[] = ['programat', 'rezumat'], CU_MENTIUNI: Eveniment[] = ['comanda_mention', 'chat_mesaj', 'chat_mesaj_rapid', 'comanda_tag_modificat'];
const GRUPE: [string, Eveniment[]][] = [
  ['La o oră fixă', ['rezumat', 'programat']], ...(['cereri', 'comenzi', 'bt', 'livrari'] as const).map(z => [ZONE_NOTIFICARI[z], (Object.keys(NOTICE_SLUGS) as (keyof typeof NOTICE_SLUGS)[]).filter(e => NOTICE_SLUGS[e].category === z)] as [string, Eveniment[]]),
  ['Fișa comenzii', ['comanda_noua', 'comanda_status', 'comanda_prioritate', 'deadline_mutat', 'detalii_modificate', 'estimari_modificate', 'aprovizionare_modificata', 'logistica_modificata', 'flux_led', 'comanda_tag_modificat']], ['Producție', ['comanda_in_productie', 'comanda_iesit_productie', 'operator_activitate']], ['Discuții', ['chat_mesaj', 'chat_mesaj_rapid', 'chat_fisiere', 'comanda_mention', 'delegare']],
];
const VARIABILE: Record<string, string> = { numar: 'Număr', titlu: 'Titlu', client: 'Client', status: 'Status', prioritate: 'Prioritate', termen: 'Termen', mesaj: 'Mesaj', nume_utilizator: 'Cine a făcut', utilaj: 'Departament', operatiune: 'Operație', operator: 'Operator', data_veche: 'Termenul vechi', data_noua: 'Termenul nou', tag: 'Etichetă', actiune: 'Acțiune', rezumat: 'Rezumat', total: 'Câte sunt' };
const EXEMPLU = { numar: '1042', titlu: 'Litere volumetrice', client: 'Client demonstrativ', status: 'În producție', prioritate: 'Urgentă', termen: '12.03.2027', mesaj: 'Textul evenimentului', nume_utilizator: 'Ana Popa', utilaj: 'Print', operatiune: 'Print', operator: 'Dan Matei', data_veche: '10.03.2027', data_noua: '12.03.2027', tag: 'Montaj', actiune: 'adăugat', rezumat: 'Litere volumetrice; Panou intrare', total: 2 };
const INTARZIERI = [0, 5, 10, 15, 30, 60, 120, 240, 480, 1440], timp = (n: number) => n === 0 ? 'Imediat' : n < 60 ? `După ${n} minute` : n === 60 ? 'După o oră' : n < 1440 ? `După ${n / 60} ore` : 'După o zi';
const variabile = (e: Eveniment) => e === 'rezumat' ? ['total', 'rezumat'] : e === 'delegare' || e === 'sistem_existent' ? ['mesaj'] : [...new Set([...(anunt(e) ? ['mesaj'] : []), 'numar', 'titlu', 'client', 'status', 'prioritate', 'termen', ...CENTER_EVENTS[e].placeholders.split(', ').map(v => v === 'departament' ? 'utilaj' : v)])].filter(v => VARIABILE[v]);
const comuta = <T,>(l: T[], v: T) => l.includes(v) ? l.filter(x => x !== v) : [...l, v];
const Zona = ({ titlu, children }: { titlu: string; children: React.ReactNode }) => <section className="space-y-3 border-t border-slate-100 pt-4 first:border-0 first:pt-0"><h3 className="text-sm font-bold text-slate-900">{titlu}</h3>{children}</section>;
function Jetoane<T extends string | number>({ eticheta, optiuni, alese, onSchimba }: { eticheta: string; optiuni: (readonly [T, string])[]; alese: T[]; onSchimba: (v: T[]) => void }) {
  return <div role="group" aria-label={eticheta}><p className="mb-1.5 text-xs font-semibold text-slate-700">{eticheta}</p><div className="flex flex-wrap gap-1.5">{optiuni.map(([v, n]) => { const da = alese.includes(v); return <button key={v} type="button" aria-pressed={da} onClick={() => onSchimba(comuta(alese, v))} className={`border px-2.5 py-1 text-xs ${da ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'}`}>{n}</button>; })}</div></div>;
}
export default function EditorRegula({ regula, noua, nume, mail, liniste, onSalveaza, onSterge, onDuplica, onProba, onInchide }: { regula: CenterRule; noua: boolean; nume: NumeReguli; mail: boolean; liniste: boolean; onSalveaza: (r: CenterRule) => Promise<string>; onSterge: () => void; onDuplica: () => void; onProba: () => Promise<string>; onInchide: () => void }) {
  const [r, setR] = useState<CenterRule>(() => structuredClone(regula)), [eroare, setEroare] = useState(''), [info, setInfo] = useState(''), [ocupat, setOcupat] = useState(''), camp = useRef<'title' | 'text'>('text'), titluRef = useRef<HTMLInputElement>(null), textRef = useRef<HTMLTextAreaElement>(null);
  const pune = (x: Partial<CenterRule>) => setR(v => ({ ...v, ...x })), sistem = r.event === 'sistem_existent', laOra = LA_ORA.includes(r.event), rezumat = r.event === 'rezumat', comanda = !rezumat && !sistem && r.event !== 'delegare', schimbat = JSON.stringify(r) !== JSON.stringify(regula), initiala = regulaImplicita(regula.id);
  const evenimentNou = (event: Eveniment) => setR(v => {
    const n = { ...v, event, conditions: event === 'rezumat' || event === 'delegare' ? [] : event === 'programat' && !v.conditions.length ? [{ field: 'deadline_days', op: 'eq', value: '1' } as Condition] : v.conditions, delayMinutes: LA_ORA.includes(event) ? 0 : v.delayMinutes, lists: event === 'rezumat' ? v.lists?.length ? v.lists : ['livrari'] : [] };
    n.recipients = event === 'rezumat' ? v.recipients.filter(g => ['all', 'admins', 'supplies'].includes(g)) : v.recipients.filter(g => (g !== 'firesc' || anunt(event)) && (g !== 'mentioned' || CU_MENTIUNI.includes(event)));
    if (anunt(event) && !n.recipients.length && !n.roles?.length && !n.users.length && !n.departments?.length) n.recipients = ['firesc'];
    if (event === 'rezumat') { n.title = `${v.name}: {total}`; n.text = '{rezumat}'; } else if (/\{(total|rezumat)\}/.test(v.title + v.text)) { n.title = event === 'delegare' ? 'Rol delegat' : 'Comanda {numar}'; n.text = anunt(event) ? '{mesaj}' : '{client} · {titlu}'; }
    return n;
  });
  const insereaza = (v: string) => { const k = camp.current, el = k === 'title' ? titluRef.current : textRef.current, t = r[k], a = el?.selectionStart ?? t.length, b = el?.selectionEnd ?? a; pune({ [k]: `${t.slice(0, a)}{${v}}${t.slice(b)}` }); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + v.length + 2, a + v.length + 2); }); };
  const conditie = (i: number, x: Partial<Condition>) => pune({ conditions: r.conditions.map((c, k) => k === i ? { ...c, ...x } : c) });
  const adauga = (field: Condition['field']): Condition => ({ field, op: operatori(field)[0], value: valoriConditie(field, nume)[0]?.[0] || (field === 'client' ? '' : '1') });
  const salveaza = async () => {
    setEroare(''); let curata: CenterRule; try { [curata] = validateCenterSettings({ enabled: true, activatedAt: '', rules: [r] }).rules; } catch (e) { setEroare((e as Error).message); return false; }
    setOcupat('salvare'); const e = await onSalveaza(curata); setOcupat(''); setEroare(e); return !e;
  };
  const proba = async () => { setInfo(''); setEroare(''); setOcupat('proba'); try { setInfo(await onProba()); } catch (e) { setEroare((e as Error).message); } finally { setOcupat(''); } };
  const inchide = () => { if (!schimbat || confirm('Renunți la modificările acestei reguli?')) onInchide(); };
  const grupuri = (Object.keys(RECIPIENT_GROUPS) as (keyof typeof RECIPIENT_GROUPS)[]).filter(g => rezumat ? ['all', 'admins'].includes(g) : r.event === 'delegare' ? ['firesc', 'admins'].includes(g) : g === 'firesc' ? anunt(r.event) : g === 'mentioned' ? CU_MENTIUNI.includes(r.event) : g === 'supplies' || g === 'self' ? r.recipients.includes(g) || g === 'self' && !laOra : true).map(g => [g, g === 'firesc' && anunt(r.event) ? `Cei pe care îi privește (${NOTICE_SLUGS[r.event as keyof typeof NOTICE_SLUGS].natural})` : RECIPIENT_GROUPS[g]] as const);
  return <Dialog lat titlu={noua ? 'Regulă nouă' : r.name || 'Regulă'} onInchide={inchide} actiuni={<>
    {!noua && <span className="mr-auto flex flex-wrap gap-1">{!sistem && <Buton mic fel="discret" icon={Copy} onClick={onDuplica}>Fă o copie</Buton>}{initiala ? <Buton mic fel="discret" icon={RotateCcw} onClick={() => setR({ ...initiala, enabled: r.enabled })}>Varianta inițială</Buton> : <Buton mic fel="discret" icon={Trash2} onClick={onSterge}>Șterge</Buton>}</span>}
    {!noua && <Buton icon={Send} disabled={schimbat || !!ocupat} ocupat={ocupat === 'proba'} title={schimbat ? 'Salvează întâi modificările' : 'Ajunge numai la tine'} onClick={() => void proba()}>Trimite-mi o probă</Buton>}
    <Buton fel="principal" ocupat={ocupat === 'salvare'} disabled={!noua && !schimbat} onClick={() => void salveaza()}>Salvează</Buton></>}>
    <Avertizare ton="red">{eroare}</Avertizare><Avertizare ton="green">{info}</Avertizare>
    <Zona titlu="Când">
      <div className="grid gap-3 sm:grid-cols-2"><Camp nume="Numele regulii" obligatoriu><Intrare value={r.name} maxLength={120} autoFocus={noua} onChange={e => pune({ name: e.target.value })}/></Camp>
        <Camp nume="Se întâmplă">{sistem ? <Intrare disabled value={CENTER_EVENTS.sistem_existent.label}/> : <Alegere value={r.event} onChange={e => evenimentNou(e.target.value as Eveniment)}>{GRUPE.map(([g, l]) => <optgroup key={g} label={g}>{l.map(e => <option key={e} value={e}>{CENTER_EVENTS[e].label}</option>)}</optgroup>)}</Alegere>}</Camp></div>
      {rezumat && <Jetoane eticheta="Ce liste intră în rezumat" optiuni={LISTE_REZUMAT.map(l => [l as string, SECTIUNI_ZI[l]] as const)} alese={r.lists || []} onSchimba={lists => pune({ lists })}/>}
      {laOra && <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]"><Camp nume="Ora"><Intrare type="time" value={r.time} onChange={e => e.target.value && pune({ time: e.target.value })}/></Camp><Jetoane eticheta="Zilele" optiuni={[1, 2, 3, 4, 5, 6, 0].map(d => [d, ZILE[d]] as const)} alese={r.weekdays} onSchimba={weekdays => pune({ weekdays })}/></div>}
      {!laOra && !sistem && <Camp nume="Trimite" className="sm:w-1/2" ajutor={r.delayMinutes ? 'Condițiile se verifică din nou înainte de trimitere. Dacă evenimentul se repetă între timp, pleacă un singur mesaj.' : undefined}><Alegere value={r.delayMinutes || 0} onChange={e => pune({ delayMinutes: Number(e.target.value) })}>{[...new Set([...INTARZIERI, r.delayMinutes || 0])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{timp(n)}</option>)}</Alegere></Camp>}
      {sistem && <p className="text-sm text-slate-500">Problemele, alertele departamentelor, pragurile de stoc și taskurile ajung în aplicație la cei pe care îi privesc, oricum. Aici alegi dacă îi anunță și pe telefon sau pe e-mail.</p>}
    </Zona>
    {comanda && <Zona titlu={r.event === 'programat' ? 'Care comenzi' : 'Numai dacă'}>
      {!r.conditions.length && <p className="text-sm text-slate-500">De fiecare dată, fără condiții.</p>}
      {r.conditions.length > 1 && <Alegere aria-label="Cum se leagă condițiile" className="sm:!w-1/2" value={r.match} onChange={e => pune({ match: e.target.value as 'all' | 'any' })}><option value="all">Toate condițiile sunt îndeplinite</option><option value="any">Cel puțin o condiție este îndeplinită</option></Alegere>}
      {r.conditions.map((c, i) => { const v = valoriConditie(c.field, nume); return <div key={i} className="grid grid-cols-[minmax(0,1fr)_7rem_minmax(0,1fr)_2rem] items-center gap-2">
        <Alegere aria-label="Condiție" value={c.field} onChange={e => conditie(i, adauga(e.target.value as Condition['field']))}>{(Object.keys(CONDITION_FIELDS) as Condition['field'][]).map(f => <option key={f} value={f}>{CONDITION_FIELDS[f]}</option>)}</Alegere>
        <Alegere aria-label="Comparație" value={c.op} onChange={e => conditie(i, { op: e.target.value as Condition['op'] })}>{[...new Set([...operatori(c.field), c.op])].map(o => <option key={o} value={o}>{numeOperator(o)}</option>)}</Alegere>
        {v.length ? <Alegere aria-label="Valoare" value={c.value} onChange={e => conditie(i, { value: e.target.value })}>{!v.some(x => x[0] === c.value) && <option value={c.value}>{c.value || 'Alege'}</option>}{v.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Alegere> : <Intrare aria-label="Valoare" value={c.value} inputMode={c.field === 'client' ? 'text' : 'numeric'} onChange={e => conditie(i, { value: e.target.value })}/>}
        <button type="button" aria-label="Scoate condiția" className="p-1.5 text-slate-400 hover:text-red-600" onClick={() => pune({ conditions: r.conditions.filter((_, k) => k !== i) })}><X size={16}/></button></div>; })}
      {r.conditions.length < 12 && <Buton mic icon={Plus} onClick={() => pune({ conditions: [...r.conditions, adauga(anunt(r.event) && NOTICE_SLUGS[r.event as keyof typeof NOTICE_SLUGS].category === 'cereri' ? 'stare_cerere' : 'status')] })}>Adaugă o condiție</Buton>}
    </Zona>}
    {!sistem && <Zona titlu="Cui">
      <Jetoane eticheta={rezumat ? 'Grupuri' : 'Legați de lucrare'} optiuni={grupuri as [string, string][]} alese={r.recipients} onSchimba={recipients => pune({ recipients })}/>
      <Jetoane eticheta="Toți cei cu rolul" optiuni={Object.entries(ROLURI_REGULA)} alese={r.roles || []} onSchimba={roles => pune({ roles })}/>
      {!!nume.departments.length && <Jetoane eticheta="Operatorii departamentului" optiuni={nume.departments.map(d => [d.id, d.name] as const)} alese={r.departments || []} onSchimba={departments => pune({ departments })}/>}
      <div><p className="mb-1.5 text-xs font-semibold text-slate-700">Anumiți colegi</p><div className="flex flex-wrap items-center gap-1.5">{r.users.map(id => <span key={id} className="inline-flex items-center gap-1 rounded-lg border border-indigo-600 bg-indigo-50 py-1 pl-2.5 pr-1 text-xs font-semibold text-indigo-700">{nume.users.find(u => u.id === id)?.name || 'Coleg șters'}<button type="button" aria-label="Scoate colegul" onClick={() => pune({ users: r.users.filter(x => x !== id) })}><X size={13}/></button></span>)}
        <Alegere aria-label="Adaugă un coleg" className="!w-52 !py-1 !text-xs" value="" onChange={e => e.target.value && pune({ users: [...r.users, e.target.value] })}><option value="">Adaugă un coleg…</option>{nume.users.filter(u => !r.users.includes(u.id)).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</Alegere></div></div>
      {!laOra && <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={r.includeActor} onChange={e => pune({ includeActor: e.target.checked })}/>Trimite și celui care a făcut modificarea</label>}
      {rezumat && <p className="text-xs text-slate-500">Fiecare primește numai ce are el de făcut. Cine nu are nimic pe listă nu primește mesaj.</p>}
    </Zona>}
    <Zona titlu="Cum">
      <div className="grid gap-2 sm:grid-cols-2">{([['push', 'Și pe telefon', 'Cu aplicația închisă, pe dispozitivele conectate.'], ['sound', 'Cu sunet', 'Fără bifă, mesajul apare în liniște.'], ['email', 'Și pe e-mail', mail ? 'La colegii cu adresa verificată.' : 'Pornește întâi contul de e-mail din Securitate și autentificare.'], ['urgent', 'Urgent', liniste ? 'Trece și în orele de liniște.' : 'Orele de liniște sunt oprite.']] as const).map(([k, n, a]) => <label key={k} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3"><input type="checkbox" className="mt-0.5" checked={!!r[k]} disabled={k === 'email' && !mail && !r.email} onChange={e => pune({ [k]: e.target.checked })}/><span><span className="block text-sm font-semibold text-slate-800">{n}</span><span className="block text-xs text-slate-500">{a}</span></span></label>)}</div>
      <Camp nume="Titlu" obligatoriu><Intrare ref={titluRef} value={r.title} maxLength={120} onFocus={() => { camp.current = 'title'; }} onChange={e => pune({ title: e.target.value })}/></Camp>
      <Camp nume="Mesaj" obligatoriu><Text ref={textRef} rows={2} value={r.text} maxLength={1000} onFocus={() => { camp.current = 'text'; }} onChange={e => pune({ text: e.target.value })}/></Camp>
      <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs text-slate-500">Adaugă în text:</span>{variabile(r.event).map(v => <button key={v} type="button" className="border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-600 hover:border-indigo-400 hover:text-indigo-700" onMouseDown={e => e.preventDefault()} onClick={() => insereaza(v)}>{VARIABILE[v]}</button>)}</div>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="mb-2 text-xs text-slate-500">Așa se vede</p><div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm"><p className="break-words text-sm font-semibold text-slate-900">{centerTemplate(r.title, EXEMPLU) || 'Titlu'}</p><p className="whitespace-pre-wrap break-words text-sm text-slate-600">{centerTemplate(r.text, EXEMPLU)}</p></div></div>
    </Zona>
  </Dialog>;
}
