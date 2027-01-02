"use client";
import { useMemo, useState, type ComponentProps } from 'react';
import Link from 'next/link';
import { Settings, SlidersHorizontal } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import { useCalendarToday } from '@/hooks/useCalendarToday';
import { useSetariFirma } from '@/hooks/useSetariFirma';
import { sectiuniZi, type DateZi, type IdSectiune, type MaterialAsteptat, type Sectiune, type StocMic } from '@/lib/ziuaMea';
import { clientiiAgentului, GRAFICE, incarcare, inOrdine, numeWidget, optiuniWidget, preferinteAcasa, termene, TOATE_WIDGETURILE, widgeturiImplicite, type ComandaBani, type IdGrafic, type IdWidget, type OptiuniWidget as Opt, type PreferinteAcasa, type Target } from '@/lib/acasa';
import { formatCantitate, type StareCerere } from '@/lib/comercial';
import { apel, comercial, mesajEroare } from '@/lib/apel';
import { isOrderedMaterial, type OrderedMaterial } from '@/lib/mobileProcurement';
import { procurementSummary } from '@/lib/procurementReceipts';
import { machinesForOperator, type MachineTag } from '@/lib/machineCalendar';
import { Avertizare, Buton, Dialog, Pagina, SeIncarca } from '@/components/ui/Baza';
import { anunta } from '@/components/ui/Anulare';
import { Confirma } from '@/components/logistica/Ferestre';
import Bara, { LucrareNoua } from '@/components/acasa/Bara';
import Cadru, { Cifra, InCifre } from '@/components/acasa/Cadru';
import Personalizeaza from '@/components/acasa/Personalizeaza';
import Curs from '@/components/acasa/Curs';
import { Clienti, Conversie, Evolutie, Tinta } from '@/components/acasa/Financiare';
import { Incarcare, Statusuri, Termene7 } from '@/components/acasa/Productie';
import Mozaic from '@/components/acasa/Mozaic';
import OptiuniWidget from '@/components/acasa/OptiuniWidget';

const ACTIUNI: Partial<Record<IdSectiune, string>> = { livrari: 'Confirmă livrarea', termene: 'Confirmă termenul' };
const FINANCIARE: IdGrafic[] = ['target', 'evolutie', 'clientiFirma', 'clientiMei'];
type LivrareDeConfirmat = ComponentProps<typeof Confirma>['livrare'];
type ComandaZi = DateZi['comenzi'][number];
type RandClient = { client_ref?: string; client?: string; agent_vanzari_ref?: string; created?: string };
/** Ce s-a comandat și nu a venit încă; recepțiile sunt ținute de server, nu pe comandă. */
async function materialeAsteptate(): Promise<MaterialAsteptat[]> {
  const l: OrderedMaterial[] = []; for (let p = 1, pagini = 1; p <= pagini && p <= 10; p++) { const x = await apel<{ items: OrderedMaterial[]; pages: number }>(`/api/ordered-materials?flows=oprit,in_curs,terminat&ignoreDelivered=1&page=${p}`); l.push(...x.items); pagini = x.pages; }
  return l.filter(isOrderedMaterial).map(m => { const s = procurementSummary(m.row, m.state); return { id: m.key, nume: m.row.nume, comanda: m.orderId, furnizor: m.row.furnizor, ramas: `${formatCantitate(s.pending || s.missing)}${s.received > 0 ? ' rămase' : ' de primit'}` }; });
}
async function stocuriMici(): Promise<StocMic[]> {
  const alerte = await pb.collection('material_stock_alerts').getFullList<{ prag_min: number; expand?: { material_id?: { id: string; nume: string; stoc_curent: number; unitate_masura: string } } }>({ filter: 'active=true', expand: 'material_id', requestKey: null });
  return alerte.flatMap(a => { const m = a.expand?.material_id; return m && Number(m.stoc_curent) <= Number(a.prag_min) ? [{ id: m.id, nume: m.nume, stoc: `${formatCantitate(m.stoc_curent)} ${m.unitate_masura}`, prag: `${formatCantitate(a.prag_min)} ${m.unitate_masura}` }] : []; });
}
export default function Acasa() {
  const { user, refreshAuth } = useAuth(), { can, loading } = usePermissions(), azi = useCalendarToday(), { mele } = useSetariFirma(), roluri = useMemo(() => (user?.roluri || []) as string[], [user]);
  const [extinse, setExtinse] = useState<string[]>([]), [dialog, setDialog] = useState<PreferinteAcasa | null>(null), [setari, setSetari] = useState(false), [reglat, setReglat] = useState<IdWidget | null>(null), [eroare, setEroare] = useState(''), [curs, setCurs] = useState(0), [mutat, setMutat] = useState<IdWidget[] | null>(null), [livrata, setLivrata] = useState<LivrareDeConfirmat | null>(null), [ocupat, setOcupat] = useState('');
  const admin = roluri.includes('admin'), birou = roluri.some(r => ['admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'aprovizionare'].includes(r)), cereri = birou && can('cereri') !== 'none', firma = admin || roluri.includes('productie');
  const pref = useMemo(() => preferinteAcasa(user?.preferinte), [user]), implicite = useMemo(() => widgeturiImplicite(roluri), [roluri]);
  const vizibil = (id: IdWidget, p = pref) => !p.ascunse.includes(id) && (p.adaugate.includes(id) || implicite.includes(id) || !admin && !(id in GRAFICE));
  const bani = birou && (admin || roluri.some(r => ['vanzari', 'productie'].includes(r))) && FINANCIARE.some(id => vizibil(id)), palnie = cereri && vizibil('conversie'), op = (id: IdWidget) => optiuniWidget(id, pref), interval = op('conversie').interval;
  const cuClienti = bani && vizibil('clientiMei'), aprov = (admin || roluri.includes('aprovizionare')), cuMateriale = aprov && can('aprovizionare') !== 'none' && vizibil('materiale'), cuStoc = aprov && can('magazie') !== 'none' && vizibil('stoc'), cuPostcalcul = (aprov || firma) && vizibil('postcalcul');
  const { date, eroare: citire, incarcat, reincarca } = useDate(user && !loading ? async () => {
    const o = { requestKey: null }, gol = <T,>() => Promise.resolve([] as T[]), anul = `${Number(azi.slice(0, 4)) - 1}-${azi.slice(5, 7)}-01`, trecut = new Date(Date.now() - Number(interval) * 864e5).toISOString().replace('T', ' ');
    const [c, r, comenzi, articole, livrari, sarcini, departamente, agenti, definitii, vandute, cereri90, s, fise, istoric, materiale, stoc, postcalcul] = await Promise.all([
      cereri ? pb.collection('cereri').getFullList<DateZi['cereri'][number]>({ filter: 'stare!="acceptata" && stare!="refuzata" && stare!="anulata"', sort: 'created', fields: 'id,numar,titlu,client,stare,agent,colaboratori,urmarire_la,deadline', ...o }) : gol<DateZi['cereri'][number]>(),
      cereri ? pb.collection('cereri_departamente').getFullList<DateZi['randuri'][number]>({ filter: 'stare!="completat"', fields: 'cerere,departament,stare,preluat_de', ...o }) : gol<DateZi['randuri'][number]>(),
      pb.collection('comenzi').getFullList<ComandaZi>({ filter: 'status!="livrat" && status!="anulata" && status!="cerere" && id !~ "mtj%"', sort: 'termen_limita', fields: 'id,numar,ibee_id,titlu,client,status,este_ferma,termen_limita,tip_deadline,termen_solicitat,planificare_resurse,agent_vanzari_ref,status_flux', ...o }),
      pb.collection('comenzi_articole').getFullList<DateZi['articole'][number]>({ filter: 'comanda.status!="livrat" && comanda.status!="anulata"', fields: 'id,comanda,nume,cantitate,um,exclus,bt_necesar,bt_stare,etapa', ...o }),
      pb.collection('livrari').getFullList<DateZi['livrari'][number]>({ filter: 'stare!="anulata" && comanda.status!="livrat"', fields: 'id,comanda,data,stare,linii,adresa', ...o }),
      pb.collection('personal_tasks').getFullList<DateZi['sarcini'][number]>({ filter: pb.filter('user={:u} && done=false', { u: user.id }), fields: 'id,titlu,text,done,deadline', ...o }).catch(() => []),
      pb.collection('global_tags').getFullList<MachineTag>({ filter: 'tip="utilaj" && activ=true', expand: 'linked_operators.user_associated', ...o }),
      pb.collection('agenti_vanzari').getFullList<{ id: string }>({ filter: pb.filter('user_account={:u}', { u: user.id }), fields: 'id', ...o }),
      pb.collection('workflow_statuses').getFullList<{ slug: string; nume: string; culoare: string }>({ sort: 'ordine', fields: 'slug,nume,culoare', ...o }),
      bani ? pb.collection('comenzi').getFullList<ComandaBani>({ filter: pb.filter('este_ferma=true && status!="anulata" && status!="cerere" && (created>={:a} || livrata_la>={:a})', { a: anul }), fields: 'id,client,client_ref,status,valoare_totala,moneda_valoare_totala,curs_la_data_comenzii,created,livrata_la,agent_vanzari_ref,cerere_ref,data_start', ...o }) : gol<ComandaBani>(),
      palnie ? pb.collection('cereri').getFullList<{ stare: StareCerere; agent: string }>({ filter: pb.filter('created>={:t}', { t: trecut }), fields: 'stare,agent', ...o }) : gol<{ stare: StareCerere; agent: string }>(),
      pb.collection('app_settings').getList(1, 1, { fields: 'curs_eur', ...o }),
      cuClienti ? pb.collection('clienti').getFullList<{ id: string; nume?: string; agent?: string }>({ fields: 'id,nume,agent', ...o }).catch(() => []) : gol<{ id: string; nume?: string; agent?: string }>(),
      cuClienti ? pb.collection('comenzi').getFullList<RandClient>({ filter: 'agent_vanzari_ref!="" && status!="cerere" && status!="anulata" && status!="releveu" && id !~ "mtj%"', fields: 'client,client_ref,agent_vanzari_ref,created', ...o }) : gol<RandClient>(),
      cuMateriale ? materialeAsteptate().catch(() => []) : gol<MaterialAsteptat>(), cuStoc ? stocuriMici().catch(() => []) : gol<StocMic>(),
      cuPostcalcul ? pb.collection('comenzi').getFullList<ComandaZi>({ filter: 'postcalcul_cerut=true && status!="anulata"', sort: 'created', fields: 'id,numar,ibee_id,titlu,client,status', ...o }) : gol<ComandaZi>(),
    ]);
    const agentiMei = agenti.map(a => a.id), alMeu = (x: { agent_vanzari_ref?: string }) => !!x.agent_vanzari_ref && agentiMei.includes(x.agent_vanzari_ref);
    return { cereri: c, randuri: r, comenzi, articole, livrari, sarcini, departamente: machinesForOperator(departamente, user.id, user.assigned_machines || []), agentiMei, definitii, vandute, vanduteMele: vandute.filter(alMeu), vanduteClienti: vandute.filter(clientiiAgentului(fise, istoric, agentiMei)), comenziMele: comenzi.filter(alMeu), cereri90, cereriMele: cereri90.filter(x => x.agent === user.id), materiale, stoc, postcalcul, curs: Number(s.items[0]?.curs_eur) || 0 };
  } : null, ['cereri', 'cereri_departamente', 'comenzi', 'comenzi_articole', 'livrari', 'personal_tasks', 'agenti_vanzari', 'clienti', 'workflow_statuses', 'global_tags', 'app_settings', ...(cuStoc ? ['materiale', 'material_stock_alerts'] : [])], [user?.id, azi, bani, palnie, interval, cuClienti, cuMateriale, cuStoc, cuPostcalcul].join(), 60_000);
  const sectiuni = useMemo(() => new Map<string, Sectiune>(date && user ? sectiuniZi({ ...date, azi, eu: user.id, roluri, module: z => can(z) !== 'none', inainte: Object.fromEntries((['livrari', 'lucru', 'reamintiri'] as const).map(id => [id, Number(optiuniWidget(id, pref).inainte)])) }).map(s => [s.id, s]) : []), [date, user, azi, roluri, can, pref]);
  // Administratorul poate adăuga orice widget, al oricărui rol; ceilalți aleg dintre ale lor.
  const disponibile = TOATE_WIDGETURILE.filter(id => id in GRAFICE ? (admin || implicite.includes(id)) && !(id === 'conversie' && !cereri) : sectiuni.has(id)), ordinea = inOrdine(disponibile, mutat || pref.ordine), arata = ordinea.filter(id => vizibil(id));
  const liste = arata.filter(id => !(id in GRAFICE)).map(id => sectiuni.get(id)!), cuLucru = liste.filter(s => s.randuri.length), libere = liste.filter(s => !s.randuri.length), urgente = cuLucru.reduce((n, s) => n + s.randuri.filter(r => r.ton === 'red').length, 0);
  const ora = new Date().getHours(), nume = String(user?.nume_complet || user?.name || '').split(' ')[0], text = new Date(`${azi}T12:00:00`).toLocaleDateString('ro-RO', { weekday: 'long', day: 'numeric', month: 'long' });
  const pastreaza = async (schimbari: Record<string, unknown>) => { try { await pb.collection('users').update(user!.id, { preferinte: { ...(user!.preferinte as object || {}), ...schimbari } }); await pb.collection('users').authRefresh({ requestKey: null }); refreshAuth(); return true; } catch { setEroare('Preferințele nu au putut fi salvate.'); return false; } };
  const comuta = (id: IdWidget) => setDialog(p => { const v = p!, sters = (l: string[]) => l.filter(x => x !== id); return vizibil(id, v) ? { ...v, ascunse: [...sters(v.ascunse), id], adaugate: sters(v.adaugate) } : { ...v, ascunse: sters(v.ascunse), adaugate: [...sters(v.adaugate), id] }; });
  const regleaza = (id: IdWidget, o: Opt) => pastreaza({ widgeturi: { ...pref.widgeturi, [id]: o } });
  // „Numai ale mele” înseamnă comenzile la care utilizatorul este agent; cine nu răspunde de toată firma le vede numai pe ale lui.
  const dintre = <T,>(id: IdWidget, toate: T[], mele: T[]) => firma && op(id).cui !== 'mele' ? toate : mele, deschise = (id: IdWidget) => firma || roluri.includes('vanzari') ? dintre(id, date!.comenzi, date!.comenziMele) : date!.comenzi;
  const comun = { azi, curs: curs || date?.curs || 0, firma }, reglabil = (id: IdWidget, indice: number) => ({ indice, nume: numeWidget(id, firma, op(id)), o: op(id), optiuni: () => setReglat(id) });
  const grafic = (id: IdGrafic, i: number) => ({
    target: () => <Tinta key={id} {...comun} comenzi={firma ? date!.vandute : date!.vanduteMele} target={pref.target} indice={i} onSalveaza={async (t: Target) => { await pastreaza({ target: t }); }}/>,
    evolutie: () => <Evolutie key={id} {...comun} {...reglabil(id, i)} comenzi={dintre(id, date!.vandute, date!.vanduteMele)}/>,
    clientiFirma: () => <Clienti key={id} {...comun} {...reglabil(id, i)} comenzi={date!.vandute} onPerioada={perioada => void regleaza(id, { ...op(id), perioada })}/>,
    clientiMei: () => <Clienti key={id} {...comun} {...reglabil(id, i)} comenzi={date!.vanduteClienti} gol={date!.agentiMei.length ? undefined : <span>Contul tău nu este legat de un agent.<br/>{admin ? <Link prefetch={false} href="/admin/agenti" className="font-medium text-indigo-700 hover:underline">Leagă-l din Administrare, Agenți</Link> : 'Administratorul face legătura în Administrare, Agenți.'}</span>} onPerioada={perioada => void regleaza(id, { ...op(id), perioada })}/>,
    conversie: () => <Conversie key={id} {...reglabil(id, i)} cereri={dintre(id, date!.cereri90, date!.cereriMele)}/>, statusuri: () => <Statusuri key={id} {...reglabil(id, i)} comenzi={deschise(id).filter(c => op(id).fel !== 'ferme' || c.este_ferma)} definitii={date!.definitii}/>,
    termene7: () => <Termene7 key={id} {...reglabil(id, i)} zile={termene(deschise(id), azi, Number(op(id).zile))}/>, incarcare: () => <Incarcare key={id} {...reglabil(id, i)} departamente={incarcare(date!.comenzi, azi, Number(op(id).zile))} calendar={can('calendar') !== 'none'}/>, curs: () => <Curs key={id} indice={i} onCurs={setCurs} salvat={date!.curs}/>,
  })[id]();
  // Cele două hotărâri de fiecare zi se iau direct din listă, fără să deschizi comanda.
  const face = async (id: IdSectiune, rand: Sectiune['randuri'][number]) => {
    setOcupat(rand.id); setEroare('');
    try {
      if (id === 'livrari') setLivrata(await pb.collection('livrari').getOne<LivrareDeConfirmat>(rand.id, { requestKey: null }));
      else { const c = date!.comenzi.find(x => x.id === rand.id); await comercial(`comenzi/${rand.id}/termen-decizie`, { data: String(c?.termen_solicitat || '').slice(0, 10) }); anunta(`Termen confirmat: ${rand.nota}, ${rand.titlu}`); await reincarca(); }
    } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(''); }
  };
  const poateFace = (id: IdSectiune) => id === 'livrari' ? can('livrari') === 'edit' : id === 'termene' && firma;
  const lista = (s: Sectiune, i: number) => { const id = s.id as IdSectiune, tot = extinse.includes(id), limita = Number(op(id).randuri); return <Cadru nume={numeWidget(id, firma, op(id))} optiuni={() => setReglat(id)} valoare={s.randuri.length} indice={i} actiuni={<Link prefetch={false} href={s.toate} className="px-1 text-sm font-medium text-indigo-700 hover:underline">Vezi toate</Link>} subsol={s.randuri.length > limita && <button type="button" className="font-medium text-indigo-700 hover:underline" onClick={() => setExtinse(e => tot ? e.filter(x => x !== id) : [...e, id])}>{tot ? 'Arată mai puține' : `Încă ${s.randuri.length - limita}`}</button>}>
        <ul className="-mt-3 divide-y divide-slate-200">{s.randuri.slice(0, tot ? undefined : limita).map(r => <li key={r.id} className="flex items-center gap-3"><Link prefetch={false} href={r.href} className="flex min-w-0 flex-1 items-center gap-3 py-2 hover:text-indigo-700"><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{r.titlu}</span>{r.detaliu && <span className="block truncate text-[13px] text-slate-500">{r.detaliu}</span>}</span>{r.nota && <span className={`shrink-0 text-[13px] font-medium ${r.ton === 'red' ? 'font-semibold text-red-700' : 'text-slate-700'}`}>{r.nota}</span>}</Link>{ACTIUNI[id] && poateFace(id) && <Buton mic ocupat={ocupat === r.id} onClick={() => void face(id, r)}>{ACTIUNI[id]}</Buton>}</li>)}</ul></Cadru>; };
  // Sus stau cifrele; dedesubt graficele și listele, în ordinea aleasă de utilizator.
  const IN_CIFRE: string[] = ['target', 'curs'], piese = !date ? [] : arata.filter(id => !IN_CIFRE.includes(id)).flatMap((id, i) => { const s = sectiuni.get(id), element = id in GRAFICE ? grafic(id as IdGrafic, i) : s?.randuri.length ? lista(s, i) : null; return element ? [{ id, nume: numeWidget(id, firma, op(id)), element }] : []; });
  const numar = (id: IdSectiune, nume: string, rosu = false) => { const s = vizibil(id) && sectiuni.get(id); return s ? [{ id, nume, n: s.randuri.length, text: s.randuri[0] ? [rosu && s.randuri[0].nota, s.randuri[0].detaliu.split(' · ')[0]].filter(Boolean).join(', ') : s.gol, href: s.toate, rosu }] : []; };
  const cifre = !date ? [] : [...numar('intarziate', 'Termene depășite', true), ...numar('livrari', numeWidget('livrari', firma, op('livrari'))), ...(vizibil('statusuri') && disponibile.includes('statusuri') ? [{ id: 'deschise', nume: 'Comenzi deschise', n: deschise('statusuri').filter(c => date.definitii.some(d => d.slug === c.status)).length, text: `${deschise('statusuri').filter(c => c.status === 'in_productie').length} în producție`, href: '/comenzi', rosu: false }] : [])];
  const cifreWidget = arata.filter(id => IN_CIFRE.includes(id));
  const aseaza = async (ordine: IdWidget[]) => { setMutat(ordine); await pastreaza({ zi: { ordine, ascunse: pref.ascunse, adaugate: pref.adaugate } }); setMutat(null); };
  return <Pagina lat ghid="home" titlu={`${ora < 11 ? 'Bună dimineața' : ora < 18 ? 'Bună ziua' : 'Bună seara'}${nume ? `, ${nume}` : ''}`} subtitlu={<span>{text.charAt(0).toUpperCase() + text.slice(1)}{urgente > 0 && <span className="ml-2 font-semibold text-red-700">{urgente === 1 ? 'Un lucru depășit' : `${urgente} lucruri depășite`}</span>}</span>}
    actiuni={<LucrareNoua/>}>
    <Bara onVazut={cand => pastreaza({ probleme_vazute: cand })} actiuni={<><Buton mic fel="discret" icon={SlidersHorizontal} disabled={!date} onClick={() => setDialog({ ...pref, ordine: ordinea })}>Personalizează</Buton>{mele.some(s => s.href) && <Buton mic fel="discret" icon={Settings} onClick={() => setSetari(true)}>Setări</Buton>}</>}/>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare || citire}</Avertizare>
    {!incarcat || !date ? !citire && <SeIncarca/> : <>
      {cifre.length + cifreWidget.length > 0 && <div className="cifre">{cifre.map(c => <Link key={c.id} prefetch={false} href={c.href} className="cifra group"><span className="block h-6 truncate text-sm text-slate-500 group-hover:text-indigo-700">{c.nume}</span><span className={`block text-[28px] font-semibold leading-9 tabular-nums ${c.rosu && c.n ? 'text-red-700' : 'text-slate-900'}`}><Cifra valoare={c.n}/></span><span className="block truncate text-[13px] text-slate-500">{c.text}</span></Link>)}<InCifre.Provider value>{cifreWidget.map((id, i) => grafic(id as IdGrafic, i))}</InCifre.Provider></div>}
      {!cuLucru.length && <div className="mt-6 border-b border-slate-300 pb-5"><p className="font-semibold text-slate-900">Nimic în așteptare</p><p className="mt-0.5 text-sm text-slate-500">Lista se actualizează singură când apare ceva pentru tine.</p></div>}
      <div data-tour="acasa-widgeturi" className="mt-4"><Mozaic piese={piese} onMuta={noi => { const mutate = [...noi]; void aseaza(ordinea.map(id => noi.includes(id) ? mutate.shift() as IdWidget : id)); }}/></div>
      {libere.length > 0 && cuLucru.length > 0 && <p className="mt-2 border-t border-slate-300 pt-3 text-[13px] text-slate-500"><span className="font-medium text-slate-700">Fără restanțe:</span> {libere.map(s => numeWidget(s.id as IdSectiune, firma, op(s.id as IdSectiune))).join(', ')}</p>}</>}
    {livrata && <Confirma livrare={livrata} onInchide={() => setLivrata(null)} onGata={reincarca}/>}
    {dialog && <Dialog lat="mare" titlu="Personalizează pagina Acasă" descriere={admin ? 'Poți folosi widgeturile tuturor tipurilor de utilizatori. Ordinea se schimbă și direct în pagină, trăgând widgetul de titlu. Setarea este numai pentru contul tău.' : 'Alege ce vezi. Ordinea se schimbă și direct în pagină, trăgând widgetul de titlu. Setarea este numai pentru contul tău.'} onInchide={() => setDialog(null)} actiuni={<><Buton onClick={() => setDialog({ ...dialog, ordine: [], ascunse: [], adaugate: [] })}>Revino la implicit</Buton><span className="flex-1"/><Buton onClick={() => setDialog(null)}>Renunță</Buton><Buton fel="principal" onClick={async () => { if (await pastreaza({ zi: { ordine: dialog.ordine, ascunse: dialog.ascunse, adaugate: dialog.adaugate } })) setDialog(null); }}>Salvează</Buton></>}>
      <Personalizeaza randuri={inOrdine(disponibile, dialog.ordine).map(id => ({ id, nume: numeWidget(id, firma), bifat: vizibil(id, dialog) }))} onComuta={comuta} onOrdine={ordine => setDialog({ ...dialog, ordine })}/></Dialog>}
    {reglat && <OptiuniWidget key={reglat} id={reglat} pref={pref} firma={firma} onInchide={() => setReglat(null)} onSalveaza={o => regleaza(reglat, o)}/>}
    {setari && <Dialog titlu="Setări" onInchide={() => setSetari(false)}><ul className="-mx-2">{mele.filter(s => s.href).map(s => <li key={s.id}><Link prefetch={false} href={s.href} className="block rounded-lg px-3 py-2.5 hover:bg-slate-50"><span className="block text-sm font-semibold text-slate-900">{s.nume}</span><span className="mt-0.5 block text-xs text-slate-500">{s.descriere}</span></Link></li>)}</ul></Dialog>}
  </Pagina>;
}
