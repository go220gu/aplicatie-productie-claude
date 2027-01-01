import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import { machinesForOperator, type MachineTag } from '../machineCalendar';
import { moduleActive, zonaActiva } from '../module';
import { sectiuniZi, type DateZi, type Sectiune } from '../ziuaMea';

type Toate = Omit<DateZi, 'azi' | 'eu' | 'roluri' | 'module' | 'departamente' | 'agentiMei' | 'sarcini'>;
const texte = (v: unknown): string[] => Array.isArray(v) ? v.map(String) : [];
const numar = (v: unknown) => Number(v || 0).toLocaleString('ro-RO', { maximumFractionDigits: 3 });

/** Listele de pe Acasă, calculate pe server pentru rezumatele programate. Datele se citesc o singură dată, apoi se filtrează pentru fiecare coleg. */
export async function listeZi(admin: PocketBase, azi: string): Promise<(user: string) => Sectiune[]> {
  const o = { requestKey: null }, tot = <T = RecordModel>(c: string, x: Record<string, unknown> = {}) => admin.collection(c).getFullList<T>({ ...x, ...o }), acum = new Date().toISOString().replace('T', ' ');
  const [users, roluri, delegari, setari, tags, agenti, cereri, randuri, comenzi, articole, livrari, sarcini, alerte, postcalcul] = await Promise.all([
    tot('users', { fields: 'id,roluri,assigned_machines,dezactivat' }), tot('role_permissions'), tot('delegari', { filter: admin.filter('revocata=false && de_la<={:a} && pana_la>={:a}', { a: acum }), fields: 'delegat,rol' }),
    admin.collection('app_settings').getList(1, 1, { fields: 'module', ...o }), tot<MachineTag>('global_tags', { filter: 'tip="utilaj" && activ=true', expand: 'linked_operators.user_associated' }), tot('agenti_vanzari', { fields: 'id,user_account' }),
    tot<Toate['cereri'][number]>('cereri', { filter: 'stare!="acceptata" && stare!="refuzata" && stare!="anulata"', sort: 'created', fields: 'id,numar,titlu,client,stare,agent,colaboratori,urmarire_la,deadline' }),
    tot<Toate['randuri'][number]>('cereri_departamente', { filter: 'stare!="completat"', fields: 'cerere,departament,stare,preluat_de' }),
    tot<Toate['comenzi'][number]>('comenzi', { filter: 'status!="livrat" && status!="anulata" && status!="cerere" && id !~ "mtj%"', sort: 'termen_limita', fields: 'id,numar,ibee_id,titlu,client,status,este_ferma,termen_limita,tip_deadline,termen_solicitat,planificare_resurse,agent_vanzari_ref,status_flux' }),
    tot<Toate['articole'][number]>('comenzi_articole', { filter: 'comanda.status!="livrat" && comanda.status!="anulata"', fields: 'id,comanda,nume,cantitate,um,exclus,bt_necesar,bt_stare,etapa' }),
    tot<Toate['livrari'][number]>('livrari', { filter: 'stare!="anulata" && comanda.status!="livrat"', fields: 'id,comanda,data,stare,linii,adresa' }),
    tot('personal_tasks', { filter: 'done=false', fields: 'id,user,titlu,text,done,deadline' }), tot('material_stock_alerts', { filter: 'active=true', expand: 'material_id' }),
    tot<Toate['comenzi'][number]>('comenzi', { filter: 'postcalcul_cerut=true && status!="anulata"', sort: 'created', fields: 'id,numar,ibee_id,titlu,client,status' }),
  ]);
  const active = moduleActive(setari.items[0]?.module), comune: Toate = {
    cereri, randuri, comenzi, articole, livrari, postcalcul,
    stoc: alerte.flatMap(a => { const m = a.expand?.material_id; return m && Number(m.stoc_curent) <= Number(a.prag_min) ? [{ id: m.id, nume: m.nume, stoc: `${numar(m.stoc_curent)} ${m.unitate_masura}`, prag: `${numar(a.prag_min)} ${m.unitate_masura}` }] : []; }),
  };
  return id => {
    const u = users.find(x => x.id === id); if (!u || u.dezactivat) return [];
    const ale = [...new Set([...texte(u.roluri), ...delegari.filter(d => d.delegat === id).map(d => String(d.rol))])], admin = ale.includes('admin'), drepturi = roluri.filter(r => ale.includes(r.role_id) || ale.includes(r.role_name));
    return sectiuniZi({ ...comune, azi, eu: id, roluri: ale, module: z => zonaActiva(z, active) && (admin || drepturi.some(r => ['view', 'edit'].includes(r.permissions?.[z]))), departamente: machinesForOperator(tags, id, texte(u.assigned_machines)), agentiMei: agenti.filter(a => a.user_account === id).map(a => a.id), sarcini: sarcini.filter(s => s.user === id) as unknown as DateZi['sarcini'] });
  };
}
