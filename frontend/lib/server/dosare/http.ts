import type PocketBase from 'pocketbase';
import { timingSafeEqual } from 'node:crypto';
import { idValid, lista } from '../comercial/nucleu';
import { workflowServerAccess } from '../workflowIssuesHttp';
import { WorkflowIssueError } from '../workflowIssuesService';
import { arhiva, continut, excelArhiva, FELURI, fisierul, modificate, type Fel } from './continut';

const raspuns = (date: unknown, status = 200) => Response.json(date, { status, headers: { 'Cache-Control': 'no-store' } });
const fisier = (date: Buffer, tip: string) => new Response(new Uint8Array(date), { headers: { 'Content-Type': tip, 'Content-Length': String(date.length), 'Cache-Control': 'no-store' } });
/** Numai pentru lansator, care scrie dosarele în stocarea firmei. `modificate?dupa=`, `<fel>/<id>`, `<fel>/<id>/fisier/<cheie>`, `campanie/<id>/arhiva`; POST pe ultima scrie tabelul. */
export function creeazaRuteDosare(administrator: () => Promise<PocketBase> = () => workflowServerAccess.administrator()) {
  return async (request: Request, [fel, id = '', a, cheie = '']: string[]) => {
    try {
      const primit = Buffer.from(request.headers.get('authorization') || ''), bun = Buffer.from(`Bearer ${process.env.CRON_SECRET || ''}`); if ((process.env.CRON_SECRET || '').length < 32 || primit.length !== bun.length || !timingSafeEqual(primit, bun)) return raspuns({ error: 'Nepermis.' }, 401);
      const db = await administrator(), q = new URL(request.url).searchParams, da = (k: string) => q.get(k) === '1'; if (fel === 'modificate') return raspuns({ randuri: await modificate(db, q.get('dupa') || '') });
      if (!FELURI.includes(fel as Fel) || !idValid(id)) return raspuns({ error: 'Cerere invalidă.' }, 404);
      if (a === 'arhiva' && fel === 'campanie') { if (request.method === 'GET') return raspuns(await arhiva(db, id, { probleme: da('probleme') })); const i = await request.json().catch(() => ({})) as { lipsa?: unknown }; return fisier(await excelArhiva(db, id, { probleme: da('probleme'), observatii: da('observatii'), lipsa: lista(i.lipsa).map(String) }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
      if (request.method !== 'GET') return raspuns({ error: 'Cerere invalidă.' }, 405);
      if (a === 'fisier') { const f = await fisierul(db, fel as Fel, id, cheie); return fisier(f.date, f.tip); } return raspuns(await continut(db, fel as Fel, id));
    } catch (e) {
      if (e instanceof WorkflowIssueError) return raspuns({ error: e.message }, e.status); if (Number((e as { status?: number }).status) === 404) return raspuns({ error: 'Nu mai există.' }, 404);
      console.error('[dosare]', fel, a || '', e instanceof Error ? e.message : 'eroare'); return raspuns({ error: 'Conținutul dosarului nu a putut fi pregătit.' }, 500);
    }
  };
}
