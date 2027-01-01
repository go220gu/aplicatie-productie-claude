import type PocketBase from 'pocketbase';
import { compara, type Comparatie, type RandDeviz } from '@/lib/asistent/comparatie';
import { areLocal, inCloud } from '@/lib/asistent/local';
import { scrieNomenclator } from '@/lib/asistent/propunere';
import { reguliActive, restoreQuoteRules } from '@/lib/asistent/reguli';
import { CONSUM_ZERO, cost, estimeaza, FURNIZORI, IESIRE_OBISNUITA, modelul, tokeniText, usd, type Cloud, type Furnizor } from '@/lib/asistent/tarife';
import { PRODUSE_CLIENTI } from '@/lib/produseClient';
import type { MaterialEstimare } from '@/lib/estimateTypes';
import { are, eroare, lista, setari, type Actor, type Rand } from '../comercial/nucleu';
import { EroareAI } from './furnizori';
import { instructiuniCotatie } from './instructiuni';
import { Ollama } from './ollama';
import { Asistent, citesteConfig, peCalculator, type IntrareCotatie } from './serviciu';

type Lucrare = { id: string; titlu: string; randuri: number };
type ModelProba = { furnizor: Furnizor; id: string; nume: string };
type Rezultat = { lucrare: string; model: string; stare: 'asteapta' | 'merge' | 'gata' | 'eroare'; eroare: string; secunde: number; cost: number; comparatie: Comparatie | null };
const obiect = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}, O = { requestKey: null }, LUCRARI_MAX = 6, MODELE_MAX = 5;
let curenta: { id: string; oprire: AbortController; gata: Promise<void> } | null = null;
export const asteaptaProba = () => curenta?.gata || Promise.resolve();
/** Devizele deja făcute de oameni, date modelelor fără răspuns. Nu schimbă nimic în lucrări. */
export class Probe {
  constructor(private db: PocketBase, private actor: Actor, private asistent: Asistent, private fetch: typeof globalThis.fetch) {}
  private admin() { if (!are(this.actor)) throw eroare('Numai administratorul poate proba modelele.', 403); }
  private async devize(id: string) {
    const f = this.db.filter('comanda_id={:id}', { id }), [articole, estimari] = await Promise.all([this.db.collection('estimari_articole').getFullList<Rand>({ filter: f, sort: 'created,id', ...O }), this.db.collection('estimari').getFullList<Rand>({ filter: f, sort: '-selectata,created', ...O })]);
    return articole.flatMap(a => { const e = estimari.find(x => x.articol_id === a.id), randuri = (['json_materiale', 'json_ambalare', 'json_procese'] as const).flatMap(k => (lista(e?.[k]) as MaterialEstimare[]).filter(r => r.nume).map((r): RandDeviz => { const q = Number(r.cantitate_necesara) || null, p = Number(r.pret_unitar); return { zona: k === 'json_procese' ? 'proces' : 'material', nume: String(r.nume), format: String(r.format || ''), cantitate: q, um: String(r.um || ''), valoare: q && p > 0 ? q * p : null, moneda: String(r.moneda || 'EUR') }; })); return randuri.length ? [{ nume: String(a.nume), tiraj: Number(a.tiraj) || 1, descriere: String(e?.descriere_tehnica || a.descriere || '').slice(0, 3000), randuri }] : []; });
  }
  async stare() {
    this.admin(); const cfg = await citesteConfig(this.db), l = cfg.setari.local, estimari = (await this.db.collection('estimari').getList<Rand>(1, 300, { filter: "json_materiale!='[]' && json_materiale!='' && json_procese!='[]' && json_procese!=''", sort: '-updated', fields: 'comanda_id,json_materiale,json_procese', ...O }).catch(() => ({ items: [] as Rand[] }))).items, pe = new Map<string, number>();
    for (const e of estimari) { const n = lista(e.json_materiale).length + lista(e.json_procese).length; if (lista(e.json_materiale).length) pe.set(String(e.comanda_id), (pe.get(String(e.comanda_id)) || 0) + n); }
    const lucrari = (await Promise.all([...pe].slice(0, 40).map(async ([id, randuri]): Promise<(Lucrare & { client: string }) | null> => { const c = await this.db.collection('comenzi').getOne<Rand>(id, { fields: 'id,titlu,client', ...O }).catch(() => null); return c && { id, titlu: String(c.titlu), client: String(c.client || ''), randuri }; }))).filter(Boolean);
    const locale: ModelProba[] = areLocal(l) || l.adresa ? (await new Ollama(l.adresa, this.fetch).modele().catch(() => [])).map(m => ({ furnizor: 'local', id: m.id, nume: m.id })) : [], cloud: ModelProba[] = cfg.setari.regim === 'local' ? [] : (Object.keys(FURNIZORI) as Cloud[]).filter(f => cfg.chei[f]).map(f => { const m = modelul(cfg.setari, f); return { furnizor: f, id: m.id, nume: m.nume }; });
    const probe = (await this.db.collection('ai_probe').getList<Rand>(1, 10, { sort: '-created', ...O })).items.map(p => ({ id: p.id, creat: p.created, autor: p.autor_nume, stare: p.stare === 'in_lucru' && curenta?.id !== p.id ? 'oprita' : p.stare, lucrari: p.lucrari, modele: p.modele, rezultate: p.rezultate, cost: p.cost }));
    return { lucrari, modele: [...locale, ...cloud], probe, lucrariMax: LUCRARI_MAX, modeleMax: MODELE_MAX };
  }
  /** Cererea așa cum ar fi scris-o un coleg: ce produs, câte bucăți și descrierea. Consumurile făcute de om nu se arată. */
  private async intrare(id: string, r: ReturnType<typeof restoreQuoteRules>) {
    const c = await this.db.collection('comenzi').getOne<Rand>(id, O).catch(() => { throw new EroareAI('Lucrarea nu mai există.'); }), [d, cerere, n, produse] = await Promise.all([this.devize(id), c.cerere_ref ? this.db.collection('cereri').getOne<Rand>(String(c.cerere_ref), O).catch(() => null) : null, this.asistent.nomenclator(r), Promise.all(lista(c.produse_client).map(x => this.db.collection(PRODUSE_CLIENTI).getOne<Rand>(String(x), O).catch(() => null)))]); if (!d.length) throw new EroareAI('Lucrarea nu mai are un deviz.');
    const x: IntrareCotatie = { context: [`LUCRAREA: ${c.titlu}`, cerere?.detalii && `Ce cere clientul: ${cerere.detalii}`, ...produse.flatMap(p => p ? [`Produs de referință: ${p.brand} ${p.nume}, ${p.latime || '?'} × ${p.inaltime || '?'} × ${p.adancime || '?'} mm`] : [])].filter(Boolean).join('\n'), intrebare: `Fă estimarea de consum pentru:\n${d.map(a => `- ${a.nume}, ${a.tiraj} buc${a.descriere ? `. ${a.descriere}` : ''}`).join('\n')}`, fisiere: [], mesaje: [], anterior: null, n, r, coduri: [], web: false, stabil: instructiuniCotatie(scrieNomenclator(n, r), reguliActive(r)), fara: id }; return { x, om: d.flatMap(a => a.randuri) };
  }
  async porneste(i: Record<string, unknown>) {
    this.admin(); if (curenta) throw eroare('O probă este deja în lucru.', 409); const cfg = await citesteConfig(this.db), s = await this.stare(), r = cfg.reguli || restoreQuoteRules(null);
    const alese = [...new Set(lista(i.lucrari).map(String))].flatMap(x => s.lucrari.find(y => y!.id === x) || []), modele = [...new Set(lista(i.modele).map(String))].flatMap(x => s.modele.find(y => y.id === x && !(y.furnizor === 'local' && inCloud({ name: y.id }))) || []);
    if (!alese.length || !modele.length) throw eroare('Alege cel puțin o lucrare și un model.'); if (alese.length > LUCRARI_MAX || modele.length > MODELE_MAX) throw eroare(`Alege cel mult ${LUCRARI_MAX} lucrări și ${MODELE_MAX} modele.`);
    let estimat = 0; for (const l of alese) for (const m of modele) if (m.furnizor !== 'local') { const { x } = await this.intrare(l.id, r); estimat += estimeaza(modelul(cfg.setari, m.furnizor), { fix: tokeniText(x.stabil), variabil: tokeniText(x.context), recent: false, iesire: IESIRE_OBISNUITA[cfg.setari.atentie] }, x.intrebare, []).obisnuit; }
    if (estimat > 0 && i.acord !== true) return { estimat }; if (estimat > 0 && cfg.setari.limita > 0) { const luna = (await this.asistent.administrare()).luna; if (luna + estimat > cfg.setari.limita) throw eroare(`Proba ar depăși limita lunară a firmei: s-au cheltuit ${usd(luna)} din ${usd(cfg.setari.limita)}.`, 409); }
    if (curenta) throw eroare('O probă este deja în lucru.', 409); const oprire = new AbortController(), eu = { id: '', oprire, gata: Promise.resolve() as Promise<void> }; curenta = eu;
    try {
      const rezultate: Rezultat[] = modele.flatMap(m => alese.map((l): Rezultat => ({ lucrare: l.id, model: m.id, stare: 'asteapta', eroare: '', secunde: 0, cost: 0, comparatie: null }))), rec = await this.db.collection('ai_probe').create({ autor_nume: this.actor.nume, stare: 'in_lucru', lucrari: alese.map(l => ({ id: l.id, titlu: l.titlu })), modele, rezultate, estimat, cost: 0 }, O); eu.id = rec.id;
      const curs = (await setari(this.db)).curs, scrie = (stare = 'in_lucru') => this.db.collection('ai_probe').update(rec.id, { rezultate, stare, cost: rezultate.reduce((t, x) => t + x.cost, 0) }, O);
      eu.gata = (async () => {
        // Model după model, ca placa video să nu încarce și să descarce la fiecare lucrare.
        for (const m of modele) for (const l of alese) {
          const z = rezultate.find(x => x.model === m.id && x.lucrare === l.id)!; if (oprire.signal.aborted) break; z.stare = 'merge'; await scrie(); const t0 = Date.now(), pret = modelul(cfg.setari, m.furnizor);
          try { const { x, om } = await this.intrare(l.id, r), lucru = () => this.asistent.coteaza(m.furnizor, cfg, x, { semnal: AbortSignal.any([oprire.signal, AbortSignal.timeout(30 * 60000)]), model: m.furnizor === 'local' ? m.id : undefined }), y = await (m.furnizor === 'local' ? peCalculator(lucru) : lucru());
            const ai = y.raspuns.articole.flatMap(a => a.randuri.map((q): RandDeviz => ({ zona: q.sectiune === 'procese' ? 'proces' : 'material', nume: q.nume, format: q.format, cantitate: q.cantitate, um: q.um, valoare: q.cantitate && q.pret ? q.cantitate * q.pret : null, moneda: q.moneda }))); Object.assign(z, { stare: 'gata', cost: cost(pret, y.consum), comparatie: compara(om, ai, curs) }); }
          catch (e) { Object.assign(z, { stare: 'eroare', eroare: e instanceof EroareAI ? e.message : 'Nu a mers.', cost: cost(pret, e instanceof EroareAI ? e.consum : CONSUM_ZERO) }); if (!(e instanceof EroareAI)) console.error('[proba]', e instanceof Error ? e.message : 'eroare'); }
          z.secunde = Math.round((Date.now() - t0) / 1000); await scrie();
        }
        await scrie(oprire.signal.aborted ? 'oprita' : 'gata');
      })().catch(e => console.error('[proba]', e instanceof Error ? e.message : 'eroare')).finally(() => { if (curenta === eu) curenta = null; });
    } catch (e) { curenta = null; throw e; }
    return this.stare();
  }
  async opreste() { this.admin(); const c = curenta; c?.oprire.abort(); await c?.gata; return this.stare(); }
  async sterge(id: unknown) { this.admin(); if (curenta?.id === id) throw eroare('Oprește întâi proba.', 409); await this.db.collection('ai_probe').delete(String(id), O).catch(() => { throw eroare('Proba nu mai există.', 404); }); return this.stare(); }
}
