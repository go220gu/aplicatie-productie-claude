import type PocketBase from 'pocketbase';
import { moduleActive } from '@/lib/module';
import { proceseazaAnunturi } from '../anunturi';
import { eroare, lista, type Actor } from '../comercial/nucleu';
import { workflowServerAccess } from '../workflowIssuesHttp';
import { WorkflowIssueError } from '../workflowIssuesService';
import { Montaje } from './serviciu';

const raspuns = (date: unknown, status = 200) => Response.json(date, { status, headers: { 'Cache-Control': 'no-store' } });
async function dreptul(db: PocketBase, roluri: string[]) {
  if (roluri.includes('admin')) return 'edit' as const; const r = (await db.collection('role_permissions').getFullList({ requestKey: null })).filter(x => roluri.includes(x.role_id) || roluri.includes(x.role_name)).map(x => (x.permissions as Record<string, string> | null)?.montaje);
  return r.includes('edit') ? 'edit' as const : r.includes('view') ? 'view' as const : 'none' as const;
}
/** GET: lista, `nou/<comandă>`, `<id>`, `<id>/<poză|semnatura>`. POST: fără id creează, `<id>` modifică, `<id>/<acțiune>` lucrul la fața locului. */
export function creeazaRuteMontaje(acces: Pick<typeof workflowServerAccess, 'authenticate' | 'administrator'> = workflowServerAccess) {
  return async (request: Request, cale: string[] = []) => {
    try {
      const url = new URL(request.url), origine = request.headers.get('origin'); if (origine && origine !== url.origin) throw eroare('Origine nepermisă.', 403);
      const sesiune = await acces.authenticate(request), db = await acces.administrator(), u = sesiune.client.authStore.record!; if (u.dezactivat) throw eroare('Contul este dezactivat.', 403);
      if (!moduleActive((await db.collection('app_settings').getList(1, 1, { fields: 'module', requestKey: null })).items[0]?.module).has('montaje')) throw eroare('Modulul Montaje este oprit.', 403);
      const acum = new Date().toISOString().replace('T', ' '), delegari = await db.collection('delegari').getFullList({ filter: db.filter('delegat={:u} && revocata=false && de_la<={:a} && pana_la>={:a}', { u: u.id, a: acum }), fields: 'rol', requestKey: null });
      const actor: Actor = { id: u.id, nume: String(u.nume_complet || u.name || u.login_name || 'Coleg'), roluri: [...new Set([...lista(u.roluri).map(String), ...delegari.map(d => String(d.rol))])], pb: sesiune.client }, m = new Montaje(db, actor, await dreptul(db, actor.roluri)), [id, a] = cale, q = url.searchParams;
      if (request.method === 'GET') {
        if (!id) return raspuns(await m.lista({ comanda: q.get('comanda') || undefined, mele: q.get('mele') === '1', terminate: q.get('terminate') === '1', cauta: q.get('cauta') || undefined })); if (id === 'nou') return raspuns(await m.dinComanda(a)); if (!a) return raspuns(await m.citeste(id));
        const f = await m.fisier(id, a); return new Response(f.date, { headers: { 'Content-Type': f.tip, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', ...(f.nume ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.nume)}` } : {}) } });
      }
      let i: Record<string, unknown> = {}, fisiere: File[] = [];
      if (Number(request.headers.get('content-length')) > (a === 'poza' ? 32 : 8) * 1048576) throw eroare('Fișierul este prea mare.', 413);
      if ((request.headers.get('content-type') || '').startsWith('multipart/form-data')) { const f = await request.formData(); try { i = JSON.parse(String(f.get('date') || '{}')); } catch { throw eroare('Cerere invalidă.'); } fisiere = f.getAll('fisiere').filter((x): x is File => x instanceof File && x.size > 0); }
      else { const t = await request.text(); if (t.length > 1e6) throw eroare('Cererea este prea mare.', 413); try { i = t ? JSON.parse(t) : {}; } catch { throw eroare('Cerere invalidă.'); } }
      if (!i || typeof i !== 'object' || Array.isArray(i)) throw eroare('Cerere invalidă.');
      const r = a ? await m.actiune(id, a, i, fisiere) : await m.salveaza(id || null, i); await proceseazaAnunturi(db); return raspuns(r);
    } catch (e) {
      if (e instanceof WorkflowIssueError) return raspuns({ error: e.message }, e.status);
      console.error('[montaje]', e instanceof Error ? e.message : 'eroare', JSON.stringify((e as { response?: unknown }).response || '').slice(0, 800)); return raspuns({ error: 'Operația nu a reușit. Datele nu au fost modificate; încearcă din nou.' }, 500);
    }
  };
}
