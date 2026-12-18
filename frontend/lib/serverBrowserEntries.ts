export type BrowserFile = { name: string; kind: "file"; getFile: () => Promise<{ lastModified: number }> };
export type BrowserDirectory = {
  name: string; kind: "directory";
  values: () => AsyncIterable<BrowserDirectory | BrowserFile>;
  queryPermission?: (options: { mode: "read" }) => Promise<string>;
  requestPermission?: (options: { mode: "read" }) => Promise<string>;
  isSameEntry?: (other: BrowserDirectory) => Promise<boolean>;
};
export type BrowserEntry = { handle: BrowserDirectory | BrowserFile; type: string; modified: number | null };
export type BrowserSort = "name" | "date" | "type";

export async function browserEntryDate(handle: BrowserDirectory | BrowserFile): Promise<number | null> {
  try {
    if (handle.kind === "file") return (await handle.getFile()).lastModified;
    let newest: number | null = null;
    for await (const child of handle.values()) if (child.kind === "file") {
      try { const date = (await child.getFile()).lastModified; newest = Math.max(newest ?? date, date); } catch { /* unavailable */ }
    }
    return newest;
  } catch { return null; }
}

export async function readBrowserEntries(directory: BrowserDirectory, dates: boolean): Promise<BrowserEntry[]> {
  const entries: BrowserEntry[] = [];
  for await (const handle of directory.values()) entries.push({ handle, modified: null,
    type: handle.kind === "directory" ? "Folder" : handle.name.includes(".") ? handle.name.split(".").pop()!.toUpperCase() : "Fișier" });
  if (dates) {
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, entries.length) }, async () => {
      while (next < entries.length) {
        const entry = entries[next++];
        try {
          if (entry.handle.kind === "file") entry.modified = (await entry.handle.getFile()).lastModified;
          else {
            let newest: number | null = null;
            for await (const child of entry.handle.values()) if (child.kind === "file") {
              try { const date = (await child.getFile()).lastModified; newest = Math.max(newest ?? date, date); } catch { /* unreadable metadata */ }
            }
            entry.modified = newest;
          }
        } catch { /* unavailable metadata stays blank */ }
      }
    }));
  }
  return entries;
}

export function sortBrowserEntries(entries: BrowserEntry[], sort: BrowserSort, descending: boolean) {
  const name = (a: BrowserEntry, b: BrowserEntry) => a.handle.name.localeCompare(b.handle.name, "ro", { numeric: true, sensitivity: "base" });
  return [...entries].sort((a, b) => {
    if (a.handle.kind !== b.handle.kind) return a.handle.kind === "directory" ? -1 : 1;
    if (sort === "date" && (a.modified === null || b.modified === null)) return a.modified === b.modified ? name(a, b) : a.modified === null ? 1 : -1;
    const value = sort === "date" ? a.modified! - b.modified! : sort === "type" ? a.type.localeCompare(b.type, "ro") : name(a, b);
    return (descending ? -value : value) || name(a, b);
  });
}
