import { conturiFirma } from '../../firma';
import { timingSafeEqual } from 'node:crypto';
import type PocketBase from 'pocketbase';
import { LOGIN_PATTERN } from '@/lib/loginIdentity';
import { cuOrdineFirma } from '@/lib/uiCustomization';
import { MODULE, MODULE_IMPLICITE } from '@/lib/module';
import { curataSerii } from '@/lib/serii';
import { validateCenterSettings } from '@/lib/notificationCenter';
import { setariImplicite, type SetNotificari } from '@/lib/notificationDefaults';
import { centerId } from '../notificationCenterService';
import { traducereEngleza } from '../traducere';
import { cat, eroare, lista, peRand, text } from '../comercial/nucleu';

const CULORI = ['#2563eb', '#0891b2', '#7c3aed', '#c2410c', '#15803d', '#be185d', '#a16207', '#475569', '#4f46e5', '#0f766e'];
const egal = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Prima configurare se face de pe calculatorul-server sau cu codul afișat acolo; altfel oricine din rețea ar putea deveni administrator. */
export function dreptDeInstalare(request: Request) {
  if (request.headers.get('x-kit-local') === '1') return;
  const cod = process.env.VERTEX_COD_INSTALARE || '', primit = request.headers.get('x-cod-instalare') || '';
  if (!cod || !egal(cod, primit.trim())) throw eroare('Continuă de pe calculatorul-server sau scrie codul de instalare afișat acolo.', 403);
}
export async function neconfigurata(db: PocketBase) {
  const [s, u] = await Promise.all([db.collection('app_settings').getList(1, 1, { requestKey: null }), db.collection('users').getList(1, 1, { requestKey: null })]);
  return !!s.items[0] && !s.items[0].configurat && u.totalItems === 0 ? s.items[0] : null;
}
export async function configureaza(db: PocketBase, d: Record<string, unknown>, sigla: File | null) {
  return peRand('instalare', async () => {
    const setari = await neconfigurata(db); if (!setari) throw eroare('Aplicația este deja configurată.', 409);
    const f = (d.firma || {}) as Record<string, unknown>, a = (d.admin || {}) as Record<string, unknown>, nume = text(f.nume), utilizator = text(a.utilizator, 60).toLowerCase(), parola = String(a.parola || ''), numeAdmin = text(a.nume);
    if (!nume) throw eroare('Scrie numele firmei.'); if (!numeAdmin) throw eroare('Scrie numele administratorului.');
    if (!new RegExp(LOGIN_PATTERN).test(utilizator)) throw eroare('Numele de utilizator are 3–48 de caractere: litere mici fără diacritice, cifre, punct sau cratimă.');
    if (parola.length < 8 || Buffer.byteLength(parola) > 71) throw eroare('Parola trebuie să aibă între 8 și 71 de caractere.');
    if (sigla && (sigla.size > 2 * 1048576 || !/^image\/(png|jpeg|webp|svg\+xml)$/.test(sigla.type))) throw eroare('Sigla trebuie să fie o imagine de cel mult 2 MB.');
    const alese = MODULE.map(m => m.id as string).filter(id => (Array.isArray(d.module) ? d.module : MODULE_IMPLICITE).includes(id) || id === 'comenzi');
    // O firmă care lucrează în engleză pornește cu denumiri scrise în engleză; numele ei proprii rămân cum le-a scris.
    const t = d.limba === 'en' ? await traducereEngleza() : (x: string) => x;
    const departamente = lista(d.departamente).map(x => t(text(x, 60).replace(/_/g, ' '))).filter((x, i, l) => x && l.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i).slice(0, 40);
    const s = curataSerii(d.serii); if (s.eroare) throw eroare(s.eroare);
    const tipologii = [...new Set(lista(d.tipologii).map(x => t(text(x, 60))).filter(Boolean))].slice(0, 200), ramase = lista(d.ramase).filter(x => ['gazduire', 'meniu', 'serii', 'tipologii', 'notificari'].includes(String(x)));
    const n = (d.notificari || {}) as { set?: string; liniste?: unknown }, notificari = setariImplicite((['recomandat', 'esential', 'toate'].includes(String(n.set)) ? n.set : 'recomandat') as SetNotificari, new Date().toISOString()); if (n.liniste) { try { notificari.quiet = validateCenterSettings({ ...notificari, rules: [], quiet: n.liniste }).quiet; } catch { throw eroare('Verifică orele de liniște.'); } }
    const b = db.createBatch();
    if (d.limba === 'en') for (const c of ['workflow_statuses', 'workflow_priorities']) for (const r of await db.collection(c).getFullList({ fields: 'id,nume', requestKey: null })) if (t(r.nume) !== r.nume) b.collection(c).update(r.id, { nume: t(r.nume) });
    b.collection('notification_center_config').create({ id: centerId('notification-center-config'), revision: 1, data: notificari });
    b.collection('users').create({ login_name: utilizator, name: numeAdmin, nume_complet: numeAdmin, roluri: ['admin'], password: parola, passwordConfirm: parola, emailVisibility: false });
    departamente.forEach((x, i) => b.collection('global_tags').create({ nume: x, tip: 'utilaj', culoare: CULORI[i % CULORI.length], activ: true }));
    b.collection('app_settings').update(setari.id, {
      nume_firma: nume, module: alese, configurat: true, limba: d.limba === 'en' ? 'en' : 'ro', serii: s.serii, ...(lista(d.ordine).length ? { comenzi_defaults: cuOrdineFirma(setari.comenzi_defaults, lista(d.ordine) as string[]) } : {}), ...(tipologii.length ? { tipologii } : {}), ramase, cota_tva: cat(d.tva ?? 21, 'Cota TVA', { max: 100 }), curs_eur: d.curs ? cat(d.curs, 'Cursul', { min: 0.0001, max: 1000 }) : 0, moneda_implicita: d.moneda === 'EUR' ? 'EUR' : 'RON',
      firma: { ...Object.fromEntries(['cui', 'reg_com', 'adresa', 'telefon', 'email', 'conditii'].map(k => [k, text(f[k], k === 'conditii' ? 5000 : 300)]).filter(([, v]) => v)), conturi: conturiFirma(f) }, ...(sigla ? { logo: sigla } : {}),
    });
    b.collection('jurnal').create({ entitate: 'instalare', entitate_id: setari.id, actiune: 'configurata', descriere: `Configurare inițială pentru ${nume}`, actor_nume: numeAdmin });
    await b.send({ requestKey: null });
    return { utilizator, departamente };
  });
}
