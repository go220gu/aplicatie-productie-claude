import type { EstimateRecord, FormulaConfig, OfferConfig, PriceGridRow } from './estimateTypes';

export function offerRowPrice(row: PriceGridRow, total: number, tiraj: number | undefined, config: OfferConfig, rate: number) {
    const unitCost = total / (tiraj || 1);
    const qty = row.isSample || row.id === 'base_unit' ? 1 : row.qty;
    const price = unitCost * qty * (1 + row.adjustmentPercent / 100);
    const finalRate = (config.currency === 'RON' ? rate : 1) * (config.includeVAT ? 1 + (config.vatRate ?? 19) / 100 : 1);
    return price * finalRate;
}

// Older estimates store the same fields as JSON text instead of PocketBase JSON.
export function normalizeGrid(value: EstimateRecord['price_grid'] | null): PriceGridRow[] {
    if (typeof value === 'string') {
        try { value = JSON.parse(value); } catch { return []; }
    }
    if (Array.isArray(value)) return value;
    return value && typeof value === 'object' && Array.isArray(value.rows) ? value.rows : [];
}

export function normalizeFormulaConfig(value: EstimateRecord['formula_config'] | null): FormulaConfig {
    if (typeof value === 'string') {
        try { value = JSON.parse(value); } catch { return {}; }
    }
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}
