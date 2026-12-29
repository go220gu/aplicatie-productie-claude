"use client";
import { useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, RefreshCw } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { mesajEroare } from '@/lib/apel';
import PaginaAdmin from '@/components/admin/PaginaAdmin';
import { Avertizare, Buton, ButonLink, Card, SeIncarca } from '@/components/ui/Baza';

type Stare = { configured: boolean; enabled: boolean; keyConfigured: boolean; model: string };
const citeste = async () => { const r = await fetch('/api/quick-quotes?configuration=1', { headers: { Authorization: `Bearer ${pb.authStore.token}` } }), d = await r.json(); if (!r.ok) throw Error(d.error); return d as Stare; };
export default function CotatiiAI() {
  const { isAdmin } = useAuth(), [s, setS] = useState<Stare | null>(null), [eroare, setEroare] = useState('');
  const incarca = () => citeste().then(x => { setS(x); setEroare(''); }).catch(e => setEroare(mesajEroare(e)));
  useEffect(() => { if (isAdmin) void incarca(); }, [isAdmin]);
  return <PaginaAdmin numaiAdmin titlu="Cotații AI" subtitlu="Asistentul care propune materiale, operații și prețuri pornind de la cererea clientului." actiuni={<><Buton icon={RefreshCw} onClick={() => void incarca()}>Verifică din nou</Buton><ButonLink fel="principal" href="/cotatii-rapide">Deschide cotațiile</ButonLink></>}>
    <Avertizare ton="red">{eroare}</Avertizare>
    {!s ? !eroare && <SeIncarca/> : <div className="grid items-start gap-5 lg:grid-cols-2">
      <Card titlu="Stare"><p className="flex items-center gap-2 text-sm font-semibold text-slate-900">{s.configured ? <CheckCircle2 size={18} className="text-emerald-600"/> : <CircleAlert size={18} className="text-amber-600"/>}{s.configured ? 'Pornit' : s.keyConfigured ? 'Oprit, deși cheia este pusă' : 'Oprit, lipsește cheia de acces'}</p><p className="mt-2 text-sm text-slate-600">{s.configured ? `Folosește modelul ${s.model}, prin contul OpenAI al firmei.` : 'Restul aplicației merge normal fără el. Pentru pornire este nevoie de un cont OpenAI API al firmei, cu credit, iar cheia o pune pe server cel care administrează instalarea.'}</p></Card>
      <Card titlu="Cost"><p className="text-sm text-slate-600">Se plătește direct la OpenAI, după consum. O analiză obișnuită costă aproximativ 0,08 USD; fișierele mari și discuțiile lungi costă mai mult. Consumul se vede în contul OpenAI, unde poți pune și o limită lunară.</p></Card>
      <Card titlu="Ce se trimite în afara firmei" className="lg:col-span-2"><ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600"><li>Textul cererii, fișierele atașate și catalogul de materiale și tarife, numai când apeși „Analizează”.</li><li>Prețurile vin din Magazie și din Configurare servicii. Un material nou se adaugă numai după confirmarea ta, iar stocul nu se modifică.</li><li>Cel mult 4 fișiere și 2 MB la o analiză. Fără internet, asistentul nu funcționează.</li></ul></Card></div>}
  </PaginaAdmin>;
}
