import type { EstimateSection, MaterialEstimare } from '../estimateTypes';
import { catalogName, formatsFor, parseSheetSize, type CatalogFormat, type CatalogMaterial, type QuoteCatalog } from '../catalogMateriale';
import { incadreaza, type Incadrare } from './incadrare';
import { reguliActive, type QuickQuoteRules } from './reguli';

const obiect = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}, lista = (v: unknown) => Array.isArray(v) ? v : [];
const scurt = (v: unknown, max = 300) => typeof v === 'string' ? v.replace(/\u0000/g, '').trim().slice(0, max) : '';
const poz = (v: unknown, max = 1e7) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n <= max ? n : 0; };
const rotund = (n: number) => Math.round((n + Number.EPSILON) * 1e4) / 1e4;

export type ProdusCatalog = { id: string; nume: string; um: string; descriere: string };
export type Nomenclator = QuoteCatalog & { produse: ProdusCatalog[] };
const pretScris = (p?: number, m?: string) => p && p > 0 ? ` ${p}${m || 'EUR'}` : '';
/** Listele firmei, scrise scurt: codurile (m1, f1, p1, s1) țin loc de identificatori și costă mult mai puțin la trimitere. */
export function liniiNomenclator(n: Nomenclator, r: Pick<QuickQuoteRules, 'ignoreWarehouse' | 'noMaterialPrices'>) {
  const cuPret = !r.noMaterialPrices, cod = new Map(n.formats.map((f, i) => [f.id, `f${i + 1}`]));
  const f = (x: CatalogFormat) => `${cod.get(x.id)} ${x.nume}${x.factor_conversie ? `=${x.factor_conversie}` : ''}${cuPret ? pretScris(x.pret_unitar, x.moneda) : ''}`;
  return { materiale: r.ignoreWarehouse ? [] : n.materials.map((m, i) => { const formate = formatsFor(m, n.formats); return `m${i + 1} ${m.nume} [${m.unitate_masura || 'buc'}]${cuPret ? pretScris(m.pret_unitar, m.moneda) : ''}${formate.length ? ` | ${formate.map(f).join('; ')}` : ''}`; }),
    procese: n.processes.map((p, i) => `p${i + 1} ${p.nume} [${p.um || 'op'}]${pretScris(p.pret_implicit, p.moneda)}`), produse: n.produse.map((p, i) => `s${i + 1} ${p.nume} [${p.um}]${p.descriere ? ` – ${p.descriere.slice(0, 160)}` : ''}`) };
}
export function scrieNomenclator(n: Nomenclator, r: Pick<QuickQuoteRules, 'ignoreWarehouse' | 'noMaterialPrices'>) {
  const l = liniiNomenclator(n, r);
  return [`MATERIALE ȘI AMBALAJE (cod denumire [unitate] preț | formate: cod denumire=câte unități are un format preț)\n${l.materiale.join('\n') || 'Lista nu este disponibilă pentru această analiză.'}`,
    `PROCESE (cod denumire [unitate] tarif)\n${l.procese.join('\n') || 'Niciunul.'}`,
    `PRODUSE STANDARDIZATE ALE FIRMEI, cu consumul gata calculat (cod denumire [unitate])\n${l.produse.join('\n') || 'Niciunul.'}`].join('\n\n');
}
/** Codurile sunt numere de ordine: dacă lista s-a schimbat între două mesaje, cele vechi nu mai înseamnă același lucru. */
export const amprenta = (n: Nomenclator) => { let h = 5381; for (const x of [...n.materials, ...n.formats, ...n.processes, ...n.produse]) for (const c of x.id) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h.toString(36); };

const s = { type: 'string' }, nr = { type: 'number' }, b = { type: 'boolean' };
export const o = <T extends Record<string, unknown>>(properties: T) => ({ type: 'object' as const, additionalProperties: false as const, required: Object.keys(properties), properties }), l = (items: unknown) => ({ type: 'array', items });
/** Aceeași schemă la ambii furnizori: fără valori nule și fără limite numerice, care nu sunt acceptate peste tot. */
export const SCHEMA_COTATIE = o({
  raspuns: s, intrebari: l(s), ipoteze: l(s), reguli: l(o({ cod: s, aplicata: b, cum: s })),
  articole: l(o({ articol: s, produs: s, nume: s, um: s, cantitate: nr, descriere: s, randuri: l(o({
    sectiune: { type: 'string', enum: ['materiale', 'procese', 'ambalare'] }, ref: s, format: s, nume: s, um: s, cantitate: nr, odata: b, calcul: s, sigur: b,
    piese: l(o({ nume: s, latime: nr, inaltime: nr, bucati: nr, rotire: b })), margine: nr, distanta: nr, web: o({ pret: nr, moneda: { type: 'string', enum: ['RON', 'EUR'] }, adresa: s }),
  })) })),
});
export type PlanColi = Incadrare & { latime: number; inaltime: number; rezerva: number; numePiese: string[] };
export type RandPropus = { sectiune: EstimateSection; catalog: string; nume: string; format: string; um: string; cantitate: number | null; pret: number | null; moneda: 'RON' | 'EUR'; sursaPret: 'magazie' | 'web' | 'lipsa'; adresa: string; odata: boolean; calcul: string; sigur: boolean; plan: PlanColi | null; atentie: string[] };
export type ArticolPropus = { articol: string; produs: string; nume: string; um: string; cantitate: number; descriere: string; randuri: RandPropus[] };
export type Propunere = { raspuns: string; intrebari: string[]; ipoteze: string[]; reguli: { text: string; aplicata: boolean | null; cum: string }[]; articole: ArticolPropus[] };
type Context = { nomenclator: Nomenclator; reguli: QuickQuoteRules; articole: { cod: string; id: string }[]; surse: string[] };

const indice = <T,>(cod: string, litera: string, din: T[]) => { const m = cod.match(/^([a-z])(\d{1,6})$/i); return m && m[1].toLowerCase() === litera ? din[Number(m[2]) - 1] : undefined; };
/** Modelele mici scriu uneori cantitatea și la unitate; un număr nu e unitate de măsură. */
export const unitate = (v: unknown) => { const t = scurt(v, 30); return /\p{L}/u.test(t) ? t : ''; };
const BUCATI = /^(buc|bucăți|bucati|coli|coală|coala|set|rol|rolă)\.?$/i, MP = /^(mp|m²|m2)$/i;
export const cuRezerva = (q: number, procent: number, um: string) => { const x = q * (1 + procent / 100); return BUCATI.test(um) ? Math.ceil(x - 1e-9) : rotund(x); };
const curata = (u: string) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? `${x.hostname.replace(/^www\./, '')}${x.pathname.replace(/\/$/, '')}` : ''; } catch { return ''; } };

function rand(v: unknown, lot: number, c: Context): RandPropus | null {
  const d = obiect(v), sectiune = (['materiale', 'procese', 'ambalare'] as const).find(x => x === d.sectiune) || 'materiale', nomen = c.nomenclator, procent = c.reguli.marginEnabled && sectiune !== 'procese' ? c.reguli.marginPercent : 0, atentie: string[] = [];
  const r: RandPropus = { sectiune, catalog: '', nume: scurt(d.nume), format: '', um: unitate(d.um) || (sectiune === 'procese' ? 'op' : 'buc'), cantitate: poz(d.cantitate) || null, pret: null, moneda: 'EUR', sursaPret: 'lipsa', adresa: '', odata: d.odata === true, calcul: scurt(d.calcul, 1000), sigur: d.sigur === true, plan: null, atentie };
  const ref = scurt(d.ref, 20); let material: CatalogMaterial | undefined, format: CatalogFormat | undefined;
  if (sectiune === 'procese') { const p = indice(ref, 'p', nomen.processes); if (p) { Object.assign(r, { catalog: p.id, nume: p.nume, um: p.um || 'op' }); if (p.pret_implicit && p.pret_implicit > 0) Object.assign(r, { pret: p.pret_implicit, moneda: p.moneda || nomen.processCurrency || 'RON', sursaPret: 'magazie' }); } else if (ref) atentie.push('Procesul indicat nu există în lista firmei.'); }
  else if (!c.reguli.ignoreWarehouse) {
    material = indice(ref, 'm', nomen.materials); if (!material && ref) atentie.push('Materialul indicat nu există în Magazie.');
    // Denumirea exactă din Magazie se leagă și când asistentul a uitat codul.
    material ||= nomen.materials.find(m => catalogName(m.nume) === catalogName(r.nume));
    if (material) {
      const cod = scurt(d.format, 20); Object.assign(r, { catalog: material.id, nume: material.nume }); format = cod ? indice(cod, 'f', nomen.formats) : undefined;
      if (cod && (!format || !formatsFor(material, nomen.formats).some(f => f.id === format!.id))) { atentie.push('Formatul propus nu este legat de acest material; cantitatea este în unitatea de bază.'); format = undefined; if (!lista(d.piese).length) r.cantitate = null; }
      if (format) { r.format = format.nume; r.um = 'buc'; } else r.um = material.unitate_masura || 'buc';
      const propriu = poz(format?.pret_unitar), baza = poz(material.pret_unitar), factor = format ? poz(format.factor_conversie) : 1, pret = propriu || (factor ? baza * factor : 0);
      if (!c.reguli.noMaterialPrices && pret) Object.assign(r, { pret: rotund(pret), moneda: (propriu && format?.moneda) || material.moneda || 'EUR', sursaPret: 'magazie' });
    }
  }
  if (!r.nume) return null;
  const piese = sectiune === 'procese' ? [] : lista(d.piese).slice(0, 60).map(obiect).map(p => ({ nume: scurt(p.nume, 80), latime: poz(p.latime, 1e5), inaltime: poz(p.inaltime, 1e5), bucati: Math.round(poz(p.bucati, 1e5)), rotire: p.rotire === true })).filter(p => p.latime && p.inaltime && p.bucati);
  if (piese.length) {
    const ori = r.odata ? 1 : lot, coala = format && parseSheetSize(format.nume), toate = piese.map(p => ({ ...p, bucati: Math.ceil(p.bucati * ori * (1 + procent / 100) - 1e-9) }));
    if (coala) {
      const margine = poz(d.margine, 1000), distanta = poz(d.distanta, 1000);
      try { const x = incadreaza(toate, { latime: coala.sheetWidth, inaltime: coala.sheetHeight, margine, distanta }); r.cantitate = x.coli; r.plan = { ...x, planuri: x.planuri.slice(0, 6).map(p => ({ ...p, locuri: p.locuri.slice(0, 1500) })), latime: coala.sheetWidth, inaltime: coala.sheetHeight, rezerva: procent, numePiese: piese.map(p => p.nume || `${p.latime} × ${p.inaltime}`) }; }
      catch (e) { r.cantitate = null; atentie.push(e instanceof Error ? e.message : 'Încadrarea nu a putut fi calculată.'); }
    } else if (MP.test(r.um)) r.cantitate = rotund(toate.reduce((t, p) => t + p.bucati * p.latime * p.inaltime, 0) / 1e6);
    else if (r.cantitate && procent) r.cantitate = cuRezerva(r.cantitate, procent, r.um);
  } else if (r.cantitate && procent) r.cantitate = cuRezerva(r.cantitate, procent, r.um);
  if (r.cantitate !== null) r.cantitate = rotund(r.cantitate) || r.cantitate;
  const web = obiect(d.web), adresa = scurt(web.adresa, 1000), pretWeb = poz(web.pret);
  if (r.pret === null && pretWeb && adresa && !(c.reguli.noMaterialPrices && sectiune !== 'procese')) {
    if (curata(adresa) && c.surse.some(x => curata(x) === curata(adresa))) { Object.assign(r, { pret: rotund(pretWeb), moneda: web.moneda === 'EUR' ? 'EUR' : 'RON', sursaPret: 'web', adresa }); atentie.push('Preț de pe internet: verifică unitatea, TVA-ul și transportul.'); }
    else atentie.push('Asistentul a dat un preț fără sursă verificabilă; l-am lăsat necompletat.');
  }
  if (!r.catalog && !(c.reguli.ignoreWarehouse && sectiune !== 'procese')) atentie.push(sectiune === 'procese' ? 'Nu este în lista de procese.' : 'Nu este în Magazie.');
  if (r.cantitate === null) atentie.push('Fără cantitate.');
  return r;
}
/** Din răspunsul AI rămân alegerile; denumirile, prețurile și colile le pune aplicația, din datele firmei. */
export function citestePropunere(v: unknown, c: Context): Propunere {
  const d = obiect(v), active = reguliActive(c.reguli), spuse = lista(d.reguli).map(obiect);
  const articole = lista(d.articole).slice(0, 40).map(obiect).flatMap((a): ArticolPropus[] => {
    const cantitate = poz(a.cantitate) || 1, produs = c.nomenclator.produse.length ? indice(scurt(a.produs, 20), 's', c.nomenclator.produse) : undefined, nume = scurt(a.nume, 180) || produs?.nume || '';
    const randuri = produs ? [] : lista(a.randuri).slice(0, 150).flatMap(r => rand(r, cantitate, c) || []);
    return nume && (produs || randuri.length || scurt(a.descriere)) ? [{ articol: c.articole.find(x => x.cod === scurt(a.articol, 20))?.id || '', produs: produs?.id || '', nume, um: produs?.um || unitate(a.um) || 'buc', cantitate, descriere: scurt(a.descriere, 6000), randuri }] : [];
  });
  return { raspuns: scurt(d.raspuns, 12000), intrebari: lista(d.intrebari).map(x => scurt(x, 600)).filter(Boolean).slice(0, 20), ipoteze: lista(d.ipoteze).map(x => scurt(x, 600)).filter(Boolean).slice(0, 30), articole,
    reguli: active.map(r => { const x = spuse.find(y => scurt(y.cod, 10).toUpperCase() === r.cod); return { text: r.text, aplicata: x ? x.aplicata === true : null, cum: x ? scurt(x.cum, 600) : '' }; }) };
}
const TIP = { materiale: 'material', procese: 'proces', ambalare: 'ambalare' } as const;
/** Rândurile aprobate, exact în forma din Estimare și materiale. */
export function randuriEstimare(r: RandPropus[], idNou: () => string): Record<EstimateSection, MaterialEstimare[]> {
  const x: Record<EstimateSection, MaterialEstimare[]> = { materiale: [], procese: [], ambalare: [] };
  for (const y of r) x[y.sectiune].push({ id: idNou(), tip: TIP[y.sectiune], nume: y.nume, format: y.format, cantitate_necesara: y.cantitate, um: y.um, pret_unitar: y.pret, moneda: y.moneda, total_cost: y.pret === null || y.cantitate === null ? null : y.pret * y.cantitate, ...(y.odata ? { fixed: true } : {}), ...(y.adresa ? { link_achizitie: [y.adresa] } : {}) });
  return x;
}
/** Totalul pe fiecare monedă al rândurilor care au și cantitate, și preț; `lipsa` spune câte nu au. */
export function totalPropus(r: Pick<RandPropus, 'cantitate' | 'pret' | 'moneda'>[]) {
  const t = { EUR: 0, RON: 0, lipsa: 0 }; for (const x of r) if (x.cantitate === null || x.pret === null) t.lipsa++; else t[x.moneda] += x.cantitate * x.pret;
  return t;
}
