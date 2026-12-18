/** Tipuri acceptate la referințe vizuale (upload). */
export function isReferintaVizualeFile(file: File | { name?: string }): boolean {
  const name = (file.name || "").toLowerCase();
  if (file instanceof File && file.type.startsWith("image/")) return true;
  if (/\.(pdf|ppt|pptx|jpg|jpeg|png|gif|webp|bmp|tif|tiff)$/i.test(name)) return true;
  return false;
}

export function referinteVizualeAcceptAttr(): string {
  return "image/*,.pdf,.ppt,.pptx";
}

export function isReferintaImage(filename: string): boolean {
  return /\.(jpg|jpeg|png|gif|webp|bmp|tif|tiff)$/i.test(filename || "");
}

export function isReferintaPdf(filename: string): boolean {
  return /\.pdf$/i.test(filename || "");
}

export function isReferintaPpt(filename: string): boolean {
  return /\.(ppt|pptx)$/i.test(filename || "");
}

/** PocketBase adaugă `_` + 10 caractere alfanumerice înainte de extensie. */
const POCKETBASE_RANDOM_SUFFIX = /_[a-z0-9]{10}$/i;

/** Elimină sufixul random PocketBase din numele stocat. */
export function stripPocketBaseFilenameSuffix(storedFilename: string): string {
  if (!storedFilename) return storedFilename;
  const lastDot = storedFilename.lastIndexOf(".");
  if (lastDot <= 0) {
    return POCKETBASE_RANDOM_SUFFIX.test(storedFilename)
      ? storedFilename.replace(POCKETBASE_RANDOM_SUFFIX, "")
      : storedFilename;
  }
  const base = storedFilename.slice(0, lastDot);
  const ext = storedFilename.slice(lastDot);
  if (!POCKETBASE_RANDOM_SUFFIX.test(base)) return storedFilename;
  return base.replace(POCKETBASE_RANDOM_SUFFIX, "") + ext;
}

/**
 * Nume afișat pentru referințe vizuale.
 * - `nume_original` din DB (dacă există) are prioritate
 * - altfel elimină sufixul PocketBase și eventual prefixul `{recordId}_`
 */
export function getReferintaDisplayName(
  recordId: string,
  storedFilename: string,
  numeOriginal?: string | null
): string {
  if (numeOriginal?.trim()) return numeOriginal.trim();
  if (!storedFilename) return "Fișier fără nume";

  let name = stripPocketBaseFilenameSuffix(storedFilename);

  const prefix = `${recordId}_`;
  if (name.startsWith(prefix)) {
    name = name.slice(prefix.length);
  }

  return name || storedFilename;
}

/** Câmpuri standard la upload referință vizuală. */
export function appendReferintaUploadFields(formData: FormData, file: File) {
  formData.append("imagine", file);
  formData.append("nume_original", file.name);
}

/** Use a local blob URL: browsers ignore `download` names on cross-origin links. */
export async function downloadReferintaFile(url: string, originalName: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Fișierul nu a putut fi descărcat. Reîncearcă.');
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = originalName;
  document.body.appendChild(link);
  try { link.click(); }
  finally {
    link.remove();
    // Leave time for the browser to start saving, including on mobile.
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  }
}
