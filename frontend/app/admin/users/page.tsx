"use client";
import { useEffect, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import type { RecordModel } from 'pocketbase';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useLanguage } from '@/context/LanguageContext';
import { mesajEroare } from '@/lib/apel';
import { identityPatch, loginMode, LOGIN_PATTERN, type LoginMode } from '@/lib/loginIdentity';
import { HOME_PAGE_OPTIONS, ROLURI } from '@/lib/paginiStart';
import type { OrderTag } from '@/lib/orderListModel';
import PaginaAdmin from '@/components/admin/PaginaAdmin';
import { Alegere, Avertizare, Buton, Camp, Card, Dialog, Eticheta, Gol, Intrare, SeIncarca } from '@/components/ui/Baza';

type Cont = { id: string; name: string; email?: string; verified?: boolean; login_name?: string; roluri: string[]; assigned_machines: string[]; home_page?: string; dezactivat?: boolean };
type Agent = { id: string; nume: string; user_account?: string };
type Date_ = { conturi: Cont[]; departamente: OrderTag[]; agenti: Agent[]; mod?: LoginMode; minim: number };
type Fisa = { id?: string; name: string; login_name: string; email: string; parola: string; repeta: string; roluri: string[]; assigned_machines: string[]; home_page: string; dezactivat: boolean; agent: string };
const GOALA: Fisa = { name: '', login_name: '', email: '', parola: '', repeta: '', roluri: [], assigned_machines: [], home_page: '', dezactivat: false, agent: '' }, NOU = 'nou';
const comuta = (l: string[], v: string) => l.includes(v) ? l.filter(x => x !== v) : [...l, v];
/** Mesajele bazei de date, pe înțelesul celui care completează. */
function explica(e: unknown) {
  const c = (e as { response?: { data?: Record<string, unknown> } })?.response?.data || {};
  return c.login_name ? 'Numele de utilizator este invalid sau deja folosit.' : c.email ? 'Adresa de e-mail nu este validă sau este deja folosită.' : c.password ? 'Parola nu a fost acceptată. Alege una mai lungă.' : mesajEroare(e);
}
export default function Conturi() {
  const { isAdmin, user } = useAuth(), { t } = useLanguage(), [date, setDate] = useState<Date_ | null>(null), [fisa, setFisa] = useState<Fisa | null>(null), [sters, setSters] = useState<Cont | null>(null), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false), [cauta, setCauta] = useState('');
  const citeste = async () => {
    const o = { requestKey: null };
    try {
      const [conturi, departamente, agenti, metode] = await Promise.all([pb.collection('users').getFullList<Cont & RecordModel>({ sort: 'name', ...o }), pb.collection('global_tags').getFullList<OrderTag>({ filter: 'tip="utilaj" && activ=true', sort: 'nume', ...o }), pb.collection('agenti_vanzari').getFullList<Agent>({ sort: 'nume', ...o }), pb.collection('users').listAuthMethods(o).catch(() => null)]);
      const minim = metode?.password.identityFields.includes('login_name') ? await fetch('/api/admin/security', { cache: 'no-store', headers: { Authorization: `Bearer ${pb.authStore.token}` } }).then(r => r.ok ? r.json() : null).then(d => Number(d?.min) || 8).catch(() => 8) : 8;
      setDate({ conturi, departamente, agenti, mod: metode ? loginMode(metode.password.identityFields) : undefined, minim });
    } catch (e) { setEroare(mesajEroare(e)); }
  };
  useEffect(() => { if (isAdmin) void Promise.resolve().then(citeste); }, [isAdmin]);
  useEffect(() => { if (!date || !location.hash.startsWith('#admin-user-')) return; const f = requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' })); return () => cancelAnimationFrame(f); }, [date]);
  const deschide = (c?: Cont) => { setEroare(''); setFisa(c ? { id: c.id, name: c.name || '', login_name: c.login_name || '', email: c.email || '', parola: '', repeta: '', roluri: c.roluri || [], assigned_machines: c.assigned_machines || [], home_page: c.home_page || '', dezactivat: !!c.dezactivat, agent: date?.agenti.find(a => a.user_account === c.id)?.id || '' } : GOALA); };
  const pune = (x: Partial<Fisa>) => setFisa(f => f && { ...f, ...x }), original = fisa?.id ? date?.conturi.find(c => c.id === fisa.id) : undefined, modern = date?.mod === 'local' || date?.mod === 'mixed';
  const salveaza = async () => {
    if (!fisa || !date?.mod || ocupat) return; setEroare('');
    if ((!fisa.id || fisa.parola) && fisa.parola.length < date.minim) return setEroare(`Parola trebuie să aibă cel puțin ${date.minim} caractere.`);
    if (fisa.parola !== fisa.repeta) return setEroare('Parolele nu coincid.');
    if (!fisa.roluri.length && !confirm('Contul nu are niciun rol, deci nu va vedea aproape nimic. Îl salvezi așa?')) return;
    setOcupat(true);
    try {
      const metode = await pb.collection('users').listAuthMethods({ requestKey: null });
      if (loginMode(metode.password.identityFields) !== date.mod) throw Error('Felul în care se intră în aplicație s-a schimbat între timp. Reîncarcă pagina.');
      const identitate = identityPatch(date.mod, fisa.login_name, fisa.email, original);
      if (original?.email && identitate.email !== undefined && !confirm('Schimbi adresa de e-mail a acestui cont?')) return;
      const corp = { name: fisa.name.trim(), ...identitate, roluri: fisa.roluri, assigned_machines: fisa.roluri.includes('operator') ? fisa.assigned_machines : original?.assigned_machines || [], home_page: fisa.home_page, ...(fisa.id ? { dezactivat: fisa.dezactivat } : {}), ...(fisa.parola ? { password: fisa.parola, passwordConfirm: fisa.repeta } : {}) };
      const cont = fisa.id ? await pb.collection('users').update(fisa.id, corp, { requestKey: null }) : await pb.collection('users').create(corp, { requestKey: null });
      // De aici contul există; o eroare la agent nu trebuie să ducă la un al doilea cont.
      setFisa(f => f && { ...f, id: cont.id, parola: '', repeta: '' });
      const agenti = await pb.collection('agenti_vanzari').getFullList<Agent>({ requestKey: null }), legat = agenti.find(a => a.user_account === cont.id);
      if (fisa.agent === NOU) { if (!legat) await pb.collection('agenti_vanzari').create({ nume: corp.name, user_account: cont.id, activ: true }, { requestKey: null }); }
      else if (fisa.id || fisa.agent) { if (legat && legat.id !== fisa.agent) await pb.collection('agenti_vanzari').update(legat.id, { user_account: '' }, { requestKey: null }); if (fisa.agent && legat?.id !== fisa.agent) await pb.collection('agenti_vanzari').update(fisa.agent, { user_account: cont.id }, { requestKey: null }); }
      setFisa(null); await citeste();
    } catch (e) { setEroare(explica(e)); } finally { setOcupat(false); }
  };
  const sterge = async () => { if (!sters) return; setOcupat(true); setEroare(''); try { await pb.collection('users').delete(sters.id, { requestKey: null }); setSters(null); await citeste(); } catch (e) { setEroare(explica(e)); } finally { setOcupat(false); } };
  const cheie = cauta.trim().toLocaleLowerCase('ro'), vazute = date?.conturi.filter(c => !cheie || `${c.name} ${c.login_name || ''} ${(c.roluri || []).map(r => t(`role_${r}` as 'role_admin')).join(' ')}`.toLocaleLowerCase('ro').includes(cheie)) || [];
  const eticheta = date?.departamente.reduce<Record<string, string>>((m, d) => ({ ...m, [d.id]: d.nume }), {}) || {};
  return <PaginaAdmin numaiAdmin titlu="Conturi" subtitlu="Colegii care intră în aplicație, rolurile lor și pagina de start." actiuni={<Buton fel="principal" icon={Plus} disabled={!date?.mod} onClick={() => deschide()}>Cont nou</Buton>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{!fisa && !sters && eroare}</Avertizare>
    {date && !date.mod && <Avertizare>Nu pot verifica felul în care se intră în aplicație. Reîncarcă pagina înainte să modifici conturi.</Avertizare>}
    {!date ? !eroare && <SeIncarca/> : <Card fara titlu={`${date.conturi.length} ${date.conturi.length === 1 ? 'cont' : 'conturi'}`} actiuni={<label className="relative w-full sm:w-72"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><Intrare aria-label="Caută un cont" placeholder="Nume sau rol" className="!pl-9" value={cauta} onChange={e => setCauta(e.target.value)}/></label>}>
      {!vazute.length ? <Gol icon={Users} titlu="Niciun cont găsit"/> : <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="text-xs"><th className="px-5 py-3">Coleg</th><th className="px-3 py-3">Roluri</th><th className="px-3 py-3">Departamente</th><th className="px-3 py-3">Pagina de start</th><th className="px-5 py-3"><span className="sr-only">Acțiuni</span></th></tr></thead>
        <tbody className="divide-y divide-slate-100">{vazute.map(c => { const start = HOME_PAGE_OPTIONS.find(o => o.value === (c.home_page || '')), agent = date.agenti.find(a => a.user_account === c.id); return <tr id={`admin-user-${c.id}`} key={c.id} className={c.dezactivat ? 'opacity-60' : ''}>
          <td className="px-5 py-3"><span className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">{c.name || '—'}{c.dezactivat && <Eticheta ton="red">Oprit</Eticheta>}</span><span className="block text-xs text-slate-500">{[modern && (c.login_name || 'fără nume de utilizator'), c.email ? c.verified ? 'e-mail verificat' : 'e-mail neverificat' : 'fără e-mail'].filter(Boolean).join(' · ')}</span></td>
          <td className="px-3 py-3"><span className="flex flex-wrap gap-1">{(c.roluri || []).map(r => <Eticheta key={r} ton={r === 'admin' ? 'violet' : 'slate'}>{t(`role_${r}` as 'role_admin')}</Eticheta>)}{agent && <Eticheta ton="blue">Agent</Eticheta>}{!c.roluri?.length && <Eticheta ton="amber">Fără rol</Eticheta>}</span></td>
          <td className="px-3 py-3 text-slate-600">{(c.assigned_machines || []).map(m => eticheta[m]).filter(Boolean).join(', ') || '—'}</td><td className="px-3 py-3 text-slate-600">{start ? t(start.labelKey) : c.home_page}</td>
          <td className="px-5 py-3"><div className="flex justify-end gap-1"><Buton mic fel="discret" icon={Pencil} aria-label={`Modifică ${c.name}`} disabled={!date.mod} onClick={() => deschide(c)}>Modifică</Buton><Buton mic fel="discret" icon={Trash2} aria-label={`Șterge ${c.name}`} disabled={c.id === user?.id} onClick={() => { setEroare(''); setSters(c); }}/></div></td></tr>; })}</tbody></table></div>}</Card>}
    {fisa && date && <Dialog lat="mare" titlu={fisa.id ? `Contul lui ${original?.name || fisa.name}` : 'Cont nou'} onInchide={() => { if (!ocupat) setFisa(null); }} actiuni={<><Buton disabled={ocupat} onClick={() => setFisa(null)}>Renunță</Buton><Buton type="submit" form="fisa-cont" fel="principal" ocupat={ocupat}>Salvează contul</Buton></>}>
      <form id="fisa-cont" onSubmit={e => { e.preventDefault(); void salveaza(); }}><Avertizare ton="red">{eroare}</Avertizare>
        <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2"><div className="grid content-start gap-4 sm:grid-cols-2"><Camp nume="Nume și prenume" obligatoriu><Intrare autoFocus required autoComplete="off" value={fisa.name} onChange={e => pune({ name: e.target.value })}/></Camp>
          {modern && <Camp nume="Nume de utilizator" obligatoriu={date.mod === 'local' || !fisa.email} ajutor="Litere mici fără diacritice, cifre, punct sau cratimă."><Intrare autoComplete="off" autoCapitalize="none" spellCheck={false} pattern={LOGIN_PATTERN.replace('._-', '._\\-')} maxLength={48} placeholder="ion.popescu" required={date.mod === 'local' || !fisa.id || !!original?.login_name || !fisa.email} value={fisa.login_name} onChange={e => pune({ login_name: e.target.value.toLowerCase() })}/></Camp>}
          <Camp nume={fisa.id ? 'Parolă nouă' : 'Parolă'} obligatoriu={!fisa.id} ajutor={fisa.id ? 'Lasă gol ca să rămână cea de acum.' : `Cel puțin ${date.minim} caractere.`}><Intrare type="password" autoComplete="new-password" required={!fisa.id} minLength={date.minim} value={fisa.parola} onChange={e => pune({ parola: e.target.value })}/></Camp>
          <Camp nume="Repetă parola" obligatoriu={!fisa.id || !!fisa.parola}><Intrare type="password" autoComplete="new-password" required={!fisa.id || !!fisa.parola} value={fisa.repeta} onChange={e => pune({ repeta: e.target.value })}/></Camp>
          <Camp nume="E-mail" obligatoriu={!modern && !fisa.id} ajutor={fisa.email ? original?.verified && original.email === fisa.email ? 'Adresă verificată.' : 'Adresă neverificată. Colegul o confirmă din Contul meu.' : modern ? 'Opțional. Folosește la resetarea parolei și la notificări.' : undefined}><Intrare type="email" autoComplete="off" required={!modern && (!fisa.id || original?.email !== undefined)} value={fisa.email} onChange={e => pune({ email: e.target.value })}/></Camp>
          <Camp nume="Pagina de start"><Alegere value={fisa.home_page} onChange={e => pune({ home_page: e.target.value })}>{HOME_PAGE_OPTIONS.map(o => <option key={o.value} value={o.value}>{t(o.labelKey)}</option>)}{!HOME_PAGE_OPTIONS.some(o => o.value === fisa.home_page) && <option value={fisa.home_page}>{fisa.home_page}</option>}</Alegere></Camp></div>
        <div className="space-y-4"><fieldset><legend className="mb-1.5 text-xs font-semibold text-slate-700">Roluri</legend><div className="grid gap-1.5 sm:grid-cols-3">{ROLURI.map(r => <label key={r} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm ${fisa.roluri.includes(r) ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-200 text-slate-700 hover:border-slate-400'}`}><input type="checkbox" checked={fisa.roluri.includes(r)} onChange={() => pune({ roluri: comuta(fisa.roluri, r) })}/>{t(`role_${r}` as 'role_admin')}</label>)}</div></fieldset>
        {fisa.roluri.includes('operator') && <fieldset><legend className="mb-1.5 text-xs font-semibold text-slate-700">Departamentele în care lucrează</legend>{date.departamente.length ? <div className="grid gap-1.5 sm:grid-cols-3">{date.departamente.map(d => <label key={d.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm ${fisa.assigned_machines.includes(d.id) ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-200 text-slate-700 hover:border-slate-400'}`}><input type="checkbox" checked={fisa.assigned_machines.includes(d.id)} onChange={() => pune({ assigned_machines: comuta(fisa.assigned_machines, d.id) })}/>{d.nume}</label>)}</div> : <p className="text-sm text-slate-500">Nu există departamente. Le adaugi din Departamente și operatori.</p>}</fieldset>}
        {(fisa.roluri.includes('vanzari') || fisa.agent) && <Camp nume="Agent" ajutor="Clienții, cererile și vânzările agentului ajung la acest cont."><Alegere value={fisa.agent} onChange={e => pune({ agent: e.target.value })}><option value="">Nu este agent</option>{!date.agenti.some(a => fisa.id && a.user_account === fisa.id) && <option value={NOU}>Agent nou, cu numele contului</option>}{date.agenti.filter(a => !a.user_account || a.user_account === fisa.id).map(a => <option key={a.id} value={a.id}>{a.nume}</option>)}</Alegere></Camp>}
        {fisa.id && fisa.id !== user?.id && <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3"><input type="checkbox" className="mt-0.5" checked={fisa.dezactivat} onChange={e => pune({ dezactivat: e.target.checked })}/><span><span className="block text-sm font-semibold text-slate-800">Cont oprit</span><span className="block text-xs text-slate-500">Colegul nu mai intră în aplicație și nu mai primește notificări. Tot ce a lucrat rămâne pe numele lui.</span></span></label>}</div></div>
      </form></Dialog>}
    {sters && <Dialog titlu={`Ștergi contul lui ${sters.name}?`} descriere="Dacă a plecat din firmă, e mai bine să oprești contul din Modifică: numele lui rămâne pe comenzi și în istoric." onInchide={() => setSters(null)} actiuni={<><Buton onClick={() => setSters(null)}>Renunță</Buton><Buton fel="pericol" ocupat={ocupat} onClick={() => void sterge()}>Șterge contul</Buton></>}><Avertizare ton="red">{eroare}</Avertizare></Dialog>}
  </PaginaAdmin>;
}
