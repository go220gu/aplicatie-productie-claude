import type PocketBase from 'pocketbase';
import { workflowServerAccess } from '../workflowIssuesHttp';
import { WorkflowIssueError } from '../workflowIssuesService';
import { moduleActive } from '@/lib/module';
import { proceseazaAnunturi } from '../anunturi';
import { Cereri } from './cereri';
import { Comenzi } from './comenzi';
import { Produse } from './produse';
import { eroare, lista, type Actor } from './nucleu';

const raspuns = (date: unknown, status = 200) => Response.json(date, { status, headers: { 'Cache-Control': 'no-store' } });

export function creeazaRute(acces: Pick<typeof workflowServerAccess, 'authenticate' | 'administrator'> = workflowServerAccess) {
  const executa = async (request: Request, cale: string[], anunturi: (db: PocketBase) => void) => {
    try {
      const origine = request.headers.get('origin'); if (origine && origine !== new URL(request.url).origin) throw eroare('Origine nepermisă.', 403);
      const sesiune = await acces.authenticate(request), db = await acces.administrator(), u = sesiune.client.authStore.record!;
      if (u.dezactivat) throw eroare('Contul este dezactivat.', 403);
      if (request.method !== 'GET') anunturi(db);
      const acum = new Date().toISOString().replace('T', ' ');
      const delegari = await db.collection('delegari').getFullList({ filter: db.filter('delegat={:u} && revocata=false && de_la<={:a} && pana_la>={:a}', { u: u.id, a: acum }), fields: 'rol', requestKey: null });
      const actor: Actor = { id: u.id, nume: String(u.nume_complet || u.name || u.login_name || 'Coleg'), roluri: [...new Set([...lista(u.roluri).map(String), ...delegari.map(d => String(d.rol))])], pb: db };
      const cereri = new Cereri(db, actor), comenzi = new Comenzi(db, actor), [zona, id, actiune, id2] = cale;
      if (request.method === 'GET') { if (zona === 'adresa') return raspuns({ publica: request.headers.get('x-kit-publica') || '', retea: request.headers.get('x-kit-retea') || '' }); if (zona === 'comenzi' && actiune === 'postcalcul') return raspuns(await comenzi.postcalcul(id)); throw eroare('Adresă necunoscută.', 404); }
      let i: Record<string, unknown>, fisier: File | null = null, fisiere: File[] = [];
      if ((request.headers.get('content-type') || '').startsWith('multipart/form-data')) { const f = await request.formData(); i = Object.fromEntries([...f].filter(([, v]) => typeof v === 'string')); const x = f.get('fisier'); if (x instanceof File && x.size) { if (x.size > 50 * 1048576) throw eroare('Fișierul depășește 50 MB. Salvează-l pe server și scrie calea lui.', 413); fisier = x; } fisiere = f.getAll('fisiere').filter((y): y is File => y instanceof File && y.size > 0); if (fisiere.some(y => y.size > 50 * 1048576)) throw eroare('Un fișier depășește 50 MB.', 413); }
      else { const t = await request.text(); if (t.length > 2e6) throw eroare('Cererea este prea mare.', 413); try { i = t ? JSON.parse(t) : {}; } catch { throw eroare('Cerere invalidă.'); } if (!i || typeof i !== 'object' || Array.isArray(i)) throw eroare('Cerere invalidă.'); }
      if (zona === 'cereri' || zona === 'oferte') { const s = (await db.collection('app_settings').getList(1, 1, { fields: 'module' })).items[0]; if (!moduleActive(s?.module).has('cereri')) throw eroare('Modulul Cereri și oferte este oprit.', 403); }
      if (zona === 'cereri') {
        if (!id) return raspuns(await cereri.creeaza(i));
        if (actiune === 'departament') return raspuns(await cereri.departament(id, id2, i));
        const f: Record<string, () => Promise<unknown>> = { modifica: () => cereri.modifica(id, i), stare: () => cereri.stare(id, i), mesaj: () => cereri.mesaj(id, i), inchide: () => cereri.inchide(id, i), redeschide: () => cereri.redeschide(id), sterge: () => cereri.sterge(id), urmarire: () => cereri.urmarire(id, i), fisiere: () => cereri.fisiere(id, fisiere), 'fisier-sterge': () => cereri.stergeFisier(id, i), oferta: () => cereri.ofertaNoua(id), comanda: () => cereri.comanda(id, i) };
        if (Object.hasOwn(f, actiune)) return raspuns(await f[actiune]());
      }
      if (zona === 'oferte') { const f: Record<string, () => Promise<unknown>> = { salveaza: () => cereri.salveazaOferta(id, i), trimite: () => cereri.trimiteOferta(id, i), raspuns: () => cereri.raspunsClient(id, i) }; if (Object.hasOwn(f, actiune)) return raspuns(await f[actiune]()); }
      if (zona === 'comenzi') { const f: Record<string, () => Promise<unknown>> = { articol: () => comenzi.articol(id, i), 'costuri-din-estimare': () => comenzi.costuriDinEstimare(id), 'articole-din-fisa': () => comenzi.articoleDinFisa(id, i), preturi: () => comenzi.preturi(id, i), 'postcalcul-cere': () => comenzi.cerePostcalcul(id, i), livrare: () => comenzi.livrare(id, i), consum: () => comenzi.consum(id, i), cost: () => comenzi.cost(id, i), termen: () => comenzi.termen(id, i), 'termen-decizie': () => comenzi.termenDecizie(id, i) }; if (Object.hasOwn(f, actiune)) return raspuns(await f[actiune]()); }
      if (zona === 'produse' && actiune === 'adauga') return raspuns(await new Produse(db, actor).adauga(id, i));
      if (zona === 'articole') { const f: Record<string, () => Promise<unknown>> = { exclude: () => comenzi.exclude(id, i), etapa: () => comenzi.etapa(id, i), bt: () => comenzi.btNou(id, i, fisier) }; if (Object.hasOwn(f, actiune)) return raspuns(await f[actiune]()); }
      if (zona === 'bt' && actiune === 'decizie') return raspuns(await comenzi.btDecizie(id, i));
      if (zona === 'livrari' && ['confirma', 'anuleaza'].includes(actiune)) return raspuns(await comenzi.livrareActiune(id, actiune, i));
      if (zona === 'livrari' && actiune === 'aviz') return raspuns(await comenzi.aviz(id, i));
      if (zona === 'avize' && actiune === 'anuleaza') return raspuns(await comenzi.avizAnuleaza(id, i));
      if (zona === 'stoc' && id === 'scade') return raspuns(await comenzi.scade(i));
      if (zona === 'delegari') return raspuns(actiune === 'revoca' ? await comenzi.revoca(id) : await comenzi.delegare(i));
      throw eroare('Adresă necunoscută.', 404);
    } catch (e) {
      if (e instanceof WorkflowIssueError) return raspuns({ error: e.message }, e.status);
      console.error('[comercial]', e instanceof Error ? e.message : 'eroare'); return raspuns({ error: 'Operația nu a reușit. Datele nu au fost modificate; încearcă din nou.' }, 500);
    }
  };
  return async (request: Request, cale: string[]) => {
    let db: PocketBase | null = null; const r = await executa(request, cale, x => { db = x; }); if (r.ok && db) await proceseazaAnunturi(db); return r;
  };
}
