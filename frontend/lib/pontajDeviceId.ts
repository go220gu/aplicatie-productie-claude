const LS_KEY = "pontaj_device_id_v1";

function randomId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `dev_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

/** ID stabil per browser / instalare PWA (nu este MAC; pe web nu există MAC). */
export function getOrCreatePontajDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    let id = localStorage.getItem(LS_KEY);
    if (!id || id.length < 8) {
      id = randomId();
      localStorage.setItem(LS_KEY, id);
    }
    return id;
  } catch {
    return randomId();
  }
}
