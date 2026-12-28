"use client";
import { useEffect, useState } from 'react';
import { Lock, Save } from 'lucide-react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { MODULE, moduleActive } from '@/lib/module';
import { incarcaModule } from '@/lib/moduleRuntime';
import { Avertizare, Buton, Camp, Card, Gol, Intrare, Pagina, SeIncarca, Alegere, Text } from '@/components/ui/Baza';
import { conturiFirma, type ContBancar } from '@/lib/firma';
import ConturiBancare from '@/components/instalare/ConturiBancare';
import { numar } from '@/lib/comercial';

const CAMPURI = [['cui', 'CUI'], ['reg_com', 'Registrul Comerțului'], ['adresa', 'Adresa'], ['telefon', 'Telefon'], ['email', 'E-mail']] as const;
export default function ModuleSiFirma() {
  const { isAdmin, isLoading, user } = useAuth(), [id, setId] = useState(''), [f, setF] = useState<Record<string, string>>({}), [conturi, setConturi] = useState<ContBancar[]>([]), [module, setModule] = useState<Set<string>>(new Set()), [mesaj, setMesaj] = useState(''), [eroare, setEroare] = useState(''), [ocupat, setOcupat] = useState(false);
  useEffect(() => { if (!isAdmin) return; let viu = true; pb.collection('app_settings').getList(1, 1, { requestKey: null }).then(r => { const s = r.items[0]; if (!viu || !s) return; setId(s.id); setModule(moduleActive(s.module)); setConturi(conturiFirma(s.firma)); setF({ ...(s.firma || {}), nume: s.nume_firma, tva: String(s.cota_tva).replace('.', ','), curs: s.curs_eur ? String(s.curs_eur).replace('.', ',') : '', moneda: s.moneda_implicita || 'RON' }); }).catch(() => setEroare('Setările nu au putut fi încărcate.')); return () => { viu = false; }; }, [isAdmin]);
  const p = (k: string) => ({ value: f[k] || '', onChange: (e: { target: { value: string } }) => setF(x => ({ ...x, [k]: e.target.value })) });
  const salveaza = async () => { const tva = numar(f.tva), curs = f.curs ? numar(f.curs) : 0; if (!f.nume?.trim()) return setEroare('Scrie numele firmei.'); if (tva === null || tva < 0 || tva > 100 || curs === null || curs < 0) return setEroare('Verifică TVA și cursul.'); setOcupat(true); setEroare(''); setMesaj(''); try { await pb.collection('app_settings').update(id, { nume_firma: f.nume.trim(), firma: { ...Object.fromEntries([...CAMPURI.map(c => c[0]), 'conditii'].map(k => [k, (f[k] || '').trim()])), conturi: conturiFirma({ conturi }) }, cota_tva: tva, curs_eur: curs, moneda_implicita: f.moneda, module: [...module] }); await incarcaModule(user!.id, true); setMesaj('Setările au fost salvate. Ceilalți colegi văd modulele noi după reîncărcarea paginii.'); } catch { setEroare('Setările nu au putut fi salvate.'); } finally { setOcupat(false); } };
  if (!isLoading && !isAdmin) return <Pagina titlu="Firma și modulele"><Gol icon={Lock} titlu="Pagină rezervată administratorului"/></Pagina>;
  return <Pagina titlu="Firma și modulele" subtitlu="Datele de pe oferte și ce apare în meniu." inapoi={{ href: '/admin', nume: 'Administrare' }} actiuni={<Buton fel="principal" icon={Save} disabled={!id} ocupat={ocupat} onClick={() => void salveaza()}>Salvează</Buton>}>
    <Avertizare ton="red">{eroare}</Avertizare><Avertizare ton="green">{mesaj}</Avertizare>
    {!id ? <SeIncarca/> : <div className="grid gap-5 lg:grid-cols-2"><div className="space-y-5"><Card titlu="Datele firmei"><div className="grid gap-4 sm:grid-cols-2"><Camp nume="Numele firmei" obligatoriu className="sm:col-span-2"><Intrare {...p('nume')}/></Camp>{CAMPURI.map(([k, n]) => <Camp key={k} nume={n} className={k === 'adresa' ? 'sm:col-span-2' : ''}><Intrare {...p(k)}/></Camp>)}<div className="sm:col-span-2"><ConturiBancare conturi={conturi} onSchimba={setConturi}/></div><Camp nume="Condiții standard pe ofertă" className="sm:col-span-2"><Text rows={4} {...p('conditii')}/></Camp></div></Card>
      <Card titlu="Valori comerciale" descriere="Se aplică la ofertele noi. Cele existente își păstrează valorile."><div className="grid gap-4 sm:grid-cols-3"><Camp nume="Cota TVA %"><Intrare inputMode="decimal" {...p('tva')}/></Camp><Camp nume="Curs EUR/RON"><Intrare inputMode="decimal" {...p('curs')}/></Camp><Camp nume="Moneda ofertelor"><Alegere {...p('moneda')}><option value="RON">Lei</option><option value="EUR">Euro</option></Alegere></Camp></div></Card></div>
      <Card titlu="Module" descriere="Un modul oprit dispare din meniu. Datele lui se păstrează."><ul className="space-y-2">{MODULE.map(m => { const fix = 'obligatoriu' in m; return <li key={m.id}><label className="flex cursor-pointer gap-3 rounded-lg border border-slate-200 p-3"><input type="checkbox" className="mt-0.5" disabled={fix} checked={fix || module.has(m.id)} onChange={() => setModule(v => { const n = new Set(v); if (!n.delete(m.id)) n.add(m.id); return n; })}/><span><span className="block text-sm font-semibold">{m.nume}</span><span className="block text-xs text-slate-500">{m.descriere}</span></span></label></li>; })}</ul></Card></div>}
  </Pagina>;
}
