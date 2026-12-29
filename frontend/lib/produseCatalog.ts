import type { EstimateSection, MaterialEstimare } from './estimateTypes';
import { type ConsumptionRow, type Currency, type ProductData } from './standardProducts';

/** Puntea dintre produsele standardizate și „Estimare și materiale”: același tabel, aceleași rânduri. */
export const SECTIUNI: readonly EstimateSection[] = ['materiale', 'procese', 'ambalare'];
export const LIMITA_PRODUSE = 30;
const TIP = { materiale: 'material', procese: 'proces', ambalare: 'ambalare' } as const;
const patru = (n: number) => Math.round((n + Number.EPSILON) * 1e4) / 1e4;
const numar = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v : null;
type Sectiuni = Record<EstimateSection, MaterialEstimare[]>;

/** Rândurile produsului pentru cantitatea cerută. Cele bifate „O dată pe lot” nu se înmulțesc. */
export function consumPentru(produs: Pick<ProductData, 'consumption' | 'baseQuantity'>, cantitate = produs.baseQuantity): Sectiuni {
  const ori = cantitate / produs.baseQuantity; if (!Number.isFinite(ori) || ori <= 0) throw new Error('Cantitatea trebuie să fie mai mare decât zero.');
  const rezultat: Sectiuni = { materiale: [], procese: [], ambalare: [] };
  for (const r of produs.consumption) {
    // Cantitățile foarte mici nu se rotunjesc la zero.
    const pret = numar(r.price), q = numar(r.quantity), brut = q === null ? null : r.fixed ? q : q * ori, total = brut === null ? null : r.fixed || ori === 1 ? brut : patru(brut) || brut;
    rezultat[r.kind]?.push({ id: r.id, tip: TIP[r.kind], nume: r.name, format: r.format || '', cantitate_necesara: total, um: r.unit, pret_unitar: pret, moneda: r.currency, total_cost: total === null || pret === null ? null : total * pret, ...(r.fixed ? { fixed: true } : {}), ...(r.links?.length ? { link_achizitie: [...r.links] } : {}) });
  }
  return rezultat;
}
/** Înapoi din tabel în produs. Rândurile goale se lasă deoparte; valorile lipsă ajung NaN și sunt cerute la salvare. */
export function consumDinTabel(s: Partial<Sectiuni>): ConsumptionRow[] {
  return SECTIUNI.flatMap(kind => (s[kind] || []).filter(r => r.nume?.trim()).map(r => ({ id: r.id, kind, name: r.nume.trim(), format: r.format || '', unit: r.um || (kind === 'procese' ? 'op' : 'buc'), quantity: numar(r.cantitate_necesara) ?? NaN, price: numar(r.pret_unitar) ?? NaN, currency: r.moneda === 'RON' ? 'RON' as const : 'EUR' as const, fixed: !!r.fixed, ...(r.link_achizitie?.length ? { links: r.link_achizitie } : {}) })));
}
/** Articolul și varianta „Standard” pentru fișa unei cereri sau a unei comenzi. Produsul din catalog nu se modifică. */
export function estimareDinProdus(produs: ProductData, cantitate: number, curs: number) {
  const s = consumPentru(produs, cantitate);
  return {
    articol: { nume: produs.name, tiraj: cantitate, descriere: produs.description || '' },
    estimare: {
      nume_varianta: 'Standard', selectata: true, descriere_tehnica: produs.description || '', json_materiale: s.materiale, json_procese: s.procese, json_ambalare: s.ambalare,
      setari_financiare: { curs: curs > 0 ? curs : produs.exchangeRate, marja: produs.markup, tva: false, tiraj: cantitate },
      formula_config: { ...formulaAdaos(produs.markup, produs.currency), catalog: { adaos: produs.markup, um: produs.unit } },
    },
  };
}
/** Formula din „Prețuri și ofertă”: (materiale + procese + ambalare) × multiplicator. */
export function formulaAdaos(adaos: number, currency: Currency) {
  const v = (label: string, raw_key: EstimateSection, color: string) => ({ type: 'var' as const, label, raw_key, value: 0, color }), op = (x: string) => ({ type: 'op' as const, label: x, value: x });
  const parti = [op('('), v('Materiale', 'materiale', 'bg-blue-100 text-blue-800 border-blue-200'), op('+'), v('Procese', 'procese', 'bg-orange-100 text-orange-800 border-orange-200'), op('+'), v('Ambalare', 'ambalare', 'bg-slate-100 text-slate-700 border-slate-200'), op(')'), op('*'), { type: 'num' as const, label: 'Multiplicator', value: 1, color: 'bg-purple-100 text-purple-800' }];
  return { formula: parti.map((p, i) => ({ id: `c${i}`, ...p })), multiplicator: Math.round((1 + adaos / 100) * 1e6) / 1e6, rebate: 0, customPills: [], currency, vat: false };
}
/** Un articol deja calculat devine produs nou, cu cantitatea de calcul ca lot de referință. */
export function produsDinEstimare(e: { nume: string; tiraj?: number; curs?: number; descriere?: string; adaos?: number; um?: string; moneda: Currency; sectiuni: Partial<Sectiuni> }): ProductData {
  return { name: e.nume.trim().slice(0, 180), code: '', category: '', description: (e.descriere || '').slice(0, 6000), unit: e.um || 'buc', baseQuantity: e.tiraj && e.tiraj > 0 ? e.tiraj : 1, exchangeRate: e.curs && e.curs > 0 ? e.curs : 0, markup: e.adaos ?? 30, currency: e.moneda, consumption: consumDinTabel(e.sectiuni) };
}
