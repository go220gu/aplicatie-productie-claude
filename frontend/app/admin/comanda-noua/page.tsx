"use client";
import { useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { mesajEroare } from '@/lib/apel';
import { EMPTY_COMENZI_DEFAULTS, parseComenziDefaults, type ComenziDefaultsConfig } from '@/lib/comenziDefaults';
import type { OrderOption, OrderTag } from '@/lib/orderListModel';
import PaginaAdmin from '@/components/admin/PaginaAdmin';
import { Alegere, Avertizare, Buton, Camp, Card, SeIncarca } from '@/components/ui/Baza';

type Liste = { conturi: { id: string; name: string }[]; statusuri: OrderOption[]; prioritati: OrderOption[]; persoane: OrderTag[]; departamente: OrderTag[] };
const comuta = (l: string[] | undefined, v: string) => l?.includes(v) ? l.filter(x => x !== v) : [...l || [], v];
const Bifa = ({ da, onSchimba, children }: { da: boolean; onSchimba: () => void; children: React.ReactNode }) => <label className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${da ? 'border-indigo-600 bg-indigo-50 font-semibold text-indigo-700' : 'border-slate-200 text-slate-700 hover:border-slate-400'}`}><input type="checkbox" checked={da} onChange={onSchimba}/><span className="min-w-0">{children}</span></label>;
export default function ComandaNoua() {
  const { isAdmin } = useAuth(), [settingsId, setSettingsId] = useState<string | null>(null), [liste, setListe] = useState<Liste | null>(null), [orderDefaults, setOrderDefaults] = useState<ComenziDefaultsConfig>(EMPTY_COMENZI_DEFAULTS), [eroare, setEroare] = useState(''), [info, setInfo] = useState(''), [ocupat, setOcupat] = useState(false);
  useEffect(() => {
    if (!isAdmin) return; const o = { requestKey: null };
    Promise.all([pb.collection('users').getFullList({ sort: 'name', fields: 'id,name,nume_complet,dezactivat', ...o }), pb.collection('workflow_statuses').getFullList<OrderOption>({ sort: 'ordine', ...o }), pb.collection('workflow_priorities').getFullList<OrderOption>({ sort: 'ordine', ...o }), pb.collection('global_tags').getFullList<OrderTag>({ filter: 'activ=true && (tip="persoana" || tip="utilaj")', sort: 'nume', ...o }), pb.collection('app_settings').getList(1, 1, o)])
      .then(([u, statusuri, prioritati, tag, s]) => { setListe({ conturi: u.filter(x => !x.dezactivat).map(x => ({ id: x.id, name: x.nume_complet || x.name || x.id })), statusuri, prioritati, persoane: tag.filter(x => x.tip === 'persoana'), departamente: tag.filter(x => x.tip === 'utilaj') }); if (s.items[0]) { setSettingsId(s.items[0].id); setOrderDefaults(parseComenziDefaults(s.items[0].comenzi_defaults)); } }).catch(e => setEroare(mesajEroare(e)));
  }, [isAdmin]);
  const saveOrderDefaults = async () => {
    setOcupat(true); setEroare(''); setInfo('');
    try {
      const currentSettings = settingsId ? await pb.collection('app_settings').getOne(settingsId, { fields: 'comenzi_defaults' }) : null;
      const payload = { comenzi_defaults: { ...(currentSettings?.comenzi_defaults || {}), ...orderDefaults, status: orderDefaults.status || undefined, prioritate: orderDefaults.prioritate || undefined, tip_deadline: orderDefaults.tip_deadline || undefined, tip_livrare: orderDefaults.tip_livrare || undefined } };
      if (settingsId) await pb.collection('app_settings').update(settingsId, payload); else setSettingsId((await pb.collection('app_settings').create(payload)).id);
      setInfo('Valorile se aplică la comenzile noi.');
    } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); }
  };
  const d = orderDefaults, pune = (x: Partial<ComenziDefaultsConfig>) => { setInfo(''); setOrderDefaults(v => ({ ...v, ...x })); };
  return <PaginaAdmin numaiAdmin titlu="Comandă nouă" subtitlu="Ce se completează singur când se deschide o comandă, inclusiv la preluarea din iBee." actiuni={<Buton fel="principal" ocupat={ocupat} disabled={!liste} onClick={() => void saveOrderDefaults()}>Salvează</Buton>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare><Avertizare ton="green" onInchide={() => setInfo('')}>{info}</Avertizare>
    {!liste ? !eroare && <SeIncarca/> : <div className="space-y-5">
      <Card titlu="Valori de pornire"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Camp nume="Status"><Alegere value={d.status || ''} onChange={e => pune({ status: e.target.value })}><option value="">Nimic ales</option>{liste.statusuri.map(s => <option key={s.id} value={s.slug}>{s.nume}</option>)}</Alegere></Camp>
        <Camp nume="Prioritate"><Alegere value={d.prioritate || ''} onChange={e => pune({ prioritate: e.target.value })}><option value="">Nimic ales</option>{liste.prioritati.map(s => <option key={s.id} value={s.slug}>{s.nume}</option>)}</Alegere></Camp>
        <Camp nume="Termen"><Alegere value={d.tip_deadline || ''} onChange={e => pune({ tip_deadline: e.target.value })}><option value="">Nimic ales</option><option value="fix">Fix</option><option value="tbd">De stabilit</option><option value="in_transe">În tranșe</option></Alegere></Camp>
        <Camp nume="Livrare"><Alegere value={d.tip_livrare || ''} onChange={e => pune({ tip_livrare: e.target.value as ComenziDefaultsConfig['tip_livrare'] })}><option value="">Nimic ales</option><option value="livrare">Livrare</option><option value="curier">Curier</option><option value="ridicare">Ridicare de la sediu</option><option value="montaj">Montaj</option></Alegere></Camp></div>
        <label className="mt-4 flex w-fit cursor-pointer items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={!!d.este_ferma} onChange={e => pune({ este_ferma: e.target.checked })}/>Comanda pornește ca fermă</label></Card>
      <Card titlu="Colegi adăugați singuri" descriere="Un coleg fără etichetă de persoană nu poate fi pus pe comandă. I-o dai din Departamente și operatori, Persoane și conturi."><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{liste.conturi.map(c => { const tag = liste.persoane.find(p => p.user_associated === c.id); return <Bifa key={c.id} da={!!d.default_user_ids?.includes(c.id)} onSchimba={() => pune({ default_user_ids: comuta(d.default_user_ids, c.id) })}>{c.name}{!tag && <span className="block text-xs font-normal text-amber-700">fără etichetă</span>}</Bifa>; })}</div></Card>
      {!!liste.departamente.length && <Card titlu="Departamente adăugate singure"><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{liste.departamente.map(m => <Bifa key={m.id} da={!!d.tags_utilaje?.includes(m.nume)} onSchimba={() => pune({ tags_utilaje: comuta(d.tags_utilaje, m.nume) })}>{m.nume}</Bifa>)}</div></Card>}
    </div>}
  </PaginaAdmin>;
}
