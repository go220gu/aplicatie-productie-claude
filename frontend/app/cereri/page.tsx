"use client";
import Sterge, { intrebareCerere } from '@/components/ui/Sterge';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Bell, Inbox, Plus, Search } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import { DEADLINE, DEPARTAMENTE, STARI_CERERE, STARI_DEPARTAMENT, type Departament, type StareCerere } from '@/lib/comercial';
import { Alegere, Avertizare, Buton, ButonLink, dataRo, Eticheta, Gol, Intrare, Pagina, SeIncarca } from '@/components/ui/Baza';
import { comercial, mesajEroare } from '@/lib/apel';

type Cerere = { id: string; numar: string; titlu: string; client: string; stare: StareCerere; deadline_tip: keyof typeof DEADLINE; deadline: string; emisa_la: string; urmarire_la: string; agent: string; colaboratori: string[]; tipologii: string[]; comanda: string };
type Rand = { id: string; cerere: string; departament: Departament; stare: keyof typeof STARI_DEPARTAMENT; preluat_de: string };
type Om = { id: string; nume_complet?: string; name?: string };
const TON_DEP = { nou: 'bg-slate-300', preluat: 'bg-blue-500', intrebare: 'bg-orange-500', completat: 'bg-emerald-500' };
export default function Cereri() {
  const { user } = useAuth(), { can, loading } = usePermissions(), roluri = (user?.roluri || []) as string[], comercialRol = roluri.some(r => ['admin', 'vanzari', 'productie'].includes(r));
  const alMeu = (Object.keys(DEPARTAMENTE) as Departament[]).filter(d => roluri.includes(d)), [vedere, setVedere] = useState<string>(''), [text, setText] = useState(''), [stare, setStare] = useState(''), [ocupat, setOcupat] = useState(''), [eroare, setEroare] = useState('');
  const { date, eroare: citire, incarcat, reincarca } = useDate(can('cereri') !== 'none' && user ? async () => {
    const [cereri, randuri, oameni] = await Promise.all([pb.collection('cereri').getFullList<Cerere>({ sort: '-created', requestKey: null, fields: 'id,numar,titlu,client,stare,deadline_tip,deadline,emisa_la,urmarire_la,agent,colaboratori,tipologii,comanda' }), pb.collection('cereri_departamente').getFullList<Rand>({ fields: 'id,cerere,departament,stare,preluat_de', requestKey: null }), pb.collection('users').getFullList<Om>({ fields: 'id,nume_complet,name', requestKey: null })]);
    return { cereri, randuri, oameni: new Map(oameni.map(o => [o.id, o.nume_complet || o.name || ''])) };
  } : null, ['cereri', 'cereri_departamente'], user?.id);
  const deschisa = (c: Cerere) => !['acceptata', 'refuzata', 'anulata'].includes(c.stare), acum = new Date().toISOString();
  const vederi = useMemo(() => {
    const c = date?.cereri || [], r = date?.randuri || [], eu = user?.id;
    return [
      ...(alMeu.length && !roluri.includes('admin') ? [{ id: 'departament', nume: 'De preluat', f: c.filter(x => deschisa(x) && r.some(y => y.cerere === x.id && alMeu.includes(y.departament) && y.stare === 'nou')) }, { id: 'preluate', nume: 'Preluate de mine', f: c.filter(x => deschisa(x) && r.some(y => y.cerere === x.id && y.preluat_de === eu) && !['completata', 'oferta_trimisa'].includes(x.stare)) }] : []),
      ...(comercialRol ? [{ id: 'mele', nume: 'Cererile mele', f: c.filter(x => deschisa(x) && (x.agent === eu || x.colaboratori?.includes(eu || ''))) }, { id: 'actiune', nume: 'Așteaptă agentul', f: c.filter(x => ['feedback', 'completata'].includes(x.stare)) }, { id: 'urmarire', nume: 'De reamintit clientului', f: c.filter(x => x.stare === 'oferta_trimisa' && x.urmarire_la && x.urmarire_la.replace(' ', 'T') <= acum) }] : []),
      ...(roluri.includes('aprovizionare') ? [{ id: 'preturi', nume: 'Așteaptă prețuri', f: c.filter(x => x.stare === 'asteapta_preturi') }] : []),
      { id: 'deschise', nume: 'Toate deschise', f: c.filter(deschisa) }, { id: 'inchise', nume: 'Încheiate', f: c.filter(x => !deschisa(x)) },
    ];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, user?.id]);
  const aleasa = vederi.find(v => v.id === vedere) || vederi.find(v => v.f.length && v.id !== 'inchise') || vederi[0], simplu = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const randuri = (text.trim() ? date?.cereri || [] : aleasa.f).filter(c => (!stare || c.stare === stare) && simplu(`${c.numar} ${c.titlu} ${c.client} ${c.tipologii?.join(' ')}`).includes(simplu(text.trim())));
  const preia = async (c: Cerere, departament: Departament) => { setOcupat(c.id); setEroare(''); try { await comercial(`cereri/${c.id}/departament/preia`, { departament }); } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(''); void reincarca(); } };
  if (!loading && can('cereri') === 'none') return <Pagina titlu="Cereri"><Gol icon={Inbox} titlu="Nu ai acces la cereri" text="Accesul se dă din Administrare, Drepturi pe rol."/></Pagina>;
  return <Pagina ghid="requests" titlu="Cereri" subtitlu="De la solicitarea clientului la comanda fermă." actiuni={comercialRol && <ButonLink href="/cereri/nou" fel="principal" icon={Plus}>Cerere nouă</ButonLink>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare || citire}</Avertizare>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div role="tablist" aria-label="Liste de cereri" className="flex max-w-full gap-1 overflow-x-auto rounded-lg bg-slate-200/60 p-1">{vederi.map(v => <button key={v.id} role="tab" aria-selected={!text && aleasa.id === v.id} type="button" onClick={() => { setVedere(v.id); setText(''); }} className={`whitespace-nowrap px-3 py-1.5 text-sm ${!text && aleasa.id === v.id ? 'bg-white font-semibold text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{v.nume}{v.f.length > 0 && v.id !== 'inchise' && <span className="ml-1.5 text-xs text-slate-500">{v.f.length}</span>}</button>)}</div>
      <div className="flex w-full flex-wrap gap-2 sm:w-auto"><Alegere aria-label="Filtrează după status" className="sm:!w-48" value={stare} onChange={e => setStare(e.target.value)}><option value="">Toate statusurile</option>{(Object.keys(STARI_CERERE) as StareCerere[]).filter(x => x !== 'ciorna').map(x => <option key={x} value={x}>{STARI_CERERE[x].nume}</option>)}</Alegere><label className="relative w-full sm:w-72"><Search size={16} className="absolute left-3 top-2.5 text-slate-400"/><Intrare type="search" aria-label="Caută cereri" placeholder="Caută în toate cererile" value={text} onChange={e => setText(e.target.value)} style={{ paddingLeft: 36 }}/></label></div></div>
    {!incarcat ? <SeIncarca/> : <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">{!randuri.length ? <Gol icon={Inbox} titlu={text || stare ? 'Nicio cerere găsită' : 'Nimic în această listă'} text={text || stare ? undefined : comercialRol ? 'Cererile noi apar aici imediat ce sunt lansate.' : 'Vei primi o notificare când apare o cerere pentru departamentul tău.'}/> : <ul className="divide-y divide-slate-100">{randuri.slice(0, 200).map(c => {
      const dep = date!.randuri.filter(r => r.cerere === c.id), liber = deschisa(c) && !roluri.includes('admin') ? dep.find(r => alMeu.includes(r.departament) && r.stare === 'nou') : undefined, s = STARI_CERERE[c.stare] || STARI_CERERE.lansata;
      const zile = c.deadline ? Math.ceil((new Date(c.deadline.replace(' ', 'T')).getTime() - Date.parse(acum)) / 864e5) : null;
      return <li key={c.id} className="group relative flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3.5 hover:bg-slate-50">
        <div className="min-w-0 flex-1 basis-64"><Link prefetch={false} href={`/cereri/${c.id}`} className="block truncate text-sm font-semibold text-slate-900 after:absolute after:inset-0 group-hover:text-indigo-700">{c.titlu}</Link><p className="mt-0.5 truncate text-xs text-slate-500"><span className="font-medium text-slate-700">{c.client}</span> · {c.numar} · {date!.oameni.get(c.agent)} · {dataRo(c.emisa_la)}</p></div>
        {dep.length > 0 && <div className="flex flex-wrap gap-x-3 gap-y-1">{dep.map(r => <span key={r.id} title={`${DEPARTAMENTE[r.departament]}: ${STARI_DEPARTAMENT[r.stare]}${r.preluat_de ? ` · ${date!.oameni.get(r.preluat_de)}` : ''}`} className="inline-flex items-center gap-1.5 text-xs text-slate-600"><span className={`h-2 w-2 rounded-full ${TON_DEP[r.stare]}`}/>{DEPARTAMENTE[r.departament]}</span>)}</div>}
        <span className={`w-32 text-xs ${deschisa(c) && zile !== null && zile < 0 ? 'font-semibold text-red-700' : deschisa(c) && zile !== null && zile <= 3 ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>{c.deadline ? dataRo(c.deadline) : DEADLINE[c.deadline_tip]}</span>
        <span className="w-40">{c.stare === 'oferta_trimisa' && c.urmarire_la && c.urmarire_la.replace(' ', 'T') <= acum ? <Eticheta ton="amber"><Bell size={12}/>Sună clientul</Eticheta> : <Eticheta ton={s.ton} punct>{c.stare === 'feedback' ? <AlertCircle size={12}/> : null}{s.nume}</Eticheta>}</span>
        {liber && <span className="relative z-10"><Buton mic fel="principal" ocupat={ocupat === c.id} onClick={() => void preia(c, liber.departament)}>Preia</Buton></span>}
        {!c.comanda && (roluri.some(r => ['admin', 'productie'].includes(r)) || c.agent === user?.id || c.colaboratori?.includes(user?.id || '')) && <span className="relative z-10"><Sterge mic nume="Șterge cererea" intrebare={intrebareCerere(c.titlu)} sterge={() => comercial(`cereri/${c.id}/sterge`)} onEroare={setEroare} onGata={() => void reincarca()}/></span>}
      </li>; })}</ul>}</div>}
  </Pagina>;
}
