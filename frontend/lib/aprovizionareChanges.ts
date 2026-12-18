import pb from "@/lib/pocketbase";
import { sendFromRule } from "@/lib/notifications";
import {
  normalizeNecesarAprovizionare,
  type AprovRow,
} from "@/app/comenzi/[id]/estimari/TabAprovizionare";

const SEEN_KEY_PREFIX = "aprov_necesar_seen_v1_";

export type NecesarAprovizionareMeta = {
  /** ISO datetime */
  la: string;
  /** ID utilizator PocketBase */
  de: string;
  /** Nume afișat (snapshot la salvare) */
  nume: string;
};

export function parseNecesarAprovizionareMeta(raw: unknown): NecesarAprovizionareMeta | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  const la = String(m.la || "").trim();
  if (!la) return null;
  return {
    la,
    de: String(m.de || "").trim(),
    nume: String(m.nume || "").trim() || "Utilizator",
  };
}

export function buildNecesarAprovizionareMeta(user?: {
  id?: string;
  nume_complet?: string;
  name?: string;
  email?: string;
} | null): NecesarAprovizionareMeta {
  const u = user ?? (pb.authStore.model as any);
  return {
    la: new Date().toISOString(),
    de: String(u?.id || ""),
    nume: String(u?.nume_complet || u?.name || u?.email || "Utilizator").trim() || "Utilizator",
  };
}

function formatRelativeRo(date: Date): string {
  const now = Date.now();
  const diffMs = now - date.getTime();
  if (diffMs < 60_000) return "Acum";
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 60) return `Acum ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Acum ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `Acum ${diffD} zile`;
  return date.toLocaleString("ro-RO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Text scurt: „Acum 5 min · Ion Pop” */
export function formatNecesarModificat(meta: unknown): string | null {
  const parsed = parseNecesarAprovizionareMeta(meta);
  if (!parsed) return null;
  const date = new Date(parsed.la);
  if (Number.isNaN(date.getTime())) return null;
  return `${formatRelativeRo(date)} · ${parsed.nume}`;
}

/** Dată completă pentru tooltip */
export function formatNecesarModificatFull(meta: unknown): string | null {
  const parsed = parseNecesarAprovizionareMeta(meta);
  if (!parsed) return null;
  const date = new Date(parsed.la);
  if (Number.isNaN(date.getTime())) return null;
  const when = date.toLocaleString("ro-RO", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `Modificat ${when} de ${parsed.nume}`;
}

/** Amprentă stabilă a listei de materiale (ignoră id-uri volatile). */
export function fingerprintNecesar(raw: any): string {
  const rows = normalizeNecesarAprovizionare(raw) as AprovRow[];
  const payload = rows
    .filter((r) => String(r?.nume || "").trim())
    .map((r) => ({
      n: String(r.nume || "")
        .trim()
        .toLowerCase(),
      f: String(r.format || "")
        .trim()
        .toLowerCase(),
      c: Math.round((Number(r.cantitate) || 0) * 1000) / 1000,
      p: Math.round((Number(r.pret_unitate) || 0) * 100) / 100,
      s: r.status || "necomandat",
      e: String(r.eta || "").trim(),
      ...(String(r.cod_produs || '').trim() ? { code: String(r.cod_produs).trim() } : {}),
      ...(String(r.observatii || '').trim() ? { notes: String(r.observatii).trim() } : {}),
    }))
    .sort((a, b) => `${a.n}|${a.f}`.localeCompare(`${b.n}|${b.f}`, "ro"));
  return JSON.stringify(payload);
}

export function loadSeenFingerprints(userId: string): Record<string, string> {
  if (typeof window === "undefined" || !userId) return {};
  try {
    const raw = window.localStorage.getItem(`${SEEN_KEY_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** Combină localStorage cu actualizările din sesiune (React poate avea doar o parte din chei). */
export function getEffectiveSeenMap(
  userId: string,
  seenMap?: Record<string, string>
): Record<string, string> {
  const fromLs = loadSeenFingerprints(userId);
  if (!seenMap) return fromLs;
  return { ...fromLs, ...seenMap };
}

export function saveSeenFingerprint(userId: string, orderId: string, fingerprint: string) {
  if (typeof window === "undefined" || !userId || !orderId) return;
  const map = loadSeenFingerprints(userId);
  map[orderId] = fingerprint;
  window.localStorage.setItem(`${SEEN_KEY_PREFIX}${userId}`, JSON.stringify(map));
}

export function markNecesarSeen(userId: string, orderId: string, raw: any) {
  saveSeenFingerprint(userId, orderId, fingerprintNecesar(raw));
}

export function hasUnseenNecesarChanges(
  orderId: string,
  raw: any,
  userId: string,
  seenMap?: Record<string, string>,
  metaRaw?: unknown
): boolean {
  const fp = fingerprintNecesar(raw);
  const rows = normalizeNecesarAprovizionare(raw);
  const hasContent = rows.some((r) => String(r?.nume || "").trim());
  if (!hasContent) return false;

  const seen = getEffectiveSeenMap(userId, seenMap);
  const seenFp = seen[orderId];
  if (!seenFp) {
    const meta = parseNecesarAprovizionareMeta(metaRaw);
    return !!meta?.la;
  }
  return seenFp !== fp;
}

type PersistOptions = {
  comandaId: string;
  payload: AprovRow[];
  baseRows: AprovRow[];
  previousFingerprint?: string;
  orderTitlu?: string;
  orderClient?: string;
  /** true = forțează notificare dacă s-a schimbat; 'if_changed' = implicit */
  notify?: boolean | "if_changed";
  link?: string;
  markSeenForUserId?: string;
};
const pendingSaves = new Map<string, Promise<unknown>>();
export function persistNecesarAprovizionare(options: PersistOptions) {
  const snapshot = { ...options, payload: structuredClone(options.payload), baseRows: structuredClone(options.baseRows) };
  const previous = pendingSaves.get(options.comandaId) || Promise.resolve();
  const result = previous.catch(() => {}).then(() => writeNecesarAprovizionare(snapshot));
  pendingSaves.set(options.comandaId, result);
  const cleanup = () => { if (pendingSaves.get(options.comandaId) === result) pendingSaves.delete(options.comandaId); };
  void result.then(cleanup, cleanup);
  return result;
}
async function writeNecesarAprovizionare(options: PersistOptions): Promise<{ changed: boolean; fingerprint: string; meta: NecesarAprovizionareMeta | null }> {
  const {
    comandaId,
    payload,
    previousFingerprint,
    orderTitlu = "",
    orderClient = "",
    notify = "if_changed",
    link,
    markSeenForUserId,
  } = options;

  const prevFp = previousFingerprint ?? fingerprintNecesar(payload);
  const nextFp = fingerprintNecesar(payload);
  const changed = prevFp !== nextFp;

  const token = pb.authStore.token;
  if (!token) throw new Error('Sesiunea a expirat. Modificările rămân în formular.');
  const response = await fetch('/api/aprovizionare/save', { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(30000), headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ comandaId, rows: payload, baseRows: options.baseRows }) });
  const result = await response.json();
  if (pb.authStore.token !== token) throw new Error('Sesiunea s-a schimbat. Verifică lista înainte de a continua.');
  if (response.status === 409 && result.conflict && Array.isArray(result.rows)) {
    throw Object.assign(new Error('Un coleg a modificat lista. Compară variantele înainte de a salva.'), { code: 'APROV_CONFLICT', remoteRows: result.rows });
  }
  if (!response.ok) throw new Error(result.error || 'Salvarea nu a fost confirmată. Modificările rămân în formular.');
  const meta = parseNecesarAprovizionareMeta(result.meta);

  const shouldNotify = notify === true || (notify === "if_changed" && changed);
  if (shouldNotify) {
    const user = pb.authStore.model as any;
    const numeUtilizator = user?.nume_complet || user?.name || user?.email || "Utilizator";
    await sendFromRule(
      "aprovizionare_modificata",
      {
        titlu: orderTitlu,
        client: orderClient,
        nume_utilizator: numeUtilizator,
      },
      {
        comandaId,
        link: link || `/comenzi/${comandaId}/estimari?tab=aprovizionare`,
      }
    ).catch(() => {});
  }

  if (markSeenForUserId) {
    markNecesarSeen(markSeenForUserId, comandaId, payload);
  }

  return { changed, fingerprint: nextFp, meta };
}
