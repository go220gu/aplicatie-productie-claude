"use client";
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, KeyRound } from 'lucide-react';
import type { RecordModel } from 'pocketbase';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useLanguage } from '@/context/LanguageContext';
import { apel, mesajEroare } from '@/lib/apel';
import { numar, TIPOLOGII } from '@/lib/comercial';
import { MODULE_IMPLICITE } from '@/lib/module';
import { curataSerii, SERII_IMPLICITE, type Serii } from '@/lib/serii';
import AccesExterior from '@/components/instalare/AccesExterior';
import { AlegeGazduirea, type Gazduire } from '@/components/instalare/AlegeGazduirea';
import { PASI_AMANATI, PasDateFirma, PasDepartamente, PasLimba, PasModule, PasSerii, PasTipologii, type DateFirma, type Limba, type Valori } from '@/components/instalare/PasiFirma';
import PasMeniu from '@/components/instalare/PasMeniu';
import { cuOrdineFirma, ordineFirma } from '@/lib/uiCustomization';
import { PasNotificari } from '@/components/notificari/SetNotificari';
import { LINISTE_IMPLICITA, type CenterSettings } from '@/lib/notificationCenter';
import { aplicaSetul, setulAles, type SetNotificari } from '@/lib/notificationDefaults';
import { centerRequest } from '@/lib/notificationClient';
import { LocuriStocare } from '@/components/instalare/Stocare';
import PaginaAdmin from '@/components/admin/PaginaAdmin';
import { Avertizare, Buton, ButonLink, Eticheta, Gol, SeIncarca } from '@/components/ui/Baza';

const kit = <T,>(cale: string, corp?: unknown) => apel<T>(`/__kit/${cale}`, corp);
const PASI = [['limba', 'Limba'], ['gazduire', 'Găzduire'], ['firma', 'Firma'], ['module', 'Ce folosiți'], ['meniu', 'Meniul'], ['departamente', 'Departamente'], ['serii', 'Numerotare'], ['tipologii', 'Tipologii'], ['notificari', 'Notificări'], ['stocare', 'Fișierele comenzilor'], ['acces', 'Acces din afară']] as const;
type Pas = typeof PASI[number][0];
type Date_ = { limba: Limba; firma: DateFirma; module: string[]; dep: string[]; fixe: string[]; valori: Valori; serii: Serii; tipologii: string[]; ordine: string[]; pentruToti: boolean };
const lista = (v: unknown) => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [], zecimal = (v: unknown) => v ? String(v).replace('.', ',') : '';
/** Reluarea pașilor de la prima pornire. Nu șterge nimic: fiecare pas salvează numai ce se vede în el. */
export default function Initializare() {
  const { isAdmin, isLoading } = useAuth(), { setLocale } = useLanguage(), [s, setS] = useState<RecordModel | null>(null), [d, setD] = useState<Date_ | null>(null), [pas, setPas] = useState<Pas>('limba'), [sigla, setSigla] = useState<File | null>(null), [eroare, setEroare] = useState(''), [info, setInfo] = useState(''), [ocupat, setOcupat] = useState(false), [gazduire, setGazduire] = useState<Gazduire | null>(null), [centru, setCentru] = useState<{ revision: number; settings: CenterSettings; set: SetNotificari | '' } | null>(null);
  const incarca = useCallback(async () => {
    try {
      const [r, t] = await Promise.all([pb.collection('app_settings').getList(1, 1, { requestKey: null }), pb.collection('global_tags').getFullList({ filter: 'tip="utilaj" && activ=true', sort: 'nume', requestKey: null })]), x = r.items[0], nume = t.map(y => String(y.nume));
      setS(x); setD({ limba: x.limba === 'en' ? 'en' : 'ro', firma: { ...x.firma, nume: x.nume_firma || '' }, module: Array.isArray(x.module) ? lista(x.module) : MODULE_IMPLICITE, dep: nume, fixe: nume, valori: { tva: zecimal(x.cota_tva), curs: zecimal(x.curs_eur), moneda: x.moneda_implicita || 'RON' }, serii: curataSerii(x.serii).serii || SERII_IMPLICITE, tipologii: lista(x.tipologii).length ? lista(x.tipologii) : TIPOLOGII, ordine: ordineFirma(x.comenzi_defaults), pentruToti: false });
    } catch (e) { setEroare(mesajEroare(e)); }
  }, []);
  useEffect(() => { if (isAdmin && pas === 'notificari') void centerRequest('admin').then((r: { revision: number; settings: CenterSettings }) => setCentru({ revision: r.revision, settings: r.settings, set: setulAles(r.settings) })).catch(e => setEroare(mesajEroare(e))); }, [isAdmin, pas]);
  useEffect(() => { if (!isAdmin) return; void Promise.resolve().then(() => { const p = new URLSearchParams(location.search).get('pas'); if (PASI.some(x => x[0] === p)) setPas(p as Pas); return incarca(); }); void kit<{ gazduire: Gazduire }>('acces').then(a => setGazduire(a.gazduire || 'local')).catch(() => setGazduire(null)); }, [isAdmin, incarca]);
  if (isLoading) return <PaginaAdmin titlu="Inițializare"><SeIncarca/></PaginaAdmin>;
  if (!isAdmin) return <PaginaAdmin titlu="Inițializare"><Gol icon={KeyRound} titlu="Pagină rezervată administratorului"/></PaginaAdmin>;
  if (!s || !d) return <PaginaAdmin titlu="Inițializare"><Avertizare ton="red">{eroare}</Avertizare>{!eroare && <SeIncarca/>}</PaginaAdmin>;
  const i = PASI.findIndex(x => x[0] === pas), pune = (x: Partial<Date_>) => setD({ ...d, ...x }), ramase = lista(s.ramase), cuKit = !['gazduire', 'stocare', 'acces'].includes(pas) || gazduire !== null, mergi = (n: number) => { setPas(PASI[n][0]); setEroare(''); setInfo(''); window.scrollTo({ top: 0 }); };
  const salveaza = async () => {
    setEroare(''); setInfo(''); const x: Record<string, unknown> = {};
    if (pas === 'limba') { x.limba = d.limba; setLocale(d.limba, true); }
    if (pas === 'firma') { const { nume, ...rest } = d.firma; if (!nume?.trim()) return setEroare('Scrie numele firmei.'); x.nume_firma = nume.trim(); x.firma = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]).filter(([, v]) => v)); if (sigla) { if (sigla.size > 2 * 1048576) return setEroare('Sigla trebuie să aibă cel mult 2 MB.'); x.logo = sigla; } }
    if (pas === 'module') x.module = d.module;
    if (pas === 'meniu') x.comenzi_defaults = cuOrdineFirma((await pb.collection('app_settings').getOne(s.id, { fields: 'comenzi_defaults', requestKey: null })).comenzi_defaults, d.ordine, d.pentruToti);
    if (pas === 'departamente') { const tva = numar(d.valori.tva), curs = d.valori.curs.trim() ? numar(d.valori.curs) : 0; if (tva === null || tva < 0 || tva > 100) return setEroare('Verifică TVA.'); if (curs === null || curs < 0) return setEroare('Verifică cursul.'); Object.assign(x, { cota_tva: tva, curs_eur: curs, moneda_implicita: d.valori.moneda, firma: { ...s.firma, conditii: d.firma.conditii?.trim() || '' } }); }
    if (pas === 'serii') { const r = curataSerii(d.serii); if (r.eroare) return setEroare(r.eroare); x.serii = r.serii; }
    if (pas === 'tipologii') { if (!d.tipologii.length) return setEroare('Alege cel puțin o tipologie.'); x.tipologii = d.tipologii; }
    if (ramase.includes(pas)) x.ramase = ramase.filter(y => y !== pas);
    setOcupat(true);
    try {
      if (pas === 'notificari' && centru) await centerRequest('config', { revision: centru.revision, settings: centru.set && centru.set !== setulAles(centru.settings) ? aplicaSetul(centru.settings, centru.set) : centru.settings });
      if (pas === 'departamente') for (const nume of d.dep.filter(y => !d.fixe.includes(y))) await pb.collection('global_tags').create({ nume: nume.replace(/_/g, ' '), tip: 'utilaj', culoare: '#475569', activ: true }, { requestKey: null });
      if (Object.keys(x).length) { await pb.collection('app_settings').update(s.id, x, { requestKey: null }); if (pas === 'meniu') window.dispatchEvent(new CustomEvent('ui-customization-updated')); }
      await incarca(); if (i < PASI.length - 1) mergi(i + 1); else setInfo('Gata. Toate setările sunt salvate.');
    } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); }
  };
  return <PaginaAdmin titlu="Inițializare" subtitlu="Pașii de la prima pornire. Datele, comenzile și conturile rămân neatinse."><div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
    <nav aria-label="Pașii inițializării" className="rounded-xl border border-slate-200 bg-white p-2"><ol className="flex gap-1 overflow-x-auto lg:block lg:space-y-0.5">{PASI.map(([id, nume], n) => <li key={id} className="shrink-0"><button type="button" aria-current={id === pas ? 'step' : undefined} onClick={() => mergi(n)} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${id === pas ? 'bg-indigo-50 font-semibold text-indigo-700' : 'text-slate-600 hover:bg-slate-50'}`}><span className="w-4 text-xs text-slate-500">{n + 1}</span><span className="flex-1">{nume}</span>{ramase.includes(id) && <Eticheta ton="amber">De setat</Eticheta>}</button></li>)}</ol></nav>
    <div className="min-w-0 space-y-6">
    {cuKit && ['stocare', 'acces'].includes(pas) && <section className="min-w-0">{pas === 'stocare' ? <LocuriStocare apel={kit}/> : <div className="rounded-xl border border-slate-200 bg-white p-6"><AccesExterior key={gazduire} apel={kit} server={gazduire === 'propriu'}/></div>}</section>}
    <form className="min-w-0 rounded-xl border border-slate-200 bg-white p-6" onSubmit={e => { e.preventDefault(); void salveaza(); }}><Avertizare ton="red">{eroare}</Avertizare><Avertizare ton="green">{info}</Avertizare>
      {!cuKit && <Avertizare>{PASI_AMANATI[pas]}: se administrează din kitul Craftelis, iar aplicația nu rulează acum din el.</Avertizare>}
      {pas === 'limba' && <PasLimba valoare={d.limba} onSchimba={limba => pune({ limba })}/>}
      {pas === 'firma' && <PasDateFirma firma={d.firma} onSchimba={firma => pune({ firma })} sigla={s.logo} onSigla={setSigla}/>}
      {pas === 'module' && <PasModule module={d.module} onSchimba={module => pune({ module })}/>}
      {pas === 'meniu' && <PasMeniu ordine={d.ordine} module={d.module} onSchimba={ordine => pune({ ordine })} pentruToti={d.pentruToti} onPentruToti={pentruToti => pune({ pentruToti })}/>}
      {pas === 'departamente' && <PasDepartamente dep={d.dep} fixe={d.fixe} onDep={dep => pune({ dep })} valori={d.valori} onValori={valori => pune({ valori })} conditii={d.firma.conditii || ''} onConditii={v => pune({ firma: { ...d.firma, conditii: v } })}/>}
      {pas === 'serii' && <PasSerii serii={d.serii} onSchimba={serii => pune({ serii })} existente/>}
      {pas === 'tipologii' && <PasTipologii alese={d.tipologii} onSchimba={tipologii => pune({ tipologii })}/>}
      {pas === 'notificari' && (centru ? <PasNotificari set={centru.set} onSet={set => setCentru({ ...centru, set })} liniste={centru.settings.quiet || LINISTE_IMPLICITA} onLiniste={quiet => setCentru({ ...centru, settings: { ...centru.settings, quiet } })}/> : !eroare && <SeIncarca/>)}
      {pas === 'gazduire' && cuKit && <><h2 className="text-xl font-bold">Unde rulează aplicația</h2><p className="mb-6 mt-1 text-sm text-slate-500">Mutarea pe alt server se face cu o copie de siguranță, din Instalare și copii.</p><AlegeGazduirea valoare={gazduire || 'local'} onAlege={g => { setEroare(''); void kit<{ gazduire: Gazduire }>('acces/gazduire', { gazduire: g }).then(a => setGazduire(a.gazduire)).catch(e => setEroare(mesajEroare(e))); }}/></>}
      <div className={`flex flex-wrap items-center justify-between gap-2 ${['stocare', 'acces'].includes(pas) ? '' : 'mt-8 border-t border-slate-100 pt-5'}`}><Buton icon={ArrowLeft} disabled={!i || ocupat} onClick={() => mergi(i - 1)}>Înapoi</Buton><span className="flex gap-2">{i < PASI.length - 1 ? <Buton fel="discret" disabled={ocupat} onClick={() => mergi(i + 1)}>Sari peste</Buton> : <ButonLink href="/admin">Înapoi la Administrare</ButonLink>}<Buton type="submit" fel="principal" ocupat={ocupat}>{i < PASI.length - 1 ? <>Salvează și continuă<ArrowRight size={16}/></> : <>Încheie<Check size={16}/></>}</Buton></span></div></form></div>
  </div></PaginaAdmin>;
}
