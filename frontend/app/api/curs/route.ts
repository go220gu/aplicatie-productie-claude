import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { fetchBnrRate } from '@/lib/bnrRate';
import { valoareCurs, ziBucuresti, type CursZi } from '@/lib/cursZi';

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const BIROU = ['admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'aprovizionare'];
const setari = async () => { const db = await workflowServerAccess.administrator(), s = (await db.collection('app_settings').getList(1, 1, { fields: 'id,curs_eur,curs_zi', requestKey: null })).items[0]; return { db, s, zi: (s?.curs_zi || null) as CursZi | null }; };

/** Cursul zilei: de la BNR când există internet; altfel cel scris azi de un coleg; altfel lipsește. Ultimul curs cunoscut vine separat, ca să nu treacă drept curs de azi. */
export async function GET(request: Request) {
  const actor = await workflowServerAccess.authenticate(request).catch(() => null);
  if (!actor) return reply({ error: 'Autentificarea este necesară.' }, 401);
  const { db, s, zi } = await setari(), azi = ziBucuresti(), forteaza = new URL(request.url).searchParams.get('reia') === '1';
  const ultim = zi?.curs ? { rate: zi.curs, date: zi.data, source: zi.sursa } : Number(s?.curs_eur) > 0 ? { rate: Number(s.curs_eur), date: '', source: 'setări' } : null;
  const proaspat = zi?.sursa === 'BNR' && zi.preluat && Date.now() - Date.parse(zi.preluat) < 3600e3;
  if (proaspat && !forteaza) return reply({ rate: zi!.curs, date: zi!.data, source: 'BNR', azi: true, ultim });
  try {
    const { rate, date } = await fetchBnrRate(), nou: CursZi = { curs: rate, data: date, sursa: 'BNR', preluat: new Date().toISOString() };
    if (s) await db.collection('app_settings').update(s.id, { curs_zi: nou, curs_eur: rate }, { requestKey: null });
    return reply({ rate, date, source: 'BNR', azi: true, ultim });
  } catch {
    const valabil = zi && (zi.sursa === 'manual' ? zi.data === azi : ziBucuresti(new Date(zi.preluat)) === azi);
    if (valabil) return reply({ rate: zi.curs, date: zi.data, source: zi.sursa, azi: true, offline: true, ultim });
    return reply({ ...(ultim ? { rate: ultim.rate, date: ultim.date } : {}), source: 'salvat', azi: false, offline: true, ultim, error: ultim ? undefined : 'Cursul BNR nu este disponibil fără internet. Scrie cursul de azi pe pagina Acasă.' }, ultim ? 200 : 503);
  }
}
/** Cursul scris de un coleg când nu există internet. */
export async function POST(request: Request) {
  const actor = await workflowServerAccess.authenticate(request).catch(() => null), u = actor?.client.authStore.record;
  if (!u) return reply({ error: 'Autentificarea este necesară.' }, 401);
  if (!(Array.isArray(u.roluri) && u.roluri.some((r: string) => BIROU.includes(r)))) return reply({ error: 'Nu ai dreptul să schimbi cursul.' }, 403);
  const curs = valoareCurs((await request.json().catch(() => ({})))?.curs); if (!curs) return reply({ error: 'Scrie un curs între 1 și 20, de exemplu 5,0912.' }, 400);
  const { db, s } = await setari(), nou: CursZi = { curs, data: ziBucuresti(), sursa: 'manual', preluat: new Date().toISOString(), de: u.id };
  if (!s) return reply({ error: 'Firma nu este configurată.' }, 409);
  await db.collection('app_settings').update(s.id, { curs_zi: nou, curs_eur: curs }, { requestKey: null });
  return reply({ rate: curs, date: nou.data, source: 'manual', azi: true });
}
