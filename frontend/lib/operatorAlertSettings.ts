import { settingsObject } from "@/lib/serverPaths";

export function operatorAlertRecipientIds(defaults: unknown): string[] {
  const value = settingsObject(settingsObject(defaults).operator_alerts).recipient_user_ids;
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string" && !!id.trim()))] : [];
}

export function withOperatorAlertRecipients(defaults: unknown, ids: string[]) {
  const current = settingsObject(defaults);
  return { ...current, operator_alerts: { ...settingsObject(current.operator_alerts), recipient_user_ids: [...new Set(ids.filter(Boolean))] } };
}
