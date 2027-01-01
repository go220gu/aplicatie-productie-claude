"use client";
import { useMemo, useRef, useState } from 'react';
import { Library } from 'lucide-react';
import { apel, mesajEroare } from '@/lib/apel';
import { useDate } from '@/hooks/useDate';
import type { Echipa, EchipaLibrarie } from '@/lib/campanii/tipuri';
import type { Punct } from '@/lib/campanii/zone';
import { Avertizare, Card, Gol, Pagina, SeIncarca } from '@/components/ui/Baza';
import Echipe from './Echipe';
import HartaCampanie, { type HartaRef } from './HartaCampanie';

type Date1 = { echipe: EchipaLibrarie[]; poate: boolean };
const GOL_ = new Map<string, string>();
const useCampanii = (l?: EchipaLibrarie[]) => useMemo(() => new Map((l || []).map(e => [e.id, e.campanii])), [l]);
/** Librăria de echipe: aceleași date, aceeași hartă și aceleași zone ca în campanie, refolosite oriunde. */
export default function PaginaLibrarie() {
  const harta = useRef<HartaRef>(null), { date, eroare: rau } = useDate(() => apel<Date1>('/api/campanii/librarie'), [], ''), [scris, setScris] = useState<Date1 | null>(null), d = scris || date, [aleasa, setAleasa] = useState(''), [deseneaza, setDeseneaza] = useState(false), [eroare, setEroare] = useState(''), coada = useRef<Promise<unknown>>(Promise.resolve()), cate = useCampanii(d?.echipe);
  const scrie = (a: string, corp: object) => { setEroare(''); const f = coada.current.then(async () => { setScris(await apel<Date1>(`/api/campanii/librarie/${a}`, corp)); return true; }); coada.current = f.catch(() => {}); return f; }, incearca = (a: string, corp: object) => scrie(a, corp).catch(async e => { setEroare(mesajEroare(e)); setScris(await apel<Date1>('/api/campanii/librarie').catch(() => null) || scris); return false; });
  if (!d) return <Pagina titlu="Librăria de echipe" inapoi={{ href: '/campanii', nume: 'Campanii' }}>{rau ? <Avertizare ton="red">{rau}</Avertizare> : <SeIncarca/>}</Pagina>;
  const schimba = (id: string, corp: object, local: Partial<Echipa>) => { setScris(v => ({ ...(v || d), echipe: (v || d).echipe.map(e => e.id === id ? { ...e, ...local } : e) })); void incearca('pozitie', { id, ...corp }); }, echipa = d.echipe.find(e => e.id === aleasa), alege = (id: string) => { setAleasa(id); setDeseneaza(false); const e = d.echipe.find(x => x.id === id); if (e?.pozata) harta.current?.spre(e, 7.5); };
  const raza = (id: string, km: number, gata: boolean) => { if (gata) schimba(id, { raza: km }, { raza: km }); else setScris({ ...d, echipe: d.echipe.map(e => e.id === id ? { ...e, raza: km } : e) }); }, zona = (z: Punct[] | null) => { if (z && echipa) schimba(echipa.id, { zona_noua: z }, { zona: [...echipa.zona, z] }); }, judet = (id: string, cod: string) => { const e = d.echipe.find(x => x.id === id); if (!e) return; const pune = !e.judete.includes(cod); schimba(id, { judet: cod, pune }, { judete: pune ? [...e.judete, cod] : e.judete.filter(x => x !== cod) }); };
  return <Pagina lat titlu="Librăria de echipe" ghid="campanii" inapoi={{ href: '/campanii', nume: 'Campanii' }} subtitlu="Echipele cu care lucrezi des. Le adaugi în orice campanie, cu oamenii, baza și zona lor."><Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare>
    {!d.poate && !d.echipe.length ? <Card><Gol icon={Library} titlu="Nicio echipă în librărie"/></Card> : <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[25rem_minmax(0,1fr)]"><div className="order-2 flex max-h-[42rem] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:order-1 lg:h-[max(34rem,calc(100dvh-13rem))] lg:max-h-none"><Echipe echipe={d.echipe} cate={cate} librarie={cate} aleasa={aleasa} poate={d.poate} onAlege={alege} scrie={(a, c) => a === 'sterge-echipa' ? incearca(a, c) : scrie(a, c)} onLasa={(e, x, y) => { const p = harta.current?.punctLa(x, y); if (p) schimba(e.id, p, { ...p, pozata: true, baza: '' }); }} onRaza={raza} onAcoperire={schimba} deseneaza={deseneaza} onDeseneaza={setDeseneaza}/></div>
      <HartaCampanie ref={harta} className="order-1 h-[50vh] min-h-[20rem] lg:order-2 lg:h-[max(34rem,calc(100dvh-13rem))]" locatii={[]} echipe={d.echipe} aCui={GOL_} aleasa={aleasa} locatia="" traseu={null} poate={d.poate} muta={false} deseneaza={deseneaza} onZona={zona} onJudet={judet} onEchipa={alege} onLocatie={() => {}} onPozitie={(id, p) => schimba(id, p, p)} onRaza={(id, km) => raza(id, km, true)} onMutaLocatie={() => {}}/></div>}</Pagina>;
}
