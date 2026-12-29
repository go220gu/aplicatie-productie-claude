import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { WorkflowIssueError } from '@/lib/server/workflowIssuesService';
import { configureaza, dreptDeInstalare, neconfigurata } from '@/lib/server/instalare/configurare';
import { dateDemonstrative } from '@/lib/server/instalare/demo';

const raspuns = (d: unknown, status = 200) => Response.json(d, { status, headers: { 'Cache-Control': 'no-store' } });
const esec = (e: unknown) => { if (e instanceof WorkflowIssueError) return raspuns({ error: e.message }, e.status); console.error('[instalare]', JSON.stringify((e as { response?: unknown })?.response || String(e)).slice(0, 1500)); return raspuns({ error: 'Configurarea nu a reușit. Datele completate au rămas în pagină; încearcă din nou.' }, 500); };
export async function GET(request: Request) {
  try {
    const db = await workflowServerAccess.administrator(); if (!await neconfigurata(db)) return raspuns({ configurat: true });
    return raspuns({ configurat: false, local: request.headers.get('x-kit-local') === '1' });
  } catch (e) { return esec(e); }
}
export async function POST(request: Request) {
  try {
    const origine = request.headers.get('origin'); if (origine && origine !== new URL(request.url).origin) return raspuns({ error: 'Origine nepermisă.' }, 403);
    dreptDeInstalare(request);
    const f = await request.formData(), date = JSON.parse(String(f.get('date') || '{}')), s = f.get('sigla'), db = await workflowServerAccess.administrator();
    const r = await configureaza(db, date, s instanceof File && s.size ? s : null);
    // Firma este deja configurată; o problemă la datele de probă nu anulează instalarea.
    const demo = date.demo === true ? await dateDemonstrative(db, r.departamente, date.limba).catch(e => { console.error('[demo]', e?.message, JSON.stringify(e?.response || '').slice(0, 1500)); return { eroare: 'Datele demonstrative nu au putut fi create complet.' }; }) : null;
    return raspuns({ utilizator: r.utilizator, demo, adresa: request.headers.get('x-kit-retea') || '' });
  } catch (e) { return esec(e); }
}
