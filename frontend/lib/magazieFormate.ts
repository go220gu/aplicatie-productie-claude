/** Normalizare nume format pentru potrivire (2050×3050 = 2050x3050 = 2050 x 3050 mm). */
export function normalizeFormatName(s: string): string {
  return String(s || "")
    .trim()
    .toLowerCase()
    .replace(/×/g, "x")
    .replace(/\s+/g, "")
    .replace(/mm$/i, "");
}

export function formatNamesMatch(a: string, b: string): boolean {
  return normalizeFormatName(a) === normalizeFormatName(b);
}

export function isAreaUnit(um: string): boolean {
  const u = String(um || "")
    .trim()
    .toLowerCase()
    .replace("²", "2");
  return u === "mp" || u === "m2";
}

export function normalizeUnitLabel(um: string): string {
  const u = String(um || "buc").trim();
  if (u.toLowerCase() === "m2") return "mp";
  return u;
}

function parseDimensionsToSquareMeters(nume: string): number | null {
  const cleaned = String(nume || "")
    .replace(/×/g, "x")
    .replace(/\s/g, "");
  const m = cleaned.match(/(\d+(?:[.,]\d+)?)[x×](\d+(?:[.,]\d+)?)/i);
  if (!m) return null;
  let w = parseFloat(m[1].replace(",", "."));
  let h = parseFloat(m[2].replace(",", "."));
  if (!(w > 0 && h > 0)) return null;
  if (w >= 20 && h >= 20) {
    w /= 1000;
    h /= 1000;
  }
  return Math.round(w * h * 10000) / 10000;
}

/** Factor conversie format → UM material (ex. placă 2050×3050 → mp). */
export function inferFactorFromFormatName(formatNume: string, unitateMasura: string): number {
  const dimMp = parseDimensionsToSquareMeters(formatNume);
  if (dimMp != null && isAreaUnit(unitateMasura)) return dimMp;

  const f = normalizeFormatName(formatNume);
  if (["buc", "bucata", "bucată", "rola", "rolă", "set"].includes(f)) return 1;
  const um = normalizeFormatName(unitateMasura);
  if (um === "ml" || um === "m" || um === "buc") return 1;

  return 1;
}

export type FormatLike = {
  id: string;
  nume?: string;
  factor_conversie?: number;
  stoc?: number;
  pret_unitar?: number;
  moneda?: string;
  material_id?: string;
};

export type MaterialStockSummary = {
  um: string;
  vrac: number;
  fromFormats: number;
  total: number;
  formatsInCatalog: number;
  formatsInStock: number;
};

export function computeMaterialStock(material: {
  unitate_masura?: string;
  stoc_curent?: number;
  expand?: { formate_via_material_id?: FormatLike[] };
}): MaterialStockSummary {
  const um = normalizeUnitLabel(material.unitate_masura || "buc");
  const stockFormate = material.expand?.formate_via_material_id || [];
  const fromFormats = stockFormate.reduce(
    (acc, f) => acc + (Number(f.stoc) || 0) * (Number(f.factor_conversie) || 1),
    0
  );
  const vrac = Number(material.stoc_curent) || 0;
  return {
    um,
    vrac,
    fromFormats,
    total: vrac + fromFormats,
    formatsInCatalog: 0,
    formatsInStock: stockFormate.filter((f) => (Number(f.stoc) || 0) > 0).length,
  };
}

/** Formate afișate în magazie: șabloane suportate + stoc pe material (fără duplicate). */
export function mergeFormateForMaterial(
  stockFormate: FormatLike[] | undefined,
  templateFormate: FormatLike[] | undefined
): FormatLike[] {
  const byKey = new Map<string, FormatLike>();

  for (const t of templateFormate || []) {
    const key = normalizeFormatName(t.nume || "");
    if (!key) continue;
    byKey.set(key, { ...t });
  }

  for (const f of stockFormate || []) {
    const key = normalizeFormatName(f.nume || "");
    if (!key) continue;
    const prev = byKey.get(key);
    byKey.set(key, prev ? { ...prev, ...f, nume: f.nume || prev.nume } : { ...f });
  }

  return Array.from(byKey.values()).sort((a, b) =>
    String(a.nume || "").localeCompare(String(b.nume || ""), "ro")
  );
}

/** UM afișată la conversie (ex. placă 2050×3050 → mp chiar dacă materialul e greșit pe buc). */
export function getFormatConversionUm(
  formatNume: string,
  factor: number,
  materialUm: string
): string {
  const dimMp = parseDimensionsToSquareMeters(formatNume);
  if (dimMp != null && Math.abs(dimMp - (Number(factor) || 0)) < 0.08) return "mp";
  return normalizeUnitLabel(materialUm);
}

/** Etichetă unitate stoc format (plăci, role, buc...). */
export function getFormatStockUnitLabel(formatNume: string): string {
  if (/^rol/i.test(formatNume.trim())) return "role";
  if (parseDimensionsToSquareMeters(formatNume) != null) return "plăci";
  const f = normalizeFormatName(formatNume);
  if (f.includes("rola") || f === "rolă") return "role";
  if (f === "buc" || f === "bucata" || f === "bucată") return "buc";
  return "buc";
}

export function describeFormatFactor(formatNume: string, factor: number, materialUm: string): string {
  const f = Number(factor) || 1;
  const convUm = getFormatConversionUm(formatNume, f, materialUm);
  const stockUnit = getFormatStockUnitLabel(formatNume);
  if (stockUnit === "plăci") return `1 placă = ${f} ${convUm}`;
  if (stockUnit === "role") return `1 rolă = ${f} ${convUm}`;
  return `1 buc = ${f} ${convUm}`;
}

export function describeFormatStockLine(
  stoc: number,
  formatNume: string,
  factor: number,
  materialUm: string
): string {
  const n = Number(stoc) || 0;
  const unit = getFormatStockUnitLabel(formatNume);
  const convUm = getFormatConversionUm(formatNume, factor, materialUm);
  const eq = n * (Number(factor) || 1);
  if (n === 0) return `0 ${unit}`;
  return `${n} ${unit} · ${eq.toFixed(2)} ${convUm}`;
}

export function describeFormatPriceUnit(formatNume: string): string {
  const stockUnit = getFormatStockUnitLabel(formatNume);
  if (stockUnit === "plăci") return "placă";
  if (stockUnit === "role") return "rolă";
  return "buc";
}

/** Etichetă preț material: UM de bază sau preț(uri) pe format(e). */
export function getMaterialPriceLabel(
  material: {
    pret_unitar?: number;
    moneda?: string;
    unitate_masura?: string;
    expand?: {
      formate_via_material_id?: FormatLike[];
      formate_suportate?: FormatLike[];
    };
  }
): string {
  const um = normalizeUnitLabel(material.unitate_masura || "buc");
  const moneda = material.moneda || "EUR";
  if (material.pret_unitar != null && material.pret_unitar !== 0) {
    return `${material.pret_unitar} ${moneda}/${um}`;
  }

  const formate = mergeFormateForMaterial(
    material.expand?.formate_via_material_id,
    material.expand?.formate_suportate
  );
  const cuPret = formate.filter((f) => f.pret_unitar != null && Number(f.pret_unitar) > 0);
  if (cuPret.length === 1) {
    const f = cuPret[0];
    return `${f.pret_unitar} ${f.moneda || moneda}/${f.nume}`;
  }
  if (cuPret.length > 1) {
    return `${cuPret.length} formate cu preț`;
  }
  return "N/A";
}
