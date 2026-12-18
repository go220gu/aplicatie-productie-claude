import pb from "@/lib/pocketbase";
import { formatAprovPret, type AprovMoneda } from "@/lib/aprovizionareExtras";
import {
  formatNamesMatch,
  inferFactorFromFormatName,
  normalizeFormatName,
  type FormatLike,
} from "@/lib/magazieFormate";

type MaterialRecord = {
  id: string;
  nume?: string;
  unitate_masura?: string;
  moneda?: string;
  formate_suportate?: string[];
  expand?: { formate_suportate?: FormatLike[] };
};

/** Preț pe UM de bază (fără format sau format = UM). */
export function isPriceOnBaseUnit(formatNume: string, unitateMasura: string): boolean {
  const f = normalizeFormatName(formatNume);
  if (!f || f === "-") return true;
  const um = normalizeFormatName(unitateMasura || "buc");
  if (f === um) return true;
  const perUnitLabels = ["buc", "bucata", "bucată", "mp", "m2", "ml", "m", "rola", "rolă", "kg", "l"];
  if (perUnitLabels.includes(f) && f === um) return true;
  return false;
}

async function loadMaterialByName(nume: string): Promise<MaterialRecord | null> {
  const needle = nume.trim().toLowerCase();
  const list = (await pb.collection("materiale").getFullList({
    expand: "formate_suportate",
  })) as MaterialRecord[];
  return list.find((m) => String(m.nume || "").trim().toLowerCase() === needle) || null;
}

async function loadStockFormats(materialId: string): Promise<FormatLike[]> {
  return (await pb.collection("formate").getFullList({
    filter: `material_id="${materialId}"`,
  })) as FormatLike[];
}

async function resolveFactorForFormat(
  formatNume: string,
  unitateMasura: string,
  materialId: string,
  stockFormats: FormatLike[],
  template?: FormatLike | null
): Promise<number> {
  const stock = stockFormats.find((f) => formatNamesMatch(f.nume || "", formatNume));
  if (stock?.factor_conversie && stock.factor_conversie > 0) return stock.factor_conversie;

  if (template?.factor_conversie && template.factor_conversie > 0) return template.factor_conversie;

  try {
    const all = (await pb.collection("formate").getFullList()) as FormatLike[];
    const sameName = all.find((f) => formatNamesMatch(f.nume || "", formatNume));
    if (sameName?.factor_conversie && sameName.factor_conversie > 0) return sameName.factor_conversie;
  } catch {
    /* ignore */
  }

  return inferFactorFromFormatName(formatNume, unitateMasura);
}

function findTemplateFormat(mat: MaterialRecord, formatLabel: string): FormatLike | null {
  const templates = mat.expand?.formate_suportate || [];
  return templates.find((f) => formatNamesMatch(f.nume || "", formatLabel)) || null;
}

async function verifyFormatPrice(
  formatId: string,
  expectedPret: number,
  moneda: AprovMoneda
): Promise<void> {
  const saved = (await pb.collection("formate").getOne(formatId)) as FormatLike;
  const savedPret = Number(saved.pret_unitar);
  if (!Number.isFinite(savedPret) || Math.abs(savedPret - expectedPret) > 0.01) {
    throw new Error(
      "Prețul nu s-a salvat pe format. Verifică în PocketBase că colecția formate are câmpurile pret_unitar (Number) și moneda (Text), cu permisiuni de scriere pentru utilizatorii tăi."
    );
  }
  if (saved.moneda && saved.moneda !== moneda) {
    /* moneda diferită e acceptabilă dacă PB a normalizat */
  }
}

async function upsertFormatPrice(
  mat: MaterialRecord,
  formatNume: string,
  pret: number,
  moneda: AprovMoneda,
  unitateMasura: string
): Promise<{ formatId: string; created: boolean; displayName: string }> {
  const label = String(formatNume || "").trim();
  const stockFormats = await loadStockFormats(mat.id);
  const template = findTemplateFormat(mat, label);

  let fmt = stockFormats.find((f) => formatNamesMatch(f.nume || "", label));

  // Format șablon deja legat direct de acest material
  if (!fmt && template?.material_id === mat.id) {
    fmt = template;
  }

  const pricePayload: Record<string, unknown> = {
    pret_unitar: Math.round(pret * 100) / 100,
    moneda,
  };

  const displayName = fmt?.nume || template?.nume || label;

  if (fmt?.id) {
    await pb.collection("formate").update(fmt.id, pricePayload);
    await verifyFormatPrice(fmt.id, pret, moneda);
    return { formatId: fmt.id, created: false, displayName };
  }

  const factor = await resolveFactorForFormat(label, unitateMasura, mat.id, stockFormats, template);
  const createData: Record<string, unknown> = {
    nume: displayName,
    material_id: mat.id,
    factor_conversie: factor,
    stoc: 0,
    ...pricePayload,
  };

  const created = await pb.collection("formate").create(createData);
  await verifyFormatPrice(created.id, pret, moneda);
  return { formatId: created.id, created: true, displayName };
}

/** Transfer preț din aprovizionare → magazie (pe format sau UM de bază). */
export async function transferPretToMagazie(
  materialNume: string,
  formatNume: string,
  pretUnitate: number,
  moneda: AprovMoneda
): Promise<{ ok: boolean; message: string }> {
  const nume = String(materialNume || "").trim();
  if (!nume) return { ok: false, message: "Completează denumirea materialului." };
  const pret = Number(pretUnitate);
  if (!Number.isFinite(pret) || pret <= 0) {
    return { ok: false, message: "Introdu un preț valid (mai mare decât 0)." };
  }

  const mat = await loadMaterialByName(nume);
  if (!mat) {
    return {
      ok: false,
      message: "Materialul nu există în magazie. Adaugă-l mai întâi cu butonul + din tabel.",
    };
  }

  const um = mat.unitate_masura || "buc";
  const formatLabel = String(formatNume || "").trim();

  if (isPriceOnBaseUnit(formatLabel, um)) {
    await pb.collection("materiale").update(mat.id, {
      pret_unitar: Math.round(pret * 100) / 100,
      moneda,
    });
    return {
      ok: true,
      message: `Preț ${formatAprovPret(pret, moneda)}/${um} salvat în magazie pentru „${nume}".`,
    };
  }

  const { created, displayName } = await upsertFormatPrice(mat, formatLabel, pret, moneda, um);

  await pb.collection("materiale").update(mat.id, { moneda }).catch(() => {});

  return {
    ok: true,
    message: created
      ? `Format „${displayName}" creat și preț ${formatAprovPret(pret, moneda)}/${displayName} salvat în magazie.`
      : `Preț ${formatAprovPret(pret, moneda)}/${displayName} actualizat în magazie.`,
  };
}
