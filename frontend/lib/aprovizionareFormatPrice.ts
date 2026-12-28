import { isPriceOnBaseUnit } from "@/lib/transferAprovPriceToMagazie";
import {
  formatNamesMatch,
  mergeFormateForMaterial,
  type FormatLike,
} from "@/lib/magazieFormate";

import { pretFormat } from './magazie';
import type { StockFormat, StockMaterial } from './estimateTypes';

export type AprovMaterial = Omit<StockMaterial, 'moneda'> & { moneda?: string; cod_produs?: string };

export type AprovRowLike = {
  nume: string;
  format?: string;
  pret_unitate?: number;
};

export type AprovFormatOption = {
  id: string;
  label: string;
  extra?: {
    hasPretInDb?: boolean;
    pret_unitar?: number;
    moneda?: string;
  };
};

export type ResolvedAprovPrice = {
  pret: number;
  moneda: string;
};

function findMaterial(stocMateriale: AprovMaterial[], materialNume: string) {
  const needle = String(materialNume || "").trim().toLowerCase();
  if (!needle) return null;
  return (
    stocMateriale.find((m) => String(m.nume || "").trim().toLowerCase() === needle) || null
  );
}

function getMergedFormatsForMaterial(mat: AprovMaterial, stocFormate: StockFormat[]): FormatLike[] {
  const onMaterial = stocFormate.filter((f) => f.material_id === mat.id);
  const templates = mat.expand?.formate_suportate || [];
  return mergeFormateForMaterial(onMaterial, templates);
}

/** Opțiuni format pentru dropdown aprovizionare (cu flag preț în DB). */
export function buildFormatOptionsForAprov(
  materialNume: string,
  stocMateriale: AprovMaterial[],
  stocFormate: StockFormat[]
): AprovFormatOption[] {
  const m = findMaterial(stocMateriale, materialNume);
  if (!m) {
    return stocFormate.map((f) => ({
      id: f.id,
      label: f.nume,
      extra: formatExtra(f, undefined),
    }));
  }

  const merged = getMergedFormatsForMaterial(m, stocFormate);
  return merged.map((f) => ({
    id: f.id,
    label: f.nume || "",
    extra: formatExtra(f, m),
  }));
}

function formatExtra(f: FormatLike, material?: AprovMaterial) {
  const pret = pretFormat(material || {}, f);
  return { hasPretInDb: !!pret, pret_unitar: pret?.pret, moneda: pret?.moneda || f.moneda || material?.moneda || "EUR" };
}

/** Preț din magazie pentru material + format (sau UM de bază). */
export function resolveFormatPriceForAprov(
  materialNume: string,
  formatNume: string,
  stocMateriale: AprovMaterial[],
  stocFormate: StockFormat[]
): ResolvedAprovPrice | null {
  const m = findMaterial(stocMateriale, materialNume);
  if (!m) return null;

  const um = m.unitate_masura || "buc";
  const formatLabel = String(formatNume || "").trim();

  if (isPriceOnBaseUnit(formatLabel, um)) {
    const pret = Number(m.pret_unitar);
    if (Number.isFinite(pret) && pret > 0) {
      return { pret, moneda: m.moneda || "EUR" };
    }
    return null;
  }

  const merged = getMergedFormatsForMaterial(m, stocFormate);
  const fmt =
    merged.find((f) => formatNamesMatch(f.nume || "", formatLabel)) ||
    stocFormate.find((f) => formatNamesMatch(f.nume || "", formatLabel));

  if (fmt) {
    const pret = Number(fmt.pret_unitar);
    if (Number.isFinite(pret) && pret > 0) {
      return { pret, moneda: fmt.moneda || m.moneda || "EUR" };
    }
    // Fără preț propriu, formatul costă cât unitatea de bază × cantitatea din format; numai pentru formatele materialului.
    if (merged.includes(fmt)) { const calculat = pretFormat(m, fmt); if (calculat) return { pret: calculat.pret, moneda: calculat.moneda }; }
  }

  return null;
}

/** Completează pret_unitate din magazie (opțional doar unde lipsește). */
export function fillAprovPricesFromDb<T extends AprovRowLike>(
  rows: T[],
  stocMateriale: AprovMaterial[],
  stocFormate: StockFormat[],
  onlyEmpty = true
): T[] {
  return rows.map((row) => {
    if (onlyEmpty && row.pret_unitate != null && Number(row.pret_unitate) > 0) return row;
    const resolved = resolveFormatPriceForAprov(
      row.nume,
      row.format || "",
      stocMateriale,
      stocFormate
    );
    if (!resolved) return row;
    return { ...row, pret_unitate: resolved.pret };
  });
}

export function optionHasPretInDb(
  options: AprovFormatOption[],
  value: string
): boolean {
  const v = String(value || "").trim();
  if (!v) return false;
  return options.some(
    (o) => o.label === v && o.extra?.hasPretInDb === true
  );
}
