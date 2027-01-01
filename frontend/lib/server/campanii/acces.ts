import type PocketBase from 'pocketbase';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { moduleActive } from '@/lib/module';
import { extraLocatiei, lucrarile, ordinea, programul, type Acces, type Arata, type LocatieClient, type VederePublica } from '@/lib/campanii/teren';
import { peHarta } from '@/lib/campanii/tipuri';
import { cere, eroare, idNou, jurnal, setari, text, trimite, type Actor, type Rand } from '../comercial/nucleu';
import { workflowServerAccess } from '../workflowIssuesHttp';
import { WorkflowIssueError } from '../workflowIssuesService';
import { proceseazaAnunturi } from '../anunturi';
import { adresaPunctului } from '../harta';
import { ACCES, C, campurile, incarca, lucrarileCampaniei, O, planul, poza, pozele, S, type Date1 } from './date';
import { actiuneTeren, aleEchipei, fisierPoza, vedereEchipa } from './teren';

const ZI = /^\d{4}-\d{2}-\d{2}$/, arata = (v: unknown): Arata => { const a = (v && typeof v === 'object' ? v : {}) as Partial<Arata>; return { poze: a.poze !== false, probleme: a.probleme !== false, date: a.date !== false }; };
const expirat = (r: Rand) => Date.parse(S(r.expira).replace(' ', 'T')) < Date.now();
// Adresa și codul se pot arăta din nou agentului; cine poate citi baza de date vede oricum tot ce deschid ele.
export const acces = (r: Rand, incheiata: boolean): Acces => ({ id: r.id, fel: S(r.fel) as Acces['fel'], echipa: S(r.echipa), eticheta: S(r.eticheta), token: S(r.token), pin: S(r.pin), expira: S(r.expira).slice(0, 10), stare: r.revocat || incheiata && r.fel === 'echipa' ? 'inchis' : expirat(r) ? 'expirat' : 'activ', arata: arata(r.arata), vazut_la: S(r.vazut_la), vizite: Number(r.vizite) || 0 });
export const accesele = async (db: PocketBase, d: Date1) => (await db.collection(ACCES).getFullList<Rand>({ filter: db.filter('campanie={:c}', { c: d.r.id }), sort: '-created', ...O })).map(r => acces(r, d.r.stare === 'incheiata'));
const pana = (v: unknown) => { const t = text(v, 10); if (!ZI.test(t) || Number.isNaN(Date.parse(`${t}T12:00:00Z`))) throw eroare('Alege până când este valabil accesul.'); const e = `${t}T21:59:59.000Z`; if (Date.parse(e) < Date.now()) throw eroare('Data de expirare a trecut.'); if (Date.parse(e) > Date.now() + 800 * 864e5) throw eroare('Accesul poate fi valabil cel mult doi ani.'); return e; };
const pinNou = () => String(randomInt(0, 1e6)).padStart(6, '0'), sesiuneNoua = () => randomBytes(24).toString('hex');
export async function actiuneAcces(db: PocketBase, actor: Actor, d: Date1, a: string, i: Record<string, unknown>) {
  const b = db.createBatch(), campanie = d.r.id; if (a === 'nou') {
    const fel = i.fel === 'echipa' ? 'echipa' : 'client', e = fel === 'echipa' ? d.echipe.find(x => x.id === i.echipa) : null; if (fel === 'echipa' && !e) throw eroare('Alege echipa.'); if (fel === 'echipa' && d.r.stare !== 'acceptata') throw eroare('Acceptă întâi traseele, apoi dă acces echipei.', 409); if (!planul(d.r)) throw eroare('Generează întâi traseele.', 409);
    if ((await db.collection(ACCES).getList(1, 1, { filter: db.filter('campanie={:c}', { c: campanie }), fields: 'id', ...O })).totalItems >= 200) throw eroare('Campania are deja prea multe accesuri.'); const id = idNou();
    b.collection(ACCES).create({ id, campanie, fel, echipa: e?.id || null, eticheta: text(i.eticheta, 200), token: randomBytes(24).toString('base64url'), pin: fel === 'echipa' || i.cu_pin === true ? pinNou() : '', sesiune: sesiuneNoua(), expira: pana(i.expira), revocat: false, arata: arata(i.arata), vizite: 0, autor: actor.id }); jurnal(b, actor, 'campanie', campanie, 'acces', fel === 'client' ? 'Link nou pentru client.' : `Acces nou pentru echipa ${e!.semn}.`); await trimite(b); return { id };
  }
  const r = await db.collection(ACCES).getOne<Rand>(cere(i.id, 'Accesul'), O).catch(() => null); if (!r || r.campanie !== campanie) throw eroare('Accesul nu mai există.', 404);
  if (a === 'modifica') b.collection(ACCES).update(r.id, { ...(i.expira !== undefined ? { expira: pana(i.expira) } : {}), ...(i.eticheta !== undefined ? { eticheta: text(i.eticheta, 200) } : {}), ...(i.arata !== undefined ? { arata: arata(i.arata) } : {}) });
  else if (a === 'inchide') { b.collection(ACCES).update(r.id, { revocat: true, sesiune: sesiuneNoua() }); jurnal(b, actor, 'campanie', campanie, 'acces', r.fel === 'client' ? 'Linkul clientului a fost închis.' : 'Accesul unei echipe a fost închis.'); }
  else if (a === 'pin') b.collection(ACCES).update(r.id, { pin: pinNou(), sesiune: sesiuneNoua() }); else if (a === 'sterge') b.collection(ACCES).delete(r.id); else throw eroare('Operație necunoscută.', 404); await trimite(b); return { id: r.id };
}
// ---- Partea publică ----
/** Încercările greșite, pe adresă și pe link; serverul are un singur proces. */
function limita(max: number, ms: number) { const m = new Map<string, { n: number; de: number }>(), v = (k: string) => { const x = m.get(k); if (x && Date.now() - x.de > ms) { m.delete(k); return null; } return x; }; return { blocat: (k: string) => (v(k)?.n || 0) >= max, numara: (k: string) => { const x = v(k); if (x) x.n++; else { if (m.size > 5000) m.clear(); m.set(k, { n: 1, de: Date.now() }); } }, sterge: (k: string) => m.delete(k) }; }
const egal = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
async function vedereClient(db: PocketBase, r: Rand): Promise<VederePublica> {
  const campanie = S(r.campanie), d = await incarca(db, campanie), a = arata(r.arata), [p, s] = await Promise.all([a.poze || a.probleme ? pozele(db, campanie) : [], setari(db)]), cand = a.date ? programul(planul(d.r)) : new Map(), cat = lucrarileCampaniei(d.r), vizibile = p.map(poza).filter(x => !x.ascuns);
  const locatii = d.locatii.map((l): LocatieClient => ({ id: l.id, denumire: l.denumire, adresa: l.adresa, lat: l.lat, lon: l.lon, pe_harta: peHarta(l), stare: l.stare, data: cand.get(l.id)?.data || '', terminat_la: l.terminat_la, lucrari: lucrarile(l, cat).map(({ text, cant, um, gata }) => ({ text, cant, um, gata })), extra: extraLocatiei(l, campurile(d.r), true), poze: a.poze ? vizibile.filter(x => x.locatie === l.id && x.faza !== 'problema' && x.foto).map(x => ({ id: x.id, faza: x.faza })) : [], probleme: a.probleme ? vizibile.filter(x => x.locatie === l.id && x.faza === 'problema').map(x => ({ id: x.id, nota: x.nota, foto: x.foto, rezolvata: x.problema === 'rezolvata', created: x.created })) : [] }));
  return { fel: 'client', campanie: S(d.r.titlu), client: S(d.r.client), firma: S(s.firma.nume), incheiata: d.r.stare === 'incheiata', expira: S(r.expira).slice(0, 10), arata: a, locatii: ordinea(locatii, l => l.data) };
}
const raspuns = (date: unknown, status = 200, antete: Record<string, string> = {}) => Response.json(date, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...antete } });
/** Fără cont: `/api/acces/<cheie>` deschide numai ce ține de linkul acela. */
export function creeazaRutePublice(a: Pick<typeof workflowServerAccess, 'administrator'> = workflowServerAccess) {
  const straini = limita(40, 5 * 60e3), coduri = limita(8, 10 * 60e3), codLink = limita(60, 60 * 60e3);
  return async (request: Request, cale: string[] = []) => {
    try {
      const url = new URL(request.url), origine = request.headers.get('origin'), [token, ce, x] = cale, ip = request.headers.get('x-real-ip') || 'local'; if (origine && origine !== url.origin) throw eroare('Origine nepermisă.', 403); const inchis = () => eroare('Linkul nu mai este valabil. Cere unul nou de la firma care l-a trimis.', 404);
      if (straini.blocat(ip)) throw eroare('Prea multe încercări. Revino peste câteva minute.', 429); if (!/^[\w-]{32}$/.test(token || '')) { straini.numara(ip); throw inchis(); }
      const db = await a.administrator(), r = (await db.collection(ACCES).getList<Rand>(1, 1, { filter: db.filter('token={:t}', { t: token }), ...O })).items[0]; if (!r || S(r.token) !== token) { straini.numara(ip); throw inchis(); }
      const [c, s] = await Promise.all([db.collection(C).getOne<Rand>(S(r.campanie), { fields: 'id,stare', ...O }), db.collection('app_settings').getList(1, 1, { fields: 'module,nume_firma', ...O })]), echipa = r.fel === 'echipa';
      if (r.revocat || expirat(r) || echipa && c.stare === 'incheiata' || !moduleActive(s.items[0]?.module).has('campanii')) throw inchis();
      const nume = `acces_${r.id}`, antet = (v: string, max: number) => ({ 'Set-Cookie': `${nume}=${v}; Path=/api/acces/${token}; HttpOnly; SameSite=Lax; Max-Age=${max}${(request.headers.get('x-kit-adresa') || '').startsWith('https') ? '; Secure' : ''}` });
      if (r.pin) {
        if (request.method === 'POST' && ce === 'intra') {
          const k = `${r.id}|${ip}`; if (coduri.blocat(k) || codLink.blocat(r.id)) throw eroare('Prea multe coduri greșite. Încearcă din nou peste 10 minute.', 429); const t = await request.text(); let pin = ''; try { pin = String(JSON.parse(t.slice(0, 200)).pin || '').replace(/\D/g, ''); } catch { /* cod gol */ }
          if (!egal(pin, S(r.pin))) { coduri.numara(k); codLink.numara(r.id); throw eroare('Codul nu este bun.', 403); } coduri.sterge(k); return raspuns({ ok: true }, 200, antet(S(r.sesiune), Math.max(60, Math.round((Date.parse(S(r.expira).replace(' ', 'T')) - Date.now()) / 1000))));
        }
        const bilet = (request.headers.get('cookie') || '').split(/;\s*/).find(y => y.startsWith(`${nume}=`))?.slice(nume.length + 1) || ''; if (!egal(bilet, S(r.sesiune))) { if (request.method === 'GET' && !ce) return raspuns({ fel: 'pin', firma: S(s.items[0]?.nume_firma) } satisfies VederePublica); throw eroare('Scrie din nou codul de acces.', 401); }
      }
      const actor: Actor = { id: '', nume: S(r.eticheta) || 'Echipă externă', roluri: [], pb: db };
      if (request.method === 'GET') {
        if (ce === 'poza') { const ar = arata(r.arata), ale = echipa ? aleEchipei(await incarca(db, r.campanie), S(r.echipa)) : null; return await fisierPoza(db, S(r.campanie), x, url.searchParams.get('mic') === '1', p => ale ? ale.has(S(p.locatie)) || p.echipa === r.echipa : !p.ascuns && (p.faza === 'problema' ? ar.probleme : ar.poze)); } if (ce === 'adresa' && echipa) return raspuns({ adresa: await adresaPunctului(request.url) }); if (ce) throw eroare('Necunoscut.', 404);
        if (!r.vazut_la || Date.now() - Date.parse(S(r.vazut_la).replace(' ', 'T')) > 30 * 60e3) await db.collection(ACCES).update(r.id, { vazut_la: new Date().toISOString(), 'vizite+': 1 }, O).catch(() => {}); return raspuns(echipa ? await vedereEchipa(db, S(r.campanie), S(r.echipa), '', S(r.expira).slice(0, 10)) : await vedereClient(db, r));
      }
      if (!echipa) throw eroare('Pagina este numai pentru citit.', 403); const { i, fisiere } = await citesteCerere(request); const rez = await actiuneTeren(db, { actor, echipa: S(r.echipa) }, S(r.campanie), ce || '', i, fisiere); await proceseazaAnunturi(db); return raspuns(rez);
    } catch (e) {
      if (e instanceof WorkflowIssueError) return raspuns({ error: e.message }, e.status); console.error('[acces]', e instanceof Error ? e.message : 'eroare', JSON.stringify((e as { response?: unknown }).response || '').slice(0, 500)); return raspuns({ error: 'Operația nu a reușit. Încearcă din nou.' }, 500);
    }
  };
}
/** JSON sau formular cu o poză. */
export async function citesteCerere(request: Request, max = 2e6) {
  let i: Record<string, unknown> = {}, fisiere: File[] = []; if (Number(request.headers.get('content-length')) > 8 * 1048576) throw eroare('Poza este prea mare.', 413);
  if ((request.headers.get('content-type') || '').startsWith('multipart/form-data')) { const f = await request.formData(); try { i = JSON.parse(String(f.get('date') || '{}')); } catch { throw eroare('Cerere invalidă.'); } fisiere = f.getAll('fisiere').filter((x): x is File => x instanceof File && x.size > 0); }
  else { const t = await request.text(); if (t.length > max) throw eroare('Cererea este prea mare.', 413); try { i = t ? JSON.parse(t) : {}; } catch { throw eroare('Cerere invalidă.'); } } if (!i || typeof i !== 'object' || Array.isArray(i)) throw eroare('Cerere invalidă.'); return { i, fisiere };
}
