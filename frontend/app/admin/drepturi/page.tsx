"use client";
import { useEffect, useState } from 'react';
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useLanguage } from '@/context/LanguageContext';
import { mesajEroare } from '@/lib/apel';
import { ROLURI } from '@/lib/paginiStart';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import PaginaAdmin from '@/components/admin/PaginaAdmin';
import { Avertizare, Buton, Card, SeIncarca } from '@/components/ui/Baza';

type Nivel = 'none' | 'view' | 'edit';
type Drepturi = Record<string, Record<string, Nivel>>;
const ZONE: [string, string[]][] = [
  ['Vânzări și comenzi', ['dashboard', 'cereri', 'oferte', 'campanii', 'clienti', 'lista_comenzi', 'fise_comanda', 'costuri', 'produse_standard', 'cotatii_rapide', 'meniu_contextual', 'coloana_aprov']],
  ['Producție și livrare', ['calendar', 'mod_operator', 'mod_hala', 'livrari', 'transport', 'montaje', 'magazie', 'aprovizionare']],
  ['Pontaj și administrare', ['pontaj', 'pontaj_admin', 'zona_admin']],
], NIVELURI: [Nivel, string, string][] = [['none', 'Fără acces', 'bg-slate-600 text-white'], ['view', 'Vede', 'bg-sky-600 text-white'], ['edit', 'Modifică', 'bg-emerald-600 text-white']];
/** Un rol pe rând: ce vede și ce modifică. */
export default function DrepturiPeRol() {
  const { isAdmin } = useAuth(), { t } = useLanguage(), [permissions, setPermissions] = useState<Drepturi | null>(null), [initiale, setInitiale] = useState<Drepturi>({}), [selectedRoleForConfig, setRol] = useState<string>('vanzari'), [eroare, setEroare] = useState(''), [info, setInfo] = useState(''), [ocupat, setOcupat] = useState(false);
  useEffect(() => { if (!isAdmin) return; pb.collection('role_permissions').getFullList<{ role_id: string; permissions: Record<string, Nivel> }>({ requestKey: null }).then(r => { const d = Object.fromEntries(r.filter(x => x.role_id).map(x => [x.role_id, x.permissions || {}])); setPermissions(d); setInitiale(d); }).catch(e => setEroare(mesajEroare(e))); }, [isAdmin]);
  const rol = selectedRoleForConfig, ale = permissions?.[rol] || {}, schimbat = !!permissions && JSON.stringify(ale) !== JSON.stringify(initiale[rol] || {}), numeRol = t(`role_${rol}` as 'role_admin');
  useUnsavedChanges(() => ocupat || schimbat);
  const pune = (zone: string[], nivel: Nivel) => { setInfo(''); setPermissions(p => ({ ...p, [rol]: { ...p?.[rol], ...Object.fromEntries(zone.map(z => [z, nivel])) } })); };
  const alege = (r: string) => { if (r === rol || schimbat && !confirm(`Renunți la modificările pentru ${numeRol}?`)) return; setPermissions(p => ({ ...p, [rol]: initiale[rol] || {} })); setInfo(''); setEroare(''); setRol(r); };
  const savePermissions = async () => {
    const permsToSave = permissions?.[selectedRoleForConfig] || {}; setOcupat(true); setEroare('');
    try {
      const { items } = await pb.collection('role_permissions').getList<{ id: string }>(1, 1, { filter: pb.filter('role_id={:role}', { role: selectedRoleForConfig }), fields: 'id' });
      if (items[0]) await pb.collection('role_permissions').update(items[0].id, { permissions: permsToSave }); else await pb.collection('role_permissions').create({ role_id: selectedRoleForConfig, permissions: permsToSave });
      setInitiale(v => ({ ...v, [selectedRoleForConfig]: permsToSave })); setInfo('Drepturile au fost salvate. Colegii le primesc la următoarea încărcare a paginii.');
    } catch (e) { setEroare(mesajEroare(e)); } finally { setOcupat(false); }
  };
  return <PaginaAdmin numaiAdmin titlu="Drepturi pe rol" subtitlu="Ce pagini vede și ce poate modifica fiecare rol. Cine are mai multe roluri primește cel mai larg drept." actiuni={<Buton fel="principal" ocupat={ocupat} disabled={!schimbat} onClick={() => void savePermissions()}>Salvează</Buton>}>
    <Avertizare ton="red" onInchide={() => setEroare('')}>{eroare}</Avertizare><Avertizare ton="green" onInchide={() => setInfo('')}>{info}</Avertizare>
    {!permissions ? !eroare && <SeIncarca/> : <div className="grid items-start gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="Rolul" className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2 lg:block lg:space-y-0.5">{ROLURI.map(r => <button key={r} type="button" aria-pressed={r === rol} disabled={ocupat} onClick={() => alege(r)} className={`shrink-0 whitespace-nowrap px-3 py-2 text-left text-sm lg:w-full ${r === rol ? 'bg-indigo-50 font-semibold text-indigo-700' : 'text-slate-600 hover:bg-slate-50'}`}>{t(`role_${r}` as 'role_admin')}</button>)}</nav>
      <div className="space-y-5">{ZONE.map(([grup, zone]) => <Card key={grup} fara titlu={grup} actiuni={<span className="flex items-center gap-1 text-xs text-slate-500">Toate:{NIVELURI.map(([n, nume]) => <button key={n} type="button" className="px-1.5 py-0.5 font-medium text-indigo-700 hover:underline" onClick={() => pune(zone, n)}>{nume}</button>)}</span>}><ul className="divide-y divide-slate-100">{zone.map(z => { const acum = ale[z] || 'none', nume = t(`zone_${z}` as 'zone_dashboard'); return <li key={z} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5"><span className="text-sm font-medium text-slate-800">{nume}</span><span role="radiogroup" aria-label={nume} className="inline-flex gap-0.5 rounded-lg bg-slate-100 p-0.5">{NIVELURI.map(([n, eticheta, c]) => <button key={n} type="button" role="radio" aria-checked={acum === n} onClick={() => pune([z], n)} className={`w-24 px-2 py-1 text-xs font-medium ${acum === n ? c : 'text-slate-500 hover:text-slate-900'}`}>{eticheta}</button>)}</span></li>; })}</ul></Card>)}</div></div>}
  </PaginaAdmin>;
}
