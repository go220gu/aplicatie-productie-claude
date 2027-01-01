"use client";
import { useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Download, Plus, Settings2, Sparkles } from 'lucide-react';
import ReguliAI from '@/components/asistent/ReguliAI';
import { asistent, descarca } from '@/components/asistent/fisiere';
import { Avertizare, Buton, ButonLink, Card, Eticheta, Gol, oraRo, Pagina, SeIncarca } from '@/components/ui/Baza';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { usePermissions } from '@/hooks/usePermissions';
import { drafturiVechi, textDrafturi } from '@/lib/asistent/drafturiVechi';
import { reguliActive, type QuickQuoteRules } from '@/lib/asistent/reguli';
import { usd } from '@/lib/asistent/tarife';

type Lucrare = { id: string; titlu: string; client: string; cerere: string; numar: string; ultima: string; text: string; stare: string; autor: string; analize: number; cost: number; aplicat: boolean };
type Stare = { furnizori: { id: string; nume: string }[]; drept: string; admin: boolean; luna: number; limita: number; reguli: QuickQuoteRules; reguliScrise: boolean; lucrari: Lucrare[] };
export default function CotatiiAI() {
  const { date: s, eroare, reincarca } = useDate(() => asistent<Stare>('lista'), [], 'lista'), { can } = usePermissions(), { user } = useAuth(), [reguli, setReguli] = useState(false), cheie = `quick-quotes-library-v1-${user?.id || ''}`;
  const brut = useSyncExternalStore(() => () => {}, () => { try { return localStorage.getItem(cheie) || ''; } catch { return ''; } }, () => ''), vechi = useMemo(() => drafturiVechi(brut), [brut]), active = s ? reguliActive(s.reguli) : [];
  return <Pagina ghid="aiQuotes" titlu="Cotații AI" subtitlu="Asistentul citește cererea și fișierele, apoi propune materialele, procesele și încadrările direct în Estimare și materiale." actiuni={s?.drept === 'edit' && can('cereri') === 'edit' && <ButonLink fel="principal" icon={Plus} href="/cereri/nou?asistent=1">Cotație nouă</ButonLink>}>
    <Avertizare ton="red">{eroare}</Avertizare>
    {s && !s.furnizori.length && <Avertizare>{s.admin ? <>Asistentul are nevoie de o cheie Claude sau ChatGPT ori de un model local. <Link href="/admin/cotatii-rapide" className="font-semibold underline">Conectează-l</Link></> : 'Asistentul nu este conectat încă. Administratorul îl conectează în Administrare → Cotații AI.'}</Avertizare>}
    {!s ? !eroare && <SeIncarca/> : <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Card ancora="ai-lucrari" titlu="Lucrări cu asistentul" fara>{s.lucrari.length ? <ul className="divide-y divide-slate-100">{s.lucrari.map(l => <li key={l.id}><Link prefetch={false} href={l.cerere ? `/cereri/${l.cerere}?zona=estimare&asistent=1` : `/comenzi/${l.id}/estimari?asistent=1`} className="flex items-start justify-between gap-4 px-5 py-3 hover:bg-slate-50"><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900">{l.titlu}</span><span className="block truncate text-sm text-slate-600">{l.text}</span><span className="text-xs text-slate-500">{[l.client, l.autor, oraRo(l.ultima)].filter(Boolean).join(' · ')}</span></span><span className="shrink-0 text-right text-xs text-slate-500">{l.stare === 'in_lucru' ? <Eticheta ton="blue">În lucru</Eticheta> : l.aplicat ? <Eticheta ton="green">În estimare</Eticheta> : l.stare === 'eroare' ? <Eticheta ton="red">Eroare</Eticheta> : <Eticheta>De aprobat</Eticheta>}<span className="mt-1 block">{usd(l.cost)}</span></span></Link></li>)}</ul>
        : <Gol icon={Sparkles} titlu="Nicio cotație cu asistentul" text="Pornește una nouă sau apasă „Asistent AI” în Estimare și materiale, la orice cerere ori comandă."/>}</Card>
      <div className="space-y-5"><Card ancora="ai-reguli" titlu="Regulile firmei" actiuni={s.drept === 'edit' && <Buton mic icon={Settings2} onClick={() => setReguli(true)}>Modifică</Buton>}>{active.length ? <ul className="list-disc space-y-2 pl-4 text-sm text-slate-700">{active.map(r => <li key={r.cod}>{r.text}</li>)}</ul> : <p className="text-sm text-slate-500">Nicio regulă pornită. Scrie aici cum lucrați: materiale preferate, rezerve, oameni la montaj.</p>}</Card>
        <Card ancora="ai-cost" titlu="Cost luna aceasta"><p className="text-xl font-bold text-slate-900">{usd(s.luna)}</p><p className="mt-1 text-sm text-slate-500">{s.limita > 0 ? `din limita de ${usd(s.limita)} pusă de administrator` : 'fără limită lunară'}</p></Card>
        {vechi.length > 0 && <Card titlu="Drafturi din varianta veche"><p className="text-sm text-slate-600">În acest browser {vechi.length === 1 ? 'a rămas un draft' : `au rămas ${vechi.length} drafturi`} din cotațiile vechi. Nu se pot continua aici, dar le poți păstra ca text.</p><Buton mic icon={Download} className="mt-3" onClick={() => descarca(textDrafturi(vechi), 'cotatii-vechi.txt', 'text/plain;charset=utf-8')}>Descarcă textul</Buton></Card>}</div></div>}
    {reguli && s && <ReguliAI reguli={s.reguli} scrise={s.reguliScrise} onInchide={() => setReguli(false)} onSalvat={() => { setReguli(false); void reincarca(); }}/>}
  </Pagina>;
}
