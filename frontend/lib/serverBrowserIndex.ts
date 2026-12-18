import { browserEntryDate, type BrowserDirectory, type BrowserEntry } from "@/lib/serverBrowserEntries";
type Index = { directory: BrowserDirectory; entries: BrowserEntry[]; dates: boolean; updated: number };
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("server-browser-index", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("listings");
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
}
export async function readBrowserIndex(key: string, directory: BrowserDirectory): Promise<Index | null> {
  const db = await database();
  try {
    const record = await new Promise<Index | undefined>((resolve, reject) => {
      const request = db.transaction("listings").objectStore("listings").get(key);
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    if (record && (record.directory === directory || await directory.isSameEntry?.(record.directory))) return record;
    return null;
  } finally { db.close(); }
}
export async function writeBrowserIndex(key: string, index: Index) {
  const db = await database();
  try { await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("listings", "readwrite"); transaction.objectStore("listings").put(index, key);
    transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); transaction.onabort = () => reject(transaction.error);
  }); } finally { db.close(); }
}
/** Stream names first and metadata in small batches; never block the entire dialog on the full listing. */
export async function scanBrowserIndex(directory: BrowserDirectory, dates: boolean, canceled: () => boolean, progress: (entries: BrowserEntry[]) => void) {
  const entries: BrowserEntry[] = [];
  let batch: BrowserEntry[] = [];
  const flush = async () => {
    if (canceled()) return;
    progress([...entries]);
    if (dates) for (let offset = 0; offset < batch.length && !canceled(); offset += 4) {
      await Promise.all(batch.slice(offset, offset + 4).map(async (entry) => { entry.modified = await browserEntryDate(entry.handle); }));
      if (!canceled()) progress([...entries]);
    }
    batch = [];
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  for await (const handle of directory.values()) {
    if (canceled()) return entries;
    const entry: BrowserEntry = {handle, modified: null, type: handle.kind === "directory" ? "Folder" : handle.name.split(".").length > 1 ? handle.name.split(".").at(-1)!.toUpperCase() : "Fișier"};
    entries.push(entry); batch.push(entry);
    if (batch.length >= 20) await flush();
  }
  if (batch.length) await flush();
  return entries;
}
export function recentBrowserEntries(entries: BrowserEntry[], days: number, includeUndated: boolean, now = Date.now()) {
  const cutoff = now - days * 86400000;
  return entries.filter((entry) => !days || (entry.modified === null ? includeUndated : entry.modified >= cutoff));
}
