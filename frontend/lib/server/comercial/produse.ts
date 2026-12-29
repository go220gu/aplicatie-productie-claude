import type PocketBase from 'pocketbase';
import { estimareDinProdus, LIMITA_PRODUSE } from '@/lib/produseCatalog';
import { moduleActive } from '@/lib/module';
import { LIMITA_REFERINTE, PRODUSE_CLIENTI } from '@/lib/produseClient';
import { newProduct, productErrors, type ProductData } from '@/lib/standardProducts';
import { are, cat, cere, eroare, idNou, jurnal, lista, peRand, setari, text, trimite, type Actor, type Batch, type Rand } from './nucleu';

export type ProdusAles = { produs: ProductData; cantitate: number; imagine?: File };
export const ESTIMEAZA = ['vanzari', 'proiectare', 'dtp', 'productie', 'aprovizionare'];
/** Fiecare produs devine un articol cu varianta „Standard”, scalat la cantitatea cerută. */
export function pune(b: Batch, comanda: string, alese: ProdusAles[], curs: number) {
  return alese.map(({ produs, cantitate, imagine }) => { const id = idNou(), x = estimareDinProdus(produs, cantitate, curs); b.collection('estimari_articole').create({ id, comanda_id: comanda, ...x.articol }); b.collection('estimari').create({ comanda_id: comanda, articol_id: id, ...x.estimare, ...(imagine ? { imagine_referinta: imagine } : {}) }); return id; });
}
/** O cerere nouă pornește cu un articol gol; dacă nimeni nu a lucrat la el, produsele din catalog îi iau locul. */
export async function faraArticolGol(db: PocketBase, b: Batch, c: Rand) {
  const o = { filter: db.filter('comanda_id={:id}', { id: c.id }), requestKey: null }, [articole, estimari] = await Promise.all([db.collection('estimari_articole').getFullList(o), db.collection('estimari').getFullList(o)]);
  const [a] = articole; if (articole.length !== 1 || a.nume !== c.titlu || Number(a.tiraj) !== 1 || a.descriere || estimari.length > 1) return;
  if (estimari.some(e => [e.json_materiale, e.json_procese, e.json_ambalare].some(x => lista(x).length) || e.descriere_tehnica || e.imagine_referinta || lista(e.price_grid).length || e.nume_varianta !== 'Standard')) return;
  for (const e of estimari) b.collection('estimari').delete(e.id); b.collection('estimari_articole').delete(a.id);
}
export class Produse {
  constructor(private db: PocketBase, private actor: Actor) {}
  /** Aceleași drepturi ca în pagina catalogului: modul pornit și zona vizibilă pentru rol. */
  private async acces() {
    if (!moduleActive((await this.db.collection('app_settings').getList(1, 1, { fields: 'module', requestKey: null })).items[0]?.module).has('produse')) throw eroare('Modulul Produse standardizate este oprit.', 403);
    if (are(this.actor)) return;
    const roluri = await this.db.collection('role_permissions').getFullList({ requestKey: null });
    if (!roluri.some(r => (this.actor.roluri.includes(r.role_id) || this.actor.roluri.includes(r.role_name)) && ['view', 'edit'].includes((r.permissions as Record<string, string> | null)?.produse_standard || ''))) throw eroare('Nu ai acces la catalogul de produse.', 403);
  }
  potFolosi() { return this.acces().then(() => true, () => false); }
  async citeste(v: unknown): Promise<ProdusAles[]> {
    const cerute = lista(v) as Record<string, unknown>[]; if (!cerute.length) return []; await this.acces();
    if (cerute.length > LIMITA_PRODUSE) throw eroare(`Alege cel mult ${LIMITA_PRODUSE} de produse odată.`);
    return Promise.all(cerute.map(async x => {
      const r = await this.db.collection('produse_standard').getOne<Rand>(cere(x?.id, 'Produsul'), { requestKey: null }).catch(() => { throw eroare('Un produs ales nu mai există în catalog.', 404); }), nume = text(r.name);
      if (r.archived) throw eroare(`„${nume}” este arhivat.`, 409);
      const produs: ProductData = { ...newProduct(), ...(r.data as Partial<ProductData>), name: String(r.name) };
      if (productErrors(produs).length) throw eroare(`„${nume}” are date incomplete. Deschide-l în catalog și salvează-l din nou.`, 422);
      return { produs, cantitate: cat(x.cantitate, `Cantitatea la „${nume}”`, { min: 0.0001, max: 1e7 }), imagine: await this.coperta(r) };
    }));
  }
  /** Produsele clientului luate ca referință: numai cotele și pozele lor, fără consumuri. */
  async referinte(v: unknown): Promise<string[]> {
    const id = [...new Set(lista(v).map(x => cere(x, 'Produsul clientului')))]; if (!id.length) return []; await this.acces();
    if (id.length > LIMITA_REFERINTE) throw eroare(`O lucrare are cel mult ${LIMITA_REFERINTE} de produse de referință.`);
    for (const x of id) await this.db.collection(PRODUSE_CLIENTI).getOne(x, { fields: 'id', requestKey: null }).catch(() => { throw eroare('Un produs de referință nu mai există în bibliotecă.', 404); });
    return id;
  }
  /** Prima poză devine referința vizuală a articolului. Fără ea, produsul se adaugă oricum. */
  private async coperta(r: Rand) {
    const nume = String(lista(r.images)[0] || ''); if (!nume) return undefined;
    try { const x = await fetch(this.db.files.getURL(r, nume), { signal: AbortSignal.timeout(8000) }); return x.ok ? new File([await x.arrayBuffer()], nume, { type: x.headers.get('content-type') || 'image/jpeg' }) : undefined; } catch { return undefined; }
  }
  /** Adaugă produse în fișa unei cereri sau a unei comenzi. */
  adauga(comanda: unknown, i: Record<string, unknown>) {
    return peRand(`produse:${comanda}`, async () => {
      if (!are(this.actor, ...ESTIMEAZA)) throw eroare('Nu ai dreptul să modifici estimarea.', 403);
      const c = await this.db.collection('comenzi').getOne<Rand>(cere(comanda, 'Comanda'), { requestKey: null }).catch(() => { throw eroare('Comanda nu există.', 404); });
      const alese = await this.citeste(i.produse); if (!alese.length) throw eroare('Alege cel puțin un produs.');
      const s = await setari(this.db), b = this.db.createBatch(), dinCerere = c.status === 'cerere' && c.cerere_ref;
      if (dinCerere) await faraArticolGol(this.db, b, c);
      const articole = pune(b, c.id, alese, Number(c.curs_preferential || c.curs_la_data_comenzii) || s.curs);
      jurnal(b, this.actor, dinCerere ? 'cerere' : 'comanda', String(dinCerere || c.id), 'produse_catalog', `Din catalog: ${alese.map(a => `${a.produs.name} × ${a.cantitate}`).join(', ')}`);
      await trimite(b); return { articole };
    });
  }
}
