import type PocketBase from 'pocketbase';
import { citesteConstructie, SCHEMA_CONSTRUCTIE } from '@/lib/asistent/constructie';
import { citestePropunere, randuriEstimare, SCHEMA_COTATIE, scrieNomenclator, type Nomenclator, type Propunere, type RandPropus } from '@/lib/asistent/propunere';
import { cereWeb, reguliActive, restoreQuoteRules, type QuickQuoteRules } from '@/lib/asistent/reguli';
import { aduna, CALITATI, citesteSetari, CONSUM_ZERO, cost, costImagine, estimeaza, FURNIZORI, IESIRE_OBISNUITA, MODEL_IMAGINE, MODELE, modelul, tokeniText, usd, type Atasament, type Baza, type Calitate, type Consum, type Furnizor, type Model, type SetariAI } from '@/lib/asistent/tarife';
import { loadProcessCurrency } from '@/lib/processPricing';
import { PRODUSE_CLIENTI } from '@/lib/produseClient';
import type { MaterialEstimare } from '@/lib/estimateTypes';
import { are, cat, cere, eroare, idNou, jurnal, lista, peRand, setari, text, trimite, type Actor, type Rand } from '../comercial/nucleu';
import { ESTIMEAZA, faraArticolGol, Produse, pune } from '../comercial/produse';
import { citibil, FISIERE_MAX, MARIME_MAX, PAGINI_MAX, pregateste } from './fisiere';
import { dinJson, EroareAI, imagineAI, intreaba, verificaCheia, type FisierAI, type MesajAI } from './furnizori';
import { CERCETARE, inLimba, instructiuniConstructie, instructiuniCotatie } from './instructiuni';

export type Mod = 'cotatie' | 'documentatie' | 'imagine';
type Drept = 'none' | 'view' | 'edit';
type Intrare = Record<string, unknown>;
type Config = { id: string; chei: Record<Furnizor, string>; setari: SetariAI; reguli: QuickQuoteRules | null };
const obiect = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Intrare : {}, IN_LUCRU = 'in_lucru', O = { requestKey: null };
const VECHE = 15 * 60000, MEMORIE = 5 * 60000, SCHIMBURI = 6;
const LUNA = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().replace('T', ' '); };
/** Analizele pornite de acest server; una rămasă „în lucru” după o repornire nu mai are cine s-o termine. */
const pornite = new Map<string, Promise<void>>();
export const asteapta = (id: string) => pornite.get(id) || Promise.resolve();

export async function citesteConfig(db: PocketBase): Promise<Config> {
  const r = (await db.collection('ai_config').getList(1, 1, O)).items[0]; let reguli: QuickQuoteRules | null = null; try { if (r?.reguli) reguli = restoreQuoteRules(r.reguli); } catch { /* Regulile stricate se tratează ca lipsă; se pot scrie din nou. */ }
  return { id: r?.id || '', chei: { claude: String(r?.cheie_claude || ''), openai: String(r?.cheie_openai || '') }, setari: citesteSetari(r?.setari), reguli };
}
export class Asistent {
  constructor(private db: PocketBase, private actor: Actor, private drept: Drept, private fetch: typeof globalThis.fetch = globalThis.fetch) {}
  private cereDrept(scrie = false) { if (this.drept === 'none' || scrie && this.drept !== 'edit') throw eroare(scrie ? 'Ai numai drept de vizualizare la cotațiile AI.' : 'Nu ai acces la cotațiile AI.', 403); }
  private admin() { if (!are(this.actor)) throw eroare('Numai administratorul poate schimba setările.', 403); }
  private async scrieConfig(date: Intrare) { const c = await citesteConfig(this.db); await (c.id ? this.db.collection('ai_config').update(c.id, date, O) : this.db.collection('ai_config').create(date, O)); }
  /** Lucrarea se citește cu drepturile colegului, nu cu cele ale serverului. */
  private async comanda(id: unknown) { return this.actor.pb.collection('comenzi').getOne<Rand>(cere(id, 'Lucrarea'), O).catch(() => { throw eroare('Lucrarea nu există sau nu ai acces la ea.', 404); }); }
  private async cheltuit() { const r = await this.db.collection('ai_analize').getFullList({ filter: this.db.filter('created>={:l}', { l: LUNA() }), fields: 'cost,estimat,stare,created', ...O }); return r.reduce((s, x) => s + (x.stare === IN_LUCRU && Date.now() - Date.parse(x.created) < VECHE ? Number(x.estimat) : Number(x.cost) || 0), 0); }

  private public(c: Config) { const furnizori = (Object.keys(FURNIZORI) as Furnizor[]).filter(f => c.chei[f]); return { furnizori: furnizori.map(f => ({ id: f, nume: FURNIZORI[f].nume, model: modelul(c.setari, f) })), implicit: furnizori.includes(c.setari.implicit) ? c.setari.implicit : furnizori[0] || null, imagini: !!c.chei.openai, atentie: c.setari.atentie, limita: c.setari.limita }; }
  async nomenclator(r: QuickQuoteRules): Promise<Nomenclator> {
    const [materials, formats, processes, moneda, produse, s] = await Promise.all([
      r.ignoreWarehouse ? [] : this.db.collection('materiale').getFullList<Nomenclator['materials'][number]>({ sort: 'nume,id', fields: 'id,nume,unitate_masura,pret_unitar,moneda,formate_suportate', ...O }), r.ignoreWarehouse ? [] : this.db.collection('formate').getFullList<Nomenclator['formats'][number]>({ sort: 'nume,id', fields: 'id,nume,material_id,factor_conversie,pret_unitar,moneda', ...O }),
      this.db.collection('procese_definitii').getFullList<Nomenclator['processes'][number]>({ sort: 'nume,id', fields: 'id,nume,um,pret_implicit', ...O }), loadProcessCurrency(this.db), this.db.collection('produse_standard').getFullList({ filter: 'archived=false', sort: 'name,id', ...O }), new Produse(this.db, this.actor).potFolosi(),
    ]);
    return { materials, formats, processes: processes.map(p => ({ ...p, moneda })), processCurrency: moneda, produse: s ? produse.map(p => { const d = obiect(p.data); return { id: p.id, nume: String(p.name), um: String(d.unit || 'buc'), descriere: String(d.description || '') }; }) : [] };
  }
  /** Ce știe asistentul despre lucrare: cererea, produsele de referință și estimarea de acum. */
  private async context(c: Rand) {
    const f = this.db.filter('comanda_id={:id}', { id: c.id }), [cerere, articole, estimari, referinte] = await Promise.all([
      c.cerere_ref ? this.db.collection('cereri').getOne<Rand>(String(c.cerere_ref), O).catch(() => null) : null, this.db.collection('estimari_articole').getFullList<Rand>({ filter: f, sort: 'created,id', ...O }), this.db.collection('estimari').getFullList<Rand>({ filter: f, sort: '-selectata,created', ...O }),
      Promise.all(lista(c.produse_client).map(id => this.db.collection(PRODUSE_CLIENTI).getOne<Rand>(String(id), O).catch(() => null))),
    ]);
    const randuri = (e: Rand | undefined) => (['json_materiale', 'json_procese', 'json_ambalare'] as const).flatMap(k => lista(e?.[k]) as MaterialEstimare[]).filter(r => r.nume).map(r => `  - ${r.nume}${r.format ? ` (${r.format})` : ''}: ${r.cantitate_necesara ?? '?'} ${r.um || ''}`), coduri = articole.map((a, i) => ({ cod: `A${i + 1}`, id: a.id }));
    const t = [`LUCRAREA: ${c.titlu}`, cerere?.detalii && `Ce cere clientul: ${cerere.detalii}`, lista(cerere?.tipologii).length && `Tipologie: ${lista(cerere?.tipologii).join(', ')}`,
      referinte.some(Boolean) && `PRODUSELE CLIENTULUI pentru care se construiește (mm):\n${referinte.flatMap(p => p ? [`- ${p.brand} ${p.nume}: lățime ${p.latime || '?'}, înălțime ${p.inaltime || '?'}, adâncime ${p.adancime || '?'}${p.greutate ? `, ${p.greutate} g` : ''}${lista(p.cote).map(obiect).map(x => `, ${x.nume} ${x.valoare}`).join('')}`] : []).join('\n')}`,
      articole.length && `ESTIMAREA DE ACUM:\n${articole.map((a, i) => { const e = estimari.find(e => e.articol_id === a.id), r = randuri(e); return `${coduri[i].cod}. ${a.nume}, ${Number(a.tiraj) || 1} buc${e?.descriere_tehnica ? `. ${String(e.descriere_tehnica).slice(0, 1500)}` : ''}\n${r.join('\n') || '  (fără consumuri)'}`; }).join('\n')}`].filter(Boolean).join('\n\n');
    return { text: t, cerere, coduri, articole, estimari };
  }
  private async fir(comanda: string) { return this.db.collection('ai_analize').getFullList<Rand>({ filter: this.db.filter('comanda={:c}', { c: comanda }), sort: 'created', ...O }); }
  private istoric(toate: Rand[], mod: Mod, fir: string): MesajAI[] {
    return toate.filter(a => a.mod === mod && a.fir === fir && a.stare === 'gata').slice(-SCHIMBURI).flatMap((a, i, r): MesajAI[] => { const x = obiect(a.raspuns), ultimul = i === r.length - 1; return [{ rol: 'user', text: String(a.text) }, { rol: 'assistant', text: `${x.raspuns || 'Gata.'}${ultimul && x.brut ? `\n\nPropunerea mea de atunci:\n${JSON.stringify(x.brut)}` : ''}` }]; });
  }
  private baza(stabil: string, mesaje: MesajAI[], context: string, toate: Rand[], m: Model, mod: Mod, s: SetariAI): Baza {
    const iesiri = toate.filter(a => a.mod === mod && a.model === m.id && a.stare === 'gata').slice(-5).map(a => Number(obiect(a.consum).iesire)).filter(n => n > 0), recent = toate.some(a => a.mod === mod && a.model === m.id && a.stare === 'gata' && Date.now() - Date.parse(String(a.updated)) < MEMORIE);
    return { fix: tokeniText(stabil) + 900, variabil: tokeniText(context) + mesaje.reduce((x, y) => x + tokeniText(y.text), 0), recent, iesire: iesiri.length ? Math.round(iesiri.reduce((a, b) => a + b, 0) / iesiri.length) : IESIRE_OBISNUITA[s.atentie] };
  }
  /** Tot ce are nevoie fereastra asistentului, inclusiv datele din care arată costul în timp ce scrii. */
  async stare(id: unknown, fir = '') {
    this.cereDrept(); const c = await this.comanda(id), cfg = await citesteConfig(this.db), r = cfg.reguli || restoreQuoteRules(null), [n, ctx, toate, luna] = await Promise.all([this.nomenclator(r), this.context(c), this.fir(c.id), this.cheltuit()]);
    const p = this.public(cfg), firNou = fir || String(toate.filter(a => a.mod === 'cotatie').at(-1)?.fir || idNou()), active = reguliActive(r);
    const baze = Object.fromEntries(p.furnizori.map(f => [f.id, Object.fromEntries((['cotatie', 'documentatie'] as const).map(mod => [mod, this.baza(mod === 'cotatie' ? instructiuniCotatie(scrieNomenclator(n, r), active) : instructiuniConstructie(active), this.istoric(toate, mod, firNou), ctx.text, toate, f.model, mod, cfg.setari)]))]));
    const vechi = new Map<string, { id: string; nume: string; tip: string; marime: number }>(); for (const a of toate) if (a.mod !== 'imagine') { const nume = lista(a.fisiere) as string[]; lista(a.atasamente).map(obiect).filter(x => x.propriu).forEach((x, i) => { if (nume[i]) vechi.set(String(x.nume), { ...x, id: `${a.id}/${nume[i]}` } as never); }); }
    const curs = Number(c.curs_preferential || c.curs_la_data_comenzii) || (await setari(this.db)).curs;
    return { ...p, drept: this.drept, admin: are(this.actor), poateAplica: are(this.actor, ...ESTIMEAZA), fir: firNou, baze, luna, curs, reguli: r, reguliScrise: !!cfg.reguli, referinte: lista(c.produse_client).length, articole: ctx.articole.map(a => ({ id: a.id, nume: a.nume, gol: !ctx.estimari.some(e => e.articol_id === a.id && [e.json_materiale, e.json_procese, e.json_ambalare].some(x => lista(x).length)) })),
      cerere: ctx.cerere ? { id: ctx.cerere.id, deschisa: !['refuzata', 'anulata', 'comanda'].includes(String(ctx.cerere.stare)), fisiere: (lista(ctx.cerere.fisiere) as string[]).filter(citibil) } : null, fisiere: [...vechi.values()], analize: toate.map(a => this.analizaPublica(a)) };
  }
  private analizaPublica(a: Rand) { const oprita = a.stare === IN_LUCRU && !pornite.has(a.id) && Date.now() - Date.parse(String(a.created)) > 20000, { brut: _, ...raspuns } = obiect(a.raspuns); void _; return { id: a.id, mod: a.mod as Mod, fir: a.fir, furnizor: a.furnizor, model: a.model, text: a.text, autor: a.autor_nume, stare: oprita ? 'eroare' : a.stare, eroare: oprita ? 'Serverul a fost repornit înainte să vină răspunsul. Trimite din nou.' : a.eroare, estimat: a.estimat, cost: a.cost, consum: a.consum, creat: a.created, aplicat: a.aplicat, atasamente: a.atasamente, imagini: a.mod === 'imagine' ? a.fisiere : [], raspuns: a.stare === 'gata' ? raspuns : null }; }
  async analiza(id: unknown) { this.cereDrept(); const a = await this.db.collection('ai_analize').getOne<Rand>(cere(id, 'Analiza'), O).catch(() => { throw eroare('Analiza nu există.', 404); }); await this.comanda(a.comanda); return this.analizaPublica(a); }
  async fisier(id: unknown, nume: unknown) { const a = await this.analiza(id); void a; const r = await this.db.collection('ai_analize').getOne(cere(id), O); if (!lista(r.fisiere).includes(nume)) throw eroare('Fișierul nu există.', 404); return this.descarca(r, String(nume)); }
  private async descarca(r: Rand, nume: string) { const jeton = await this.db.files.getToken(O), x = await fetch(this.db.files.getURL(r, nume, { token: jeton }), { signal: AbortSignal.timeout(20000) }).catch(() => null); if (!x?.ok) throw eroare(`Fișierul „${nume}” nu poate fi citit.`, 404); return { date: Buffer.from(await x.arrayBuffer()), tip: x.headers.get('content-type') || 'application/octet-stream' }; }

  /** Pornește o analiză și se întoarce imediat; răspunsul se citește după identificator, chiar dacă fereastra a fost închisă între timp. */
  porneste(id: unknown, i: Intrare, noi: File[]) {
    this.cereDrept(true);
    return peRand('ai:pornire', async () => {
      const c = await this.comanda(id), mod: Mod = i.mod === 'documentatie' || i.mod === 'imagine' ? i.mod : 'cotatie', intrebare = text(i.text, 16000); if (!intrebare) throw eroare('Scrie ce vrei să calculeze.');
      const cfg = await citesteConfig(this.db), f: Furnizor = mod === 'imagine' ? 'openai' : i.furnizor === 'openai' ? 'openai' : 'claude', cheie = cfg.chei[f]; if (!cheie) throw eroare(mod === 'imagine' ? 'Imaginile se fac prin OpenAI. Administratorul poate adăuga cheia în Administrare → Cotații AI.' : `${FURNIZORI[f].nume} nu este conectat. Administratorul adaugă cheia în Administrare → Cotații AI.`, 409);
      const toate = await this.fir(c.id); if (toate.some(a => pornite.has(a.id))) throw eroare('O analiză este deja în lucru la această lucrare. Așteaptă răspunsul.', 409);
      if (noi.length + lista(i.fisiere).length > FISIERE_MAX) throw eroare(`Trimite cel mult ${FISIERE_MAX} fișiere odată.`);
      const pregatite = await this.fisiere(c, i, noi, toate), fir = /^[a-z0-9]{8,40}$/.test(String(i.fir)) ? String(i.fir) : idNou(), m = modelul(cfg.setari, f), r = cfg.reguli || restoreQuoteRules(null);
      const calitate = (Object.hasOwn(CALITATI, String(i.calitate)) ? String(i.calitate) : 'medium') as Calitate, format = ['1024x1024', '1536x1024', '1024x1536'].includes(String(i.format)) ? String(i.format) : '1536x1024';
      const active = reguliActive(r), n = mod === 'cotatie' ? await this.nomenclator(r) : null, ctx = await this.context(c), stabil = n ? instructiuniCotatie(scrieNomenclator(n, r), active) : mod === 'documentatie' ? instructiuniConstructie(active) : '', mesaje = this.istoric(toate, mod, fir), web = mod === 'cotatie' && cereWeb(intrebare, r);
      if (stabil.length > 1.5e6) throw eroare('Nomenclatoarele sunt prea mari pentru asistent.');
      if (mod === 'imagine' && pregatite.some(p => !p.fisier.tip.startsWith('image/'))) throw eroare('Pentru imagini poți folosi ca model numai JPG, PNG sau WebP.');
      const estimat = mod === 'imagine' ? costImagine(calitate, pregatite.length, intrebare.length + ctx.text.length) : estimeaza(m, this.baza(stabil, mesaje, ctx.text, toate, m, mod, cfg.setari), intrebare, pregatite.map(p => p.atasament), web).obisnuit, luna = await this.cheltuit();
      if (cfg.setari.limita > 0 && luna + estimat > cfg.setari.limita) throw eroare(`Analiza ar depăși limita lunară a firmei: s-au cheltuit ${usd(luna)} din ${usd(cfg.setari.limita)}. Administratorul o poate mări în Administrare → Cotații AI.`, 409);
      const formular = new FormData(); for (const [k, v] of Object.entries({ comanda: c.id, autor: this.actor.id, autor_nume: this.actor.nume, fir, mod, furnizor: f, model: mod === 'imagine' ? MODEL_IMAGINE.id : m.id, text: intrebare, stare: IN_LUCRU, estimat: String(estimat), atasamente: JSON.stringify(pregatite.map(p => ({ ...p.atasament, propriu: p.propriu }))) })) formular.set(k, v);
      if (mod !== 'imagine') for (const x of noi) formular.append('fisiere', x, x.name);
      const rec = await this.db.collection('ai_analize').create<Rand>(formular, O), fisiere = pregatite.map(p => p.fisier);
      const lucru = (mod === 'imagine' ? this.lucreazaImagine(rec, cheie, intrebare, ctx.text, calitate, format, fisiere) : this.lucreaza(rec, { mod, f, cheie, m, atentie: cfg.setari.atentie, stabil, mesaje, context: ctx.text, intrebare, fisiere, web, n, r, coduri: ctx.coduri })).catch(e => console.error('[asistent]', e instanceof Error ? e.message : 'eroare')).finally(() => { pornite.delete(rec.id); });
      pornite.set(rec.id, lucru); return { id: rec.id, fir };
    });
  }
  private async fisiere(c: Rand, i: Intrare, noi: File[], toate: Rand[]) {
    const r: { fisier: FisierAI; atasament: Atasament; propriu: boolean }[] = [], cerere = c.cerere_ref ? await this.db.collection('cereri').getOne<Rand>(String(c.cerere_ref), O).catch(() => null) : null;
    for (const x of noi) r.push({ ...await pregateste(x.name, Buffer.from(await x.arrayBuffer())), propriu: true });
    for (const x of lista(i.fisiere).map(String)) {
      const [id, nume] = x.split('/'), sursa = id === 'cerere' ? cerere : toate.find(a => a.id === id); if (!sursa || !lista(sursa.fisiere).includes(nume)) throw eroare('Un fișier ales nu mai există. Închide și deschide din nou fereastra.', 404);
      r.push({ ...await pregateste(nume, (await this.descarca(sursa, nume)).date), propriu: false });
    }
    if (r.reduce((s, x) => s + (x.fisier.date?.length || 0) * .75, 0) > MARIME_MAX) throw eroare('Fișierele alese depășesc 20 MB. Alege-le numai pe cele necesare.', 413);
    if (r.reduce((s, x) => s + (x.atasament.pagini || 0), 0) > PAGINI_MAX) throw eroare(`Documentele alese au peste ${PAGINI_MAX} de pagini. Trimite numai paginile necesare.`, 413);
    return r;
  }
  private async limba() { return (await this.db.collection('app_settings').getList(1, 1, { fields: 'limba', requestKey: null }).catch(() => null))?.items[0]?.limba; }
  private async lucreaza(rec: Rand, x: { mod: Mod; f: Furnizor; cheie: string; m: Model; atentie: SetariAI['atentie']; stabil: string; mesaje: MesajAI[]; context: string; intrebare: string; fisiere: FisierAI[]; web: boolean; n: Nomenclator | null; r: QuickQuoteRules; coduri: { cod: string; id: string }[] }) {
    let consum: Consum = CONSUM_ZERO, surse: { adresa: string; titlu: string }[] = [], cercetare = '';
    const comun = { furnizor: x.f, cheie: x.cheie, model: x.m.id, atentie: x.atentie }, gata = (date: Intrare) => this.db.collection('ai_analize').update(rec.id, { consum, cost: cost(x.m, consum), ...date }, O);
    try {
      const limba = await this.limba();
      if (x.web) { const c = await intreaba({ ...comun, stabil: inLimba(CERCETARE, limba), mesaje: [{ rol: 'user', fisiere: x.fisiere, text: `${x.context}\n\nCEREREA: ${x.intrebare}` }], web: true }, this.fetch); consum = aduna(consum, c.consum); surse = c.surse.slice(0, 40); cercetare = `\n\nCERCETARE DE PREȚURI PE INTERNET (date, de verificat):\n${c.text.slice(0, 24000)}\nPagini găsite:\n${surse.map(s => `- ${s.adresa}`).join('\n') || '- niciuna'}`; }
      const r = await intreaba({ ...comun, stabil: inLimba(x.stabil, limba), schema: x.mod === 'cotatie' ? SCHEMA_COTATIE : SCHEMA_CONSTRUCTIE, mesaje: [...x.mesaje, { rol: 'user', fisiere: x.fisiere, text: `${x.context}${cercetare}\n\nCEREREA COLEGULUI:\n${x.intrebare}` }] }, this.fetch); consum = aduna(consum, r.consum);
      const brut = dinJson({ ...r, consum: CONSUM_ZERO }); let raspuns: object;
      if (x.mod === 'cotatie') { const p = citestePropunere(brut, { nomenclator: x.n!, reguli: x.r, articole: x.coduri, surse: surse.map(s => s.adresa) }); raspuns = { ...p, surse, ...(p.articole.length ? { brut: { articole: obiect(brut).articole } } : {}) }; if (!p.raspuns && !p.articole.length) throw new EroareAI('Răspunsul a venit gol. Încearcă din nou.'); }
      else { const k = citesteConstructie(brut); raspuns = { ...k, brut: { piese: obiect(brut).piese, montaj: k.montaj } }; }
      await gata({ stare: 'gata', raspuns });
    } catch (e) { if (e instanceof EroareAI) consum = aduna(consum, e.consum); else console.error('[asistent]', e instanceof Error ? e.message : 'eroare'); await gata({ stare: 'eroare', eroare: e instanceof EroareAI || x.mod === 'documentatie' && e instanceof Error && e.message.startsWith('Asistentul') ? (e as Error).message : 'Răspunsul nu a putut fi prelucrat. Încearcă din nou.' }); }
  }
  private async lucreazaImagine(rec: Rand, cheie: string, intrebare: string, context: string, calitate: Calitate, format: string, referinte: FisierAI[]) {
    try {
      const r = await imagineAI(cheie, { model: MODEL_IMAGINE.id, calitate, format, referinte, text: `Imagine de prezentare pentru un produs al unei firme de producție publicitară. Respectă forma, proporțiile și materialele descrise${referinte.length ? ' și imaginile atașate' : ''}. Nu adăuga mărci sau texte care nu apar în cerere.\n\n${intrebare}\n\nDespre lucrare:\n${context.slice(0, 4000)}` }, this.fetch);
      const f = new FormData(); f.append('fisiere', new File([new Uint8Array(r.imagine)], 'imagine.jpg', { type: 'image/jpeg' })); for (const [k, v] of Object.entries({ stare: 'gata', cost: String((r.text * MODEL_IMAGINE.text + r.imagini * MODEL_IMAGINE.imagine + r.iesire * MODEL_IMAGINE.iesire) / 1e6), consum: JSON.stringify({ ...CONSUM_ZERO, intrare: r.text + r.imagini, iesire: r.iesire }), raspuns: '{}' })) f.set(k, v);
      await this.db.collection('ai_analize').update(rec.id, f, O);
    } catch (e) { await this.db.collection('ai_analize').update(rec.id, { stare: 'eroare', eroare: e instanceof EroareAI ? e.message : 'Imaginea nu a putut fi salvată. Încearcă din nou.' }, O); }
  }
  /** Trece rândurile aprobate în Estimare și materiale. Un articol care are deja consumuri primește o variantă nouă; ce ai lucrat rămâne neatins. */
  aplica(id: unknown, i: Intrare) {
    this.cereDrept(true); if (!are(this.actor, ...ESTIMEAZA)) throw eroare('Nu ai dreptul să modifici estimarea.', 403);
    return peRand(`ai:${id}`, async () => {
      const a = await this.db.collection('ai_analize').getOne<Rand>(cere(id, 'Analiza'), O).catch(() => { throw eroare('Analiza nu există.', 404); }), c = await this.comanda(a.comanda); if (a.mod !== 'cotatie' || a.stare !== 'gata') throw eroare('Analiza nu are o propunere.', 409);
      const p = a.raspuns as unknown as Propunere, alese = lista(i.articole).map(obiect); if (!alese.length) throw eroare('Alege cel puțin un articol.');
      return peRand(`produse:${c.id}`, async () => {
        const s = await setari(this.db), curs = Number(c.curs_preferential || c.curs_la_data_comenzii) || s.curs, b = this.db.createBatch(), rezultat: { articol: string; varianta: string }[] = [], nume: string[] = [], vazute = new Set<number>(), produse = new Produse(this.db, this.actor);
        const f = this.db.filter('comanda_id={:id}', { id: c.id }), [articole, estimari] = await Promise.all([this.db.collection('estimari_articole').getFullList<Rand>({ filter: f, ...O }), this.db.collection('estimari').getFullList<Rand>({ filter: f, ...O })]); let areNou = false;
        for (const x of alese) {
          const nr = Number(x.index), art = Number.isInteger(nr) ? p.articole[nr] : undefined; if (!art || vazute.has(nr)) throw eroare('Propunerea aleasă nu mai există.', 409); vazute.add(nr);
          const cantitati = obiect(x.cantitati), randuri = art.randuri.flatMap((r, k): RandPropus[] => lista(x.randuri).map(Number).includes(k) ? [{ ...r, cantitate: k in cantitati ? cantitati[k] === null ? null : cat(cantitati[k], `Cantitatea la „${r.nume}”`) : r.cantitate }] : []);
          const tinta = articole.find(y => y.id === art.articol); nume.push(`${art.nume} × ${art.cantitate}`);
          if (art.produs) { areNou = true; const [articol] = pune(b, c.id, await produse.citeste([{ id: art.produs, cantitate: art.cantitate }]), curs); rezultat.push({ articol, varianta: '' }); continue; }
          if (!randuri.length) throw eroare(`Alege cel puțin un rând la „${art.nume}”.`);
          const g = randuriEstimare(randuri, idNou), date = { descriere_tehnica: art.descriere, json_materiale: g.materiale, json_procese: g.procese, json_ambalare: g.ambalare }, financiar = { curs, marja: 30, tva: false, tiraj: art.cantitate };
          const ale = estimari.filter(e => e.articol_id === tinta?.id), goala = ale.find(e => ![e.json_materiale, e.json_procese, e.json_ambalare].some(y => lista(y).length));
          if (tinta && goala) { b.collection('estimari').update(goala.id, { ...date, descriere_tehnica: goala.descriere_tehnica || art.descriere, setari_financiare: { ...obiect(goala.setari_financiare), curs, tiraj: art.cantitate } }); if (Number(tinta.tiraj) <= 1 && art.cantitate !== Number(tinta.tiraj)) b.collection('estimari_articole').update(tinta.id, { tiraj: art.cantitate }); rezultat.push({ articol: tinta.id, varianta: goala.id }); }
          else if (tinta) { const varianta = idNou(), k = ale.filter(e => /^AI\b/.test(String(e.nume_varianta))).length; b.collection('estimari').create({ id: varianta, comanda_id: c.id, articol_id: tinta.id, nume_varianta: k ? `AI ${k + 1}` : 'AI', selectata: !ale.length, ...date, setari_financiare: financiar }); rezultat.push({ articol: tinta.id, varianta }); }
          else { areNou = true; const articol = idNou(), varianta = idNou(); b.collection('estimari_articole').create({ id: articol, comanda_id: c.id, nume: art.nume, tiraj: art.cantitate, descriere: art.descriere }); b.collection('estimari').create({ id: varianta, comanda_id: c.id, articol_id: articol, nume_varianta: 'Standard', selectata: true, ...date, setari_financiare: financiar }); rezultat.push({ articol, varianta }); }
        }
        const dinCerere = c.status === 'cerere' && c.cerere_ref; if (dinCerere && areNou && !rezultat.some(r => articole.some(y => y.id === r.articol))) await faraArticolGol(this.db, b, c);
        b.collection('ai_analize').update(a.id, { aplicat: [...lista(a.aplicat), { la: new Date().toISOString(), de: this.actor.nume, articole: [...vazute] }] });
        jurnal(b, this.actor, dinCerere ? 'cerere' : 'comanda', String(dinCerere || c.id), 'estimare_ai', `Propunere ${FURNIZORI[a.furnizor as Furnizor]?.nume || 'AI'} aprobată: ${nume.join(', ')}`);
        await trimite(b); return { articole: rezultat };
      });
    });
  }
  async salveazaReguli(i: Intrare) { this.cereDrept(true); let r: QuickQuoteRules; try { r = restoreQuoteRules(i.reguli); } catch (e) { throw eroare(e instanceof Error ? e.message : 'Reguli invalide.'); } r = { ...r, custom: r.custom.filter(x => x.text.trim()) }; await this.scrieConfig({ reguli: r }); return { reguli: r }; }
  /** Pagina Cotații AI: ce s-a cerut în ultima vreme, la ce lucrări și cât a costat. */
  async lista() {
    this.cereDrept(); const cfg = await citesteConfig(this.db), r = await this.db.collection('ai_analize').getList<Rand>(1, 300, { sort: '-created', fields: 'id,comanda,autor_nume,mod,furnizor,model,text,stare,cost,estimat,aplicat,created', ...O }), grupuri = new Map<string, Rand[]>(); for (const a of r.items) grupuri.set(String(a.comanda), [...(grupuri.get(String(a.comanda)) || []), a]);
    const lucrari = (await Promise.all([...grupuri].slice(0, 40).map(async ([id, a]) => { const c = await this.actor.pb.collection('comenzi').getOne<Rand>(id, { fields: 'id,titlu,client,numar,status,cerere_ref', ...O }).catch(() => null); return c && { id, titlu: c.titlu, client: c.client, cerere: c.status === 'cerere' ? c.cerere_ref : '', numar: c.numar, ultima: a[0].created, text: a[0].text, stare: a[0].stare, autor: a[0].autor_nume, analize: a.length, cost: a.reduce((s, x) => s + (Number(x.cost) || 0), 0), aplicat: a.some(x => lista(x.aplicat).length) }; }))).filter(Boolean);
    return { ...this.public(cfg), drept: this.drept, admin: are(this.actor), luna: await this.cheltuit(), reguli: cfg.reguli || restoreQuoteRules(null), reguliScrise: !!cfg.reguli, lucrari };
  }
  async administrare() {
    this.admin(); const c = await citesteConfig(this.db), r = await this.db.collection('ai_analize').getFullList<Rand>({ filter: this.db.filter('created>={:l}', { l: LUNA() }), fields: 'autor_nume,furnizor,mod,cost,stare', ...O }), g = new Map<string, { nume: string; analize: number; cost: number }>();
    for (const a of r) { const k = String(a.autor_nume || 'Cont șters'), x = g.get(k) || { nume: k, analize: 0, cost: 0 }; x.analize++; x.cost += Number(a.cost) || 0; g.set(k, x); }
    return { setari: c.setari, chei: Object.fromEntries((Object.keys(FURNIZORI) as Furnizor[]).map(f => [f, c.chei[f] ? `…${c.chei[f].slice(-4)}` : ''])), modele: MODELE, luna: await this.cheltuit(), oameni: [...g.values()].sort((a, b) => b.cost - a.cost) };
  }
  async salveazaSetari(i: Intrare) { this.admin(); await this.scrieConfig({ setari: citesteSetari(i.setari) }); return this.administrare(); }
  async cheie(i: Intrare) {
    this.admin(); const f: Furnizor = i.furnizor === 'openai' ? 'openai' : 'claude', cheie = String(i.cheie || '').trim(), c = await citesteConfig(this.db);
    if (i.sterge === true) { await this.scrieConfig({ [`cheie_${f}`]: '' }); return this.administrare(); }
    const deVerificat = cheie || c.chei[f]; if (!/^[\x21-\x7e]{20,400}$/.test(deVerificat) || cheie && !cheie.startsWith(FURNIZORI[f].cheie) || f === 'openai' && cheie.startsWith('sk-ant-')) throw eroare(`Cheia ${FURNIZORI[f].nume} începe cu „${FURNIZORI[f].cheie}”. Copiaz-o din nou, întreagă.`);
    try { await verificaCheia(f, deVerificat, modelul(c.setari, f).id, this.fetch); } catch (e) { throw eroare(e instanceof EroareAI ? `${e.message} Cheia nu a fost salvată.`.replace(cheie ? '' : ' Cheia nu a fost salvată.', '') : 'Cheia nu a putut fi verificată.', 422); }
    if (cheie) await this.scrieConfig({ [`cheie_${f}`]: cheie }); return this.administrare();
  }
}
