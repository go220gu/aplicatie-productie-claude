import type { RecordModel } from 'pocketbase';

export type EstimateSection = 'materiale' | 'procese' | 'ambalare';
export type EstimateClient = {
    client?: string;
    nume: string; cui?: string; telefon?: string; email?: string; adresa?: string; mentiuni?: string;
};
export type CatalogFields = {
    id: string;
    nume: string;
    moneda?: 'EUR' | 'RON';
    pret_unitar?: number;
    pret_implicit?: number;
    unitate_masura?: string;
    um?: string;
};
export type StockFormat = CatalogFields & { material_id?: string; factor_conversie?: number };
export type StockMaterial = CatalogFields & {
    moneda: 'EUR' | 'RON';
    expand?: { formate_suportate?: StockFormat[] };
};
export type ProcessDefinition = CatalogFields & { moneda: 'EUR' | 'RON' };

export type MaterialEstimare = {
    id: string;
    tip: 'material' | 'proces' | 'ambalare';
    nume: string;
    format?: string;
    cantitate_necesara: number | null;
    um: string;
    pret_unitar: number | null;
    pret_magazie?: number;
    moneda: 'RON' | 'EUR';
    total_cost: number | null;
    status_aprov?: 'necomandat' | 'comandat' | 'stoc';
    eta?: string;
    link_achizitie?: string[];
    /** Se consumă o singură dată pe lot, indiferent de cantitate. */
    fixed?: boolean;
};

export type EstimareData = {
    id?: string;
    articol_id?: string;
    nume_varianta: string;
    curs_folosit: number;
    descriere_tehnica?: string;
    imagine_referinta?: string | null;
    fisier_nou?: File | null;
    materiale: MaterialEstimare[];
    procese: MaterialEstimare[];
    ambalare: MaterialEstimare[];
    marja_globala: number;
    tva_inclus: boolean;
    tiraj_calcul: number;
    selectata?: boolean;
    detalii_livrare?: DeliveryData;
    price_grid?: PriceGridRow[];
    formula_config?: FormulaConfig;
};

export type ArticolData = {
    id: string;
    nume: string;
    tiraj: number;
    descriere: string;
    tiraj_calcul_activ?: number;
};

export type FormulaToken = { id: string; type: 'var'|'op'|'num'; label: string; value: string|number; color?: string; raw_key?: EstimateSection; };
export type DeliveryData = { hasSample: boolean; sampleDays: number; productionDays: number; isStaggered: boolean; firstDeliveryDays: number; notes: string; };
export type PriceGridRow = { id: string; qty: number; label: string; adjustmentPercent: number; finalPrice: number; isSample?: boolean; };

export type FormulaConfig = {
    formula?: FormulaToken[];
    multiplicator?: number;
    rebate?: number;
    customPills?: FormulaToken[];
    currency?: 'EUR' | 'RON';
    vat?: boolean;
    /** Pus la adăugarea din catalog: adaosul (%), unitatea și descrierea comercială ajung în ofertă. */
    catalog?: { adaos: number; um: string };
};

export type OfferConfig = { currency: 'EUR' | 'RON'; includeVAT: boolean; vatRate?: number; activePresetId?: string };
export type FormulaPart = Omit<FormulaToken, 'value' | 'id'> & { id?: string; value?: string | number };
export type FormulaPreset = { id: string; name: string; tokens: FormulaPart[] };
export type OfferCard = {
    id: string;
    artikkel_id: string;
    articol: string;
    versiune: string;
    tiraj_calcul: number;
    tiraj_dorit: number;
    descriere: string;
    img: string | null;
    cost_mat: number;
    cost_proc: number;
    cost_amb: number;
    detalii_livrare: DeliveryData | null;
    price_grid: PriceGridRow[];
    formula_config: FormulaConfig;
    formula_saved: FormulaConfig;
    saved_final_price: number;
    saved_currency: OfferConfig['currency'];
    snapshot_price_unit?: number;
    snapshot_price_total?: number;
    raw_data: Record<EstimateSection, MaterialEstimare[]>;
};

export type EstimateRecord = RecordModel & {
    articol_id: string;
    nume_varianta: string;
    descriere_tehnica?: string;
    imagine_referinta?: string;
    selectata?: boolean;
    setari_financiare?: { tiraj?: number; curs?: number; marja?: number; tva?: boolean };
    json_materiale?: MaterialEstimare[];
    json_procese?: MaterialEstimare[];
    json_ambalare?: MaterialEstimare[];
    detalii_livrare?: DeliveryData;
    price_grid?: PriceGridRow[] | { rows: PriceGridRow[] } | string;
    formula_config?: FormulaConfig | string;
};
