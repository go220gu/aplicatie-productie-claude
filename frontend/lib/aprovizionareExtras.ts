import pb from "@/lib/pocketbase";

export type AprovMoneda = "EUR" | "RON";

export type AprovizionareExtra = {
  observatii_comanda?: string;
  /** @deprecated — folosește screenshots; păstrat pentru citire date vechi */
  screenshot?: string;
  /** Data URL-uri (JPEG comprimat) — una sau mai multe imagini referință */
  screenshots?: string[];
  show_preturi?: boolean;
  /** Monedă pentru coloanele de preț; implicit EUR */
  moneda_preturi?: AprovMoneda;
};

function isDataImageUrl(s: unknown): s is string {
  return typeof s === "string" && s.startsWith("data:image/");
}

export function parseAprovScreenshots(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") return [];
  const o = raw as Record<string, unknown>;
  const list: string[] = [];
  if (Array.isArray(o.screenshots)) {
    for (const s of o.screenshots) {
      if (isDataImageUrl(s)) list.push(s);
    }
  }
  if (list.length === 0 && isDataImageUrl(o.screenshot)) {
    list.push(o.screenshot);
  }
  return list;
}

export function getAprovScreenshots(extra?: AprovizionareExtra | null): string[] {
  if (!extra) return [];
  if (extra.screenshots?.length) return extra.screenshots;
  if (extra.screenshot) return [extra.screenshot];
  return [];
}

export function parseMonedaPreturi(raw: unknown): AprovMoneda {
  return raw === "RON" ? "RON" : "EUR";
}

export function parseAprovizionareExtra(raw: unknown): AprovizionareExtra {
  if (!raw || typeof raw !== "object") return { moneda_preturi: "EUR" };
  const o = raw as Record<string, unknown>;
  const screenshots = parseAprovScreenshots(o);
  return {
    screenshots: screenshots.length ? screenshots : undefined,
    screenshot: screenshots[0],
    show_preturi: o.show_preturi === true,
    moneda_preturi: parseMonedaPreturi(o.moneda_preturi),
    ...(typeof o.observatii_comanda === 'string' ? { observatii_comanda: o.observatii_comanda } : {}),
  };
}

const pendingExtraSaves = new Map<string, Promise<unknown>>();
export function saveAprovizionareExtra(comandaId: string, patch: Partial<AprovizionareExtra>): Promise<AprovizionareExtra> {
  const snapshot = structuredClone(patch);
  const previous = pendingExtraSaves.get(comandaId) || Promise.resolve();
  const result = previous.catch(() => {}).then(() => writeAprovizionareExtra(comandaId, snapshot));
  pendingExtraSaves.set(comandaId, result);
  const cleanup = () => { if (pendingExtraSaves.get(comandaId) === result) pendingExtraSaves.delete(comandaId); };
  void result.then(cleanup, cleanup);
  return result;
}

async function writeAprovizionareExtra(
  comandaId: string,
  patch: Partial<AprovizionareExtra>
): Promise<AprovizionareExtra> {
  const rec = await pb.collection("comenzi").getOne(comandaId, { fields: "aprovizionare_extra", requestKey: null });
  const current = parseAprovizionareExtra(rec.aprovizionare_extra);
  const next: AprovizionareExtra = { ...current, ...patch };

  if (patch.screenshots !== undefined) {
    const filtered = (patch.screenshots || []).filter(isDataImageUrl);
    if (filtered.length) next.screenshots = filtered;
    else delete next.screenshots;
    delete next.screenshot;
  } else if (patch.screenshot !== undefined) {
    if (isDataImageUrl(patch.screenshot)) next.screenshots = [patch.screenshot];
    else delete next.screenshots;
    delete next.screenshot;
  }

  if (!next.screenshots?.length) {
    delete next.screenshots;
    delete next.screenshot;
  } else {
    next.screenshot = next.screenshots[0];
  }

  const payload: Record<string, unknown> = { ...next };
  delete payload.screenshot;

  await pb.collection("comenzi").update(comandaId, { aprovizionare_extra: payload }, { requestKey: null }).catch(async (err) => {
    console.warn("aprovizionare_extra update failed, retry without field merge", err);
    throw err;
  });
  return next;
}

/** Comprimă imagine din clipboard pentru stocare în JSON. */
export async function compressImageFile(file: File, maxWidth = 1200, quality = 0.72): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponibil");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}

export function aprovRowPretTotal(row: { cantitate?: number; pret_unitate?: number }): number {
  const qty = Number(row.cantitate) || 0;
  const pu = Number(row.pret_unitate) || 0;
  return Math.round(qty * pu * 100) / 100;
}

export function aprovGrandTotal(rows: { cantitate?: number; pret_unitate?: number }[]): number {
  return Math.round(rows.reduce((s, r) => s + aprovRowPretTotal(r), 0) * 100) / 100;
}

export function formatPretLei(n: number): string {
  if (!Number.isFinite(n)) return "-";
  return n.toLocaleString("ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatAprovPret(n: number, moneda: AprovMoneda = "EUR"): string {
  return `${formatPretLei(n)} ${moneda}`;
}

export { transferPretToMagazie } from "@/lib/transferAprovPriceToMagazie";
