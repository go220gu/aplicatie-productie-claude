import type PocketBase from 'pocketbase';
import { TOTAL_MAX } from '@/lib/asistent/tarife';
import { moduleActive } from '@/lib/module';
import { workflowServerAccess } from '../workflowIssuesHttp';
import { WorkflowIssueError } from '../workflowIssuesService';
import { eroare, lista, type Actor } from '../comercial/nucleu';
import { Probe } from './probe';
import { Asistent } from './serviciu';

const raspuns = (date: unknown, status = 200) => Response.json(date, { status, headers: { 'Cache-Control': 'no-store' } });
async function dreptul(db: PocketBase, roluri: string[]) {
  if (roluri.includes('admin')) return 'edit' as const; const r = (await db.collection('role_permissions').getFullList({ requestKey: null })).filter(x => roluri.includes(x.role_id) || roluri.includes(x.role_name)).map(x => (x.permissions as Record<string, string> | null)?.cotatii_rapide);
  return r.includes('edit') ? 'edit' as const : r.includes('view') ? 'view' as const : 'none' as const;
}
export function creeazaRuteAsistent(acces: Pick<typeof workflowServerAccess, 'authenticate' | 'administrator'> = workflowServerAccess, internet: typeof globalThis.fetch = (...a) => globalThis.fetch(...a)) {
  return async (request: Request, cale: string[]) => {
    try {
      const origine = request.headers.get('origin'); if (origine && origine !== new URL(request.url).origin) throw eroare('Origine nepermisă.', 403);
      const sesiune = await acces.authenticate(request), db = await acces.administrator(), u = sesiune.client.authStore.record!; if (u.dezactivat) throw eroare('Contul este dezactivat.', 403);
      const acum = new Date().toISOString().replace('T', ' '), delegari = await db.collection('delegari').getFullList({ filter: db.filter('delegat={:u} && revocata=false && de_la<={:a} && pana_la>={:a}', { u: u.id, a: acum }), fields: 'rol', requestKey: null });
      const actor: Actor = { id: u.id, nume: String(u.nume_complet || u.name || u.login_name || 'Coleg'), roluri: [...new Set([...lista(u.roluri).map(String), ...delegari.map(d => String(d.rol))])], pb: sesiune.client }, a = new Asistent(db, actor, await dreptul(db, actor.roluri), internet), probe = new Probe(db, actor, a, internet), [zona, id, id2] = cale;
      if (zona !== 'administrare' && !moduleActive((await db.collection('app_settings').getList(1, 1, { fields: 'module', requestKey: null })).items[0]?.module).has('asistent')) throw eroare('Modulul Asistent AI este oprit.', 403);
      if (request.method === 'GET') {
        if (zona === 'lista') return raspuns(await a.lista()); if (zona === 'lucrare') return raspuns(await a.stare(id, /^[a-z0-9]{8,40}$/.test(id2 || '') ? id2 : '')); if (zona === 'analiza') return raspuns(await a.analiza(id)); if (zona === 'administrare') return raspuns(id === 'proba' ? await probe.stare() : id === 'local' ? await a.stareLocala() : await a.administrare());
        if (zona === 'fisier') { const f = await a.fisier(id, id2, new URL(request.url).searchParams.has('mic')); return new Response(new Uint8Array(f.date), { headers: { 'Content-Type': f.tip, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } }); }
        throw eroare('Adresă necunoscută.', 404);
      }
      let i: Record<string, unknown> = {}, fisiere: File[] = [];
      if (Number(request.headers.get('content-length')) > TOTAL_MAX + 2 * 1048576) throw eroare('Fișierele alese depășesc 35 MB. Alege-le numai pe cele necesare.', 413);
      if ((request.headers.get('content-type') || '').startsWith('multipart/form-data')) { const f = await request.formData(); try { i = JSON.parse(String(f.get('date') || '{}')); } catch { throw eroare('Cerere invalidă.'); } fisiere = f.getAll('fisiere').filter((x): x is File => x instanceof File && x.size > 0); }
      else { const t = await request.text(); if (t.length > 1e6) throw eroare('Cererea este prea mare.', 413); try { i = t ? JSON.parse(t) : {}; } catch { throw eroare('Cerere invalidă.'); } }
      if (!i || typeof i !== 'object' || Array.isArray(i)) throw eroare('Cerere invalidă.');
      if (zona === 'lucrare') return raspuns(await a.porneste(id, i, fisiere)); if (zona === 'analiza' && id2 === 'opreste') return raspuns(await a.opreste(id)); if (zona === 'analiza' && id2 === 'aplica') return raspuns(await a.aplica(id, i)); if (zona === 'reguli') return raspuns(await a.salveazaReguli(i));
      if (zona === 'administrare') return raspuns(id === 'proba' ? id2 === 'opreste' ? await probe.opreste() : id2 === 'sterge' ? await probe.sterge(i.id) : await probe.porneste(i) : id === 'local' ? await a.local(id2 || '', i) : id === 'cheie' ? await a.cheie(i) : await a.salveazaSetari(i));
      throw eroare('Adresă necunoscută.', 404);
    } catch (e) {
      if (e instanceof WorkflowIssueError) return raspuns({ error: e.message }, e.status);
      console.error('[asistent]', e instanceof Error ? e.message : 'eroare'); return raspuns({ error: 'Operația nu a reușit. Datele nu au fost modificate; încearcă din nou.' }, 500);
    }
  };
}
