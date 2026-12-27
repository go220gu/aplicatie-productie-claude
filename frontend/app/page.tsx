"use client";
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, CalendarDays, CheckCircle2, ClipboardList, HardHat, Inbox, LayoutDashboard, Plus, ScanLine, SlidersHorizontal, Truck, Wrench } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import { useCalendarToday } from '@/hooks/useCalendarToday';
import { ordoneaza, preferinteZi, sectiuniZi, type DateZi, type PreferinteZi } from '@/lib/ziuaMea';
import { Avertizare, Buton, ButonLink, Dialog, Eticheta, Pagina, SeIncarca } from '@/components/ui/Baza';

const LIMITA = 6;
export default function ZiuaMea() {
  const { user, refreshAuth } = useAuth(), { can, loading } = usePermissions(), azi = useCalendarToday(), roluri = useMemo(() => (user?.roluri || []) as string[], [user]);
  const [extinse, setExtinse] = useState<string[]>([]), [dialog, setDialog] = useState<PreferinteZi | null>(null), [eroare, setEroare] = useState('');
  const birou = roluri.some(r => ['admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'aprovizionare'].includes(r)), cereri = birou && can('cereri') !== 'none';
  const { date, eroare: citire, incarcat } = useDate(user && !loading ? async () => {
    const o = { requestKey: null }, gol = <T,>() => Promise.resolve([] as T[]);
    const [c, r, comenzi, articole, livrari, sarcini, departamente, agenti] = await Promise.all([
      cereri ? pb.collection('cereri').getFullList<DateZi['cereri'][number]>({ filter: 'stare!="acceptata" && stare!="refuzata" && stare!="anulata"', sort: 'created', fields: 'id,numar,titlu,client,stare,agent,colaboratori,urmarire_la,deadline', ...o }) : gol<DateZi['cereri'][number]>(),
      cereri ? pb.collection('cereri_departamente').getFullList<DateZi['randuri'][number]>({ filter: 'stare!="completat"', fields: 'cerere,departament,stare,preluat_de', ...o }) : gol<DateZi['randuri'][number]>(),
      pb.collection('comenzi').getFullList<DateZi['comenzi'][number]>({ filter: 'status!="livrat" && status!="anulata"', sort: 'termen_limita', fields: 'id,numar,ibee_id,titlu,client,status,este_ferma,termen_limita,tip_deadline,termen_solicitat,planificare_resurse,agent_vanzari_ref', ...o }),
      pb.collection('comenzi_articole').getFullList<DateZi['articole'][number]>({ filter: 'comanda.status!="livrat" && comanda.status!="anulata"', fields: 'id,comanda,nume,cantitate,um,exclus,bt_necesar,bt_stare,etapa', ...o }),
      pb.collection('livrari').getFullList<DateZi['livrari'][number]>({ filter: 'stare!="anulata" && comanda.status!="livrat"', fields: 'id,comanda,data,stare,linii,adresa', ...o }),
      pb.collection('personal_tasks').getFullList<DateZi['sarcini'][number]>({ filter: pb.filter('user={:u} && done=false', { u: user.id }), fields: 'id,titlu,text,done,deadline', ...o }).catch(() => []),
      pb.collection('global_tags').getFullList<{ id: string; nume: string; linked_operators: string[] | string }>({ filter: 'tip="utilaj"', fields: 'id,nume,linked_operators', ...o }),
      pb.collection('agenti_vanzari').getFullList<{ id: string }>({ filter: pb.filter('user_account={:u}', { u: user.id }), fields: 'id', ...o }),
    ]);
    const asociate = new Set((user.assigned_machines as string[] | undefined) || []);
    return { cereri: c, randuri: r, comenzi, articole, livrari, sarcini, departamente: departamente.filter(d => asociate.has(d.id) || d.linked_operators?.includes(user.id)).map(d => d.nume), agentiMei: agenti.map(a => a.id) };
  } : null, ['cereri', 'cereri_departamente', 'comenzi', 'comenzi_articole', 'livrari', 'personal_tasks'], user?.id);
  const pref = preferinteZi(user?.preferinte);
  const sectiuni = useMemo(() => date && user ? ordoneaza(sectiuniZi({ ...date, azi, eu: user.id, roluri, module: z => can(z) !== 'none' }), preferinteZi(user.preferinte)) : [], [date, user, azi, roluri, can]);
  const vizibile = sectiuni.filter(s => !pref.ascunse.includes(s.id)), cuLucru = vizibile.filter(s => s.randuri.length), libere = vizibile.filter(s => !s.randuri.length), urgente = cuLucru.reduce((n, s) => n + s.randuri.filter(r => r.ton === 'red').length, 0);
  const ora = new Date().getHours(), nume = String(user?.nume_complet || user?.name || '').split(' ')[0];
  const comercial = roluri.some(r => ['admin', 'vanzari', 'productie'].includes(r));
  const actiuni = [comercial && can('cereri') !== 'none' && { href: '/cereri/nou', nume: 'Cerere nouă', icon: Plus }, birou && can('cereri') !== 'none' && { href: '/cereri', nume: 'Cereri', icon: Inbox }, can('mod_operator') !== 'none' && { href: '/operator', nume: 'Mod Operator', icon: HardHat }, can('calendar') !== 'none' && { href: '/calendar', nume: 'Calendar', icon: CalendarDays }, roluri.includes('operator') && can('magazie') !== 'none' && { href: '/operator/scan', nume: 'Scanează material', icon: ScanLine }, can('livrari') !== 'none' && !roluri.includes('vanzari') && { href: '/livrari', nume: 'Livrări', icon: Truck }, can('magazie') === 'edit' && { href: '/magazie', nume: 'Magazie', icon: Wrench }].filter(Boolean).slice(0, 4) as { href: string; nume: string; icon: typeof Plus }[];
  const salveaza = async () => { try { await pb.collection('users').update(user!.id, { preferinte: { ...(user!.preferinte as object || {}), zi: dialog } }); await pb.collection('users').authRefresh({ requestKey: null }); refreshAuth(); setDialog(null); } catch { setEroare('Preferințele nu au putut fi salvate.'); } };
  const muta = (i: number, d: number) => setDialog(v => { const l = ordoneaza(sectiuni, v!).map(s => s.id); [l[i], l[i + d]] = [l[i + d], l[i]]; return { ...v!, ordine: l }; });
  const text = new Date(`${azi}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
  return <Pagina lat titlu={`${ora < 11 ? 'Bună dimineața' : ora < 18 ? 'Bună ziua' : 'Bună seara'}${nume ? `, ${nume}` : ''}`} subtitlu={<span>{text.charAt(0).toUpperCase() + text.slice(1)}{urgente > 0 && <span className="ml-2 font-semibold text-red-700">{urgente === 1 ? 'Un lucru depășit' : `${urgente} lucruri depășite`}</span>}</span>} actiuni={<>{actiuni.map((a, i) => <ButonLink key={a.href} href={a.href} icon={a.icon} fel={i ? 'secundar' : 'principal'}>{a.nume}</ButonLink>)}</>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare || citire}</Avertizare>
    {!incarcat || !date ? !citire && <SeIncarca/> : <>
      {!cuLucru.length && <div className="mb-6 flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center"><CheckCircle2 size={32} className="mb-3 text-emerald-600"/><p className="font-semibold text-slate-800">Nimic în așteptare</p><p className="mt-1 text-sm text-slate-500">Lista se actualizează singură când apare ceva pentru tine.</p></div>}
      <div className="gap-5 lg:columns-2 2xl:columns-3">{cuLucru.map(s => { const tot = extinse.includes(s.id); return <section key={s.id} aria-label={s.nume} className="mb-5 break-inside-avoid overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-3"><h2 className="text-sm font-semibold text-slate-900">{s.nume}<span className="ml-2 text-slate-500">{s.randuri.length}</span></h2><Link prefetch={false} href={s.toate} className="text-xs font-medium text-indigo-700 hover:underline">Vezi toate</Link></header>
        <ul className="divide-y divide-slate-100">{s.randuri.slice(0, tot ? undefined : LIMITA).map(r => <li key={r.id}><Link prefetch={false} href={r.href} className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-slate-50"><span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-900">{r.titlu}</span>{r.detaliu && <span className="block truncate text-xs text-slate-500">{r.detaliu}</span>}</span>{r.nota && <Eticheta ton={r.ton || 'slate'}>{r.nota}</Eticheta>}</Link></li>)}</ul>
        {s.randuri.length > LIMITA && <button type="button" className="w-full border-t border-slate-100 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50" onClick={() => setExtinse(e => tot ? e.filter(x => x !== s.id) : [...e, s.id])}>{tot ? 'Arată mai puține' : `Încă ${s.randuri.length - LIMITA}`}</button>}</section>; })}</div>
      {libere.length > 0 && cuLucru.length > 0 && <p className="mt-1 flex items-start gap-2 text-sm text-slate-500"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600"/><span>Fără restanțe la: {libere.map(s => s.nume.charAt(0).toLowerCase() + s.nume.slice(1)).join(', ')}.</span></p>}
      <footer className="mt-6 flex flex-wrap gap-2 border-t border-slate-200 pt-4"><Buton mic fel="discret" icon={SlidersHorizontal} onClick={() => setDialog({ ...pref, ordine: sectiuni.map(s => s.id) })}>Personalizează pagina</Buton><ButonLink mic fel="discret" icon={LayoutDashboard} href="/panou">Panoul echipei</ButonLink>{can('lista_comenzi') !== 'none' && <ButonLink mic fel="discret" icon={ClipboardList} href="/comenzi">Toate comenzile</ButonLink>}</footer></>}
    {dialog && <Dialog titlu="Personalizează „Ziua mea”" descriere="Alege ce vezi și în ce ordine. Setarea este numai pentru contul tău." onInchide={() => setDialog(null)} actiuni={<><Buton onClick={() => setDialog(null)}>Renunță</Buton><Buton fel="principal" onClick={() => void salveaza()}>Salvează</Buton></>}><ul className="space-y-1.5">{ordoneaza(sectiuni, dialog).map((s, i, l) => <li key={s.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"><label className="flex flex-1 items-center gap-2.5 text-sm"><input type="checkbox" checked={!dialog.ascunse.includes(s.id)} onChange={() => setDialog(v => ({ ...v!, ascunse: v!.ascunse.includes(s.id) ? v!.ascunse.filter(x => x !== s.id) : [...v!.ascunse, s.id] }))}/>{s.nume}</label><button type="button" aria-label={`Mută ${s.nume} mai sus`} disabled={!i} className="p-1 text-slate-500 disabled:opacity-25" onClick={() => muta(i, -1)}><ArrowUp size={16}/></button><button type="button" aria-label={`Mută ${s.nume} mai jos`} disabled={i === l.length - 1} className="p-1 text-slate-500 disabled:opacity-25" onClick={() => muta(i, 1)}><ArrowDown size={16}/></button></li>)}</ul></Dialog>}
  </Pagina>;
}
