export type ServerFilePurpose = "production" | "print";
export const DEFAULT_PRINT_RECENT_DAYS = 3;

export function serverRootStorageKey(base: string, purpose: ServerFilePurpose) {
  return purpose === "print" ? `${base}:print` : base;
}

export function settingsObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function configuredServerRoot(value: unknown, purpose: ServerFilePurpose) {
  const settings = settingsObject(value);
  if (purpose === "production") return typeof settings.nas_path === "string" ? settings.nas_path : "";
  const paths = settingsObject(settingsObject(settings.comenzi_defaults).server_paths);
  return typeof paths.print === "string" ? paths.print : "";
}

/** Keep other order defaults and future server settings when editing the print root. */
export function withPrintServerRoot(defaults: unknown, print: string, recentDays?: number) {
  const current = settingsObject(defaults);
  const days = recentDays === undefined ? undefined : Math.max(0, Math.min(3650, Math.floor(recentDays)));
  return { ...current, server_paths: { ...settingsObject(current.server_paths), print: print.trim(), ...(days === undefined ? {} : {print_recent_days: days, print_recent_days_v2: days}) } };
}
export function printBrowseRecentDays(value: unknown) {
  const paths = settingsObject(settingsObject(settingsObject(value).comenzi_defaults).server_paths);
  const days = paths.print_recent_days_v2;
  if (typeof days === "number" && Number.isFinite(days) && days >= 0) return Math.min(3650, Math.floor(days));
  // Legacy windows shrink to three days; an administrator can explicitly save a different window again.
  const legacy = paths.print_recent_days;
  return typeof legacy === "number" && Number.isFinite(legacy) && legacy > 0 ? Math.min(DEFAULT_PRINT_RECENT_DAYS, Math.floor(legacy)) : DEFAULT_PRINT_RECENT_DAYS;
}
