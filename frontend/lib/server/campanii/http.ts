import type PocketBase from 'pocketbase';
import { moduleActive } from '@/lib/module';
import { eroare, lista, type Actor } from '../comercial/nucleu';
import { workflowServerAccess } from '../workflowIssuesHttp';
import { WorkflowIssueError } from '../workflowIssuesService';
import { Campanii } from './serviciu';

const raspuns = (date: unknown, status = 200) => Response.json(date, { status, headers: { 'Cache-Control': 'no-store' } });
async function dreptul(db: PocketBase, roluri: string[]) {
  if (roluri.includes('admin')) return 'edit' as const; const r = (await db.collection('role_permissions').getFullList({ requestKey: null })).filter(x => roluri.includes(x.role_id) || roluri.includes(x.role_name)).map(x => (x.permissions as Record<string, string> | null)?.campanii);
  return r.includes('edit') ? 'edit' as const : r.includes('view') ? 'view' as const : 'none' as const;
}
/** GET: lista, `<id>`, `<id>/trasee/<echipă>`. POST: fără id creează, `<id>` modifică, `<id>/<acțiune>` lucrează pe locații, echipe și trasee. */
export function creeazaRuteCampanii(acces: Pick<typeof workflowServerAccess, 'authenticate' | 'administrator'> = workflowServerAccess) {
  return async (request: Request, cale: string[] = []) => {
    try {
      const url = new URL(request.url), origine = request.headers.get('origin'); if (origine && origine !== url.origin) throw eroare('Origine nepermisă.', 403);
      const sesiune = await acces.authenticate(request), db = await acces.administrator(), u = sesiune.client.authStore.record!; if (u.dezactivat) throw eroare('Contul este dezactivat.', 403);
      if (!moduleActive((await db.collection('app_settings').getList(1, 1, { fields: 'module', requestKey: null })).items[0]?.module).has('campanii')) throw eroare('Modulul Campanii este oprit.', 403);
      const acum = new Date().toISOString().replace('T', ' '), delegari = await db.collection('delegari').getFullList({ filter: db.filter('delegat={:u} && revocata=false && de_la<={:a} && pana_la>={:a}', { u: u.id, a: acum }), fields: 'rol', requestKey: null });
      const actor: Actor = { id: u.id, nume: String(u.nume_complet || u.name || u.login_name || 'Coleg'), roluri: [...new Set([...lista(u.roluri).map(String), ...delegari.map(d => String(d.rol))])], pb: sesiune.client }, m = new Campanii(db, actor, await dreptul(db, actor.roluri)), [id, a, x] = cale;
      if (request.method === 'GET') {
        return raspuns(!id ? await m.lista() : a === 'trasee' ? await m.linii(id, x) : await m.citeste(id));
      }
      let i: Record<string, unknown> = {}; const t = await request.text(); if (t.length > 2e6) throw eroare('Cererea este prea mare.', 413); try { i = t ? JSON.parse(t) : {}; } catch { throw eroare('Cerere invalidă.'); }
      if (!i || typeof i !== 'object' || Array.isArray(i)) throw eroare('Cerere invalidă.');
      return raspuns(a ? await m.actiune(id, a, i) : await m.salveaza(id || null, i));
    } catch (e) {
      if (e instanceof WorkflowIssueError) return raspuns({ error: e.message }, e.status);
      console.error('[campanii]', e instanceof Error ? e.message : 'eroare', JSON.stringify((e as { response?: unknown }).response || '').slice(0, 800)); return raspuns({ error: 'Operația nu a reușit. Datele nu au fost modificate; încearcă din nou.' }, 500);
    }
  };
}
