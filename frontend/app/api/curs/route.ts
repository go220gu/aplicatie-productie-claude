import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { fetchBnrRate } from '@/lib/bnrRate';

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Cursul BNR când există internet; altfel ultimul curs salvat de firmă, marcat ca atare. Nu inventează o valoare. */
export async function GET(request: Request) {
  const actor = await workflowServerAccess.authenticate(request).catch(() => null);
  if (!actor) return reply({ error: 'Autentificarea este necesară.' }, 401);
  try {
    const { rate, date } = await fetchBnrRate();
    return reply({ rate, date, source: 'BNR' });
  } catch {
    const { items } = await actor.client.collection('app_settings').getList(1, 1, { fields: 'curs_eur,updated' }).catch(() => ({ items: [] }));
    const rate = Number(items[0]?.curs_eur) || 0;
    if (rate > 0) return reply({ rate, date: String(items[0].updated || '').slice(0, 10), source: 'salvat' });
    return reply({ error: 'Cursul BNR nu este disponibil fără internet. Introdu cursul manual sau salvează-l în Setări generale.' }, 503);
  }
}
