"use client";
import OpenExplorerButton from '@/components/OpenExplorerButton';

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, File, Folder, FolderOpen, X } from "lucide-react";
import { joinServerFolderPath, normalizeServerRoot, suggestedServerRoot } from "@/lib/serverFolderPath";

import { sortBrowserEntries, type BrowserDirectory as Directory, type BrowserEntry, type BrowserSort } from "@/lib/serverBrowserEntries";
import { readBrowserIndex, writeBrowserIndex, scanBrowserIndex, recentBrowserEntries } from "@/lib/serverBrowserIndex";

type SavedRoot = { handle: Directory; path: string };

async function rootStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("calendar-server-folders", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("roots");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readRoot(key: string): Promise<SavedRoot | null> {
  const db = await rootStore();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("roots").objectStore("roots").get(key);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

async function writeRoot(key: string, root: SavedRoot) {
  const db = await rootStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("roots", "readwrite");
      transaction.objectStore("roots").put(root, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export default function ServerFolderBrowser({ storageKey, currentPath, getServerRoot, onSelect, onClose, directoriesOnly = false, configureRoot = false, recentDays = 0, deferIndexing = false }: {
  deferIndexing?: boolean;
  recentDays?: number;
  configureRoot?: boolean; directoriesOnly?: boolean; storageKey: string; currentPath: string; getServerRoot?: () => Promise<string>;
  onSelect: (path: string) => void; onClose: () => void;
}) {
  const [saved, setSaved] = useState<SavedRoot | null>(null);
  const [stack, setStack] = useState<Directory[]>([]);
  const [folders, setFolders] = useState<BrowserEntry[]>([]);
  const [sort, setSort] = useState<BrowserSort>("name");
  const [descending, setDescending] = useState(false);
  const [selectedFile, setSelectedFile] = useState("");
  const listingRequest = useRef(0);
  const [rootPath, setRootPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [rootConfirmed, setRootConfirmed] = useState(false);
  const [rootMessage, setRootMessage] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [includeUndated, setIncludeUndated] = useState(false);
  const [indexUpdated, setIndexUpdated] = useState<number | null>(null);
  const [displayLimit, setDisplayLimit] = useState(200);
  const [manualDestination, setManualDestination] = useState(currentPath);
  const supported = typeof window !== "undefined" && typeof (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";

  const openDirectory = useCallback(async (directory: Directory, parents: Directory[], dates = false, keepSelection = false, refresh = false) => {
    const request = ++listingRequest.current;
    setBusy(true); setError("");
    if (!keepSelection) { setSelectedFile(""); setFilter(""); setDisplayLimit(200); }
    const nextStack = [...parents, directory];
    setStack(nextStack); setFolders([]); setIndexUpdated(null);
    const indexKey = `${storageKey}:listing:${nextStack.map((item) => item.name).join("/")}`;
    const withDates = dates || recentDays > 0 && parents.length === 0;
    try {
      if (configureRoot && !refresh) return;
      const cached = refresh ? null : await readBrowserIndex(indexKey, directory).catch(() => null);
      if (request !== listingRequest.current) return;
      if (cached) {
        setFolders(cached.entries); setIndexUpdated(cached.updated);
        if ((!withDates || cached.dates) && Date.now() - cached.updated < 600000) return;
      }
      if (deferIndexing && parents.length === 0 && !refresh) return;
      const children = await scanBrowserIndex(directory, withDates, () => request !== listingRequest.current, (entries) => {
        if (request === listingRequest.current) setFolders(entries);
      });
      if (request !== listingRequest.current) return;
      const updated = Date.now(); setIndexUpdated(updated);
      await writeBrowserIndex(indexKey, {directory, entries: children, dates: withDates, updated}).catch(() => {});
    } catch { if (request === listingRequest.current) setError("Folderul nu poate fi citit. Verifică accesul la server sau alege din nou folderul de bază."); }
    finally { if (request === listingRequest.current) setBusy(false); }
  }, [storageKey, recentDays, deferIndexing, configureRoot]);
  useEffect(() => () => { listingRequest.current += 1; }, []);
  const changeSort = (value: BrowserSort) => {
    setDescending(value === sort ? !descending : value === "date");
    setSort(value);
    if (value === "date" && stack.length) void openDirectory(stack[stack.length - 1], stack.slice(0, -1), true, true);
  };

  useEffect(() => {
    let canceled = false;
    readRoot(storageKey).then(async (root) => {
      if (canceled || !root) return;
      setSaved(root); setRootPath(root.path); setRootConfirmed(true);
      if (await root.handle.queryPermission?.({ mode: "read" }) === "granted" && !canceled) await openDirectory(root.handle, []);
    }).catch(() => { /* browsing also works without persistent browser storage */ });
    return () => { canceled = true; };
  }, [storageKey, openDirectory]);

  const chooseRoot = async () => {
    if (!supported) return;
    try {
      const picker = (window as unknown as { showDirectoryPicker: (options: { id: string; mode: "read" }) => Promise<Directory> }).showDirectoryPicker;
      const directory = await picker.call(window, { id: "calendar-task-server", mode: "read" });
      setError("");
      let suggestion = "";
      if (saved && await directory.isSameEntry?.(saved.handle)) suggestion = saved.path;
      if (!suggestion && getServerRoot) suggestion = suggestedServerRoot(await getServerRoot().catch(() => ""), directory.name);
      if (!suggestion) suggestion = suggestedServerRoot(currentPath, directory.name);
      setRootPath(suggestion); setSort("name"); setDescending(false);
      setRootConfirmed(false); setRootMessage("");
      if (suggestion) await rememberRoot(directory, suggestion);
      await openDirectory(directory, []);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError("Alegerea folderului nu a reușit. Poți completa adresa manual în formular.");
    }
  };

  const rememberRoot = async (handle: Directory, value: string) => {
    const path = normalizeServerRoot(value);
    const root = { handle, path };
    await writeRoot(storageKey, root);
    setSaved(root); setRootPath(path); setRootConfirmed(true);
    setRootMessage("Folderul de bază este memorat pentru toate ferestrele Browse din acest browser.");
    setError("");
  };

  let selectedPath = "";
  try { if (stack.length) selectedPath = joinServerFolderPath(rootPath, [...stack.slice(1).map((directory) => directory.name), ...(selectedFile ? [selectedFile] : [])]); } catch { /* validated on selection */ }
  const visibleEntries = sortBrowserEntries(recentBrowserEntries(folders, stack.length === 1 && !showAll ? recentDays : 0, includeUndated)
    .filter((entry) => (!directoriesOnly || entry.handle.kind === "directory") && entry.handle.name.toLocaleLowerCase("ro").startsWith(filter.trim().toLocaleLowerCase("ro"))), sort, descending);

  if (typeof document === "undefined") return null;
  return createPortal(<div className="fixed inset-0 z-[100010] flex items-center justify-center bg-black/40 p-4" onClick={(event) => { event.stopPropagation(); onClose(); }}>
    <div role="dialog" aria-modal="true" aria-label="Alege folderul de pe server" className="calendar-task-form flex max-h-[85vh] w-full max-w-3xl flex-col overflow-y-auto rounded-lg bg-white p-4 shadow-xl" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }}>
      <div className="flex items-center justify-between gap-3"><h3 className="font-bold">Alege folderul de pe server</h3><button type="button" aria-label="Închide alegerea folderului" onClick={onClose}><X size={20} /></button></div>
      {!configureRoot && <div className="mt-3 rounded border border-indigo-200 bg-indigo-50 p-2">
        <label className="block text-xs font-bold">Adresă finală din Explorer — fără Browse
          <input aria-label="Adresa finală din Explorer" type="text" value={manualDestination} onChange={(event) => setManualDestination(event.target.value)} placeholder="Lipește calea completă către folder sau fișier" className="mt-1 w-full border bg-white p-2 font-mono text-xs" />
        </label>
        <button type="button" disabled={!manualDestination.trim()} onClick={(event) => {
          event.stopPropagation();
          try { const path = normalizeServerRoot(manualDestination); listingRequest.current += 1; onSelect(path); onClose(); }
          catch (err) { setError(err instanceof Error ? err.message : "Adresa este invalidă."); }
        }} className="mt-2 border border-indigo-300 bg-white px-2 py-1.5 text-xs text-indigo-700 disabled:opacity-40">Folosește adresa lipită</button>
      </div>}
      {deferIndexing && !configureRoot && <p className="mt-2 text-xs text-slate-600">Folderul de print nu se scanează automat. Poți lipi adresa direct sau folosi indexul memorat. Pentru foldere noi, apasă Actualizează indexul.</p>}
      <p className="mt-2 text-xs text-slate-500">La prima utilizare, alege folderul de bază și confirmă adresa completă o singură dată. Browserul ascunde calea: copiaz-o din bara de adresă Explorer (ex. Z:\Producție sau \\server\partajare). Configurația se reutilizează în toată aplicația, în acest browser.</p>
      {!supported && <p role="alert" className="mt-3 text-sm text-amber-800">Browse este disponibil în Chrome și Edge pe calculator. În acest browser, completează adresa manual în formular.</p>}
      <div className="my-3 flex flex-wrap gap-2">
        <button type="button" disabled={!supported} onClick={chooseRoot} className="inline-flex items-center gap-1 border px-3 py-2 text-sm disabled:opacity-40"><FolderOpen size={16} /> Alege folderul de bază…</button>
        {saved && !stack.length && <button type="button" disabled={busy} className="border px-3 py-2 text-sm" onClick={async () => {
          const permission = await saved.handle.requestPermission?.({ mode: "read" }).catch(() => "denied");
          if (permission === "granted") await openDirectory(saved.handle, []);
          else setError("Accesul la folderul memorat nu este disponibil. Alege din nou folderul de bază.");
        }}>Deschide folderul memorat</button>}
      </div>
      {stack.length > 0 && <>
        <label className="text-xs font-semibold">Adresa completă a folderului de bază „{stack[0].name}”
          <input aria-label="Adresa completă a folderului de bază" value={rootPath} onChange={(event) => { setRootPath(event.target.value); setRootConfirmed(false); setRootMessage(""); }} placeholder="Exemplu: \\server\partajare\Producție sau Z:\Producție" className="my-1 w-full border p-2 font-mono text-xs" />
        </label>
        {!rootConfirmed && <div className="mb-2 flex items-center gap-2 text-xs">
          <button type="button" disabled={!rootPath.trim()} className="border border-indigo-300 bg-indigo-50 px-2 py-1.5 disabled:opacity-40" onClick={async () => {
            try { await rememberRoot(stack[0], rootPath); }
            catch (err) { setError(err instanceof Error ? err.message : "Configurarea folderului nu a putut fi memorată."); }
          }}>Memorează folderul de bază</button>
          <span className="text-amber-800">Confirmă calea înainte de selectare.</span>
        </div>}
        {rootMessage && <p role="status" className="mb-2 text-xs text-green-700">{rootMessage}</p>}
        <div className="my-2 flex items-center gap-2 border-y py-2 text-sm">
          <button type="button" disabled={stack.length <= 1} aria-label="Folderul părinte" className="disabled:opacity-30" onClick={() => { void openDirectory(stack[stack.length - 2], stack.slice(0, -2), sort === "date"); }}><ChevronLeft size={18} /></button>
          <span className="break-all font-mono text-xs">{stack.map((directory) => directory.name).join(" / ")}</span>
        </div>
        <input type="search" aria-label="Filtrează folderele și fișierele" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filtrează după începutul numelui…" className="mb-2 border p-2 text-xs" />
        <div data-calendar-scrollable className="min-h-24 flex-1 overflow-auto overscroll-contain border">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-100"><tr>
              {([['name', 'Nume'], ['date', 'Dată'], ['type', 'Tip']] as const).map(([key, label]) => <th key={key} aria-sort={sort === key ? descending ? "descending" : "ascending" : "none"}>
                <button type="button" disabled={busy} className="w-full px-2 py-2 text-left whitespace-nowrap" onClick={() => changeSort(key)}>{label}{sort === key ? descending ? " ↓" : " ↑" : ""}</button>
              </th>)}
            </tr></thead>
            <tbody>{visibleEntries.slice(0, displayLimit).map((entry) => <tr key={entry.handle.name} className={selectedFile === entry.handle.name ? "bg-indigo-100" : "hover:bg-indigo-50"}>
              <td><button type="button" className="flex w-full items-center gap-2 px-2 py-2 text-left" onClick={() => {
                if (entry.handle.kind === "directory") void openDirectory(entry.handle, stack, sort === "date");
                else setSelectedFile(entry.handle.name);
              }}>{entry.handle.kind === "directory" ? <Folder size={17} className="shrink-0 text-amber-600" /> : <File size={17} className="shrink-0 text-slate-500" />}<span className="break-all">{entry.handle.name}</span></button></td>
              <td className="px-2 whitespace-nowrap text-slate-500">{entry.modified === null ? "—" : new Date(entry.modified).toLocaleString("ro-RO", { dateStyle: "short", timeStyle: "short" })}</td>
              <td className="px-2 text-slate-500">{entry.type}</td>
            </tr>)}</tbody>
          </table>
          {!folders.length && !busy && !deferIndexing && !configureRoot && <p className="p-3 text-xs text-slate-400">Folder gol. Poți selecta folderul curent.</p>}
        </div>
        {visibleEntries.length > displayLimit && <button type="button" onClick={() => setDisplayLimit((count) => count + 200)} className="mt-1 border p-2 text-xs">Încarcă următoarele 200 ({visibleEntries.length} rezultate)</button>}
        {!visibleEntries.length && !busy && <p className="mt-1 text-xs text-slate-500">Niciun rezultat pentru filtrul curent. Poți afișa toate folderele sau include folderele fără dată.</p>}
        <p className="mt-2 text-[10px] text-slate-500">Apasă Dată pentru a încărca și sorta datele. Pentru foldere: data celui mai recent fișier direct din folder; fără fișiere accesibile se afișează —. Folderele rămân primele.</p>
      </>}
      {stack.length === 1 && recentDays > 0 && <div className="mt-2 space-y-1 text-xs">
        <label className="flex items-center gap-2"><input type="checkbox" checked={showAll} onChange={(event) => setShowAll(event.target.checked)} /> Arată toate folderele (implicit ultimele {recentDays} zile)</label>
        {!showAll && <label className="flex items-center gap-2"><input type="checkbox" checked={includeUndated} onChange={(event) => setIncludeUndated(event.target.checked)} /> Include și folderele fără dată</label>}
      </div>}
      {stack.length > 0 && <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-slate-500">
        <span>{folders.length} elemente indexate{indexUpdated ? ` - ${new Date(indexUpdated).toLocaleTimeString("ro-RO")}` : ""}</span>
        <button type="button" disabled={busy} className="underline disabled:opacity-40" onClick={() => { void openDirectory(stack[stack.length - 1], stack.slice(0, -1), sort === "date", true, true); }}>Actualizează indexul</button>
      </div>}
      {busy && <p className="mt-2 text-xs text-slate-500">Se indexează în fundal… Poți naviga și selecta elementele afișate. Prima indexare poate dura; redeschiderea folosește indexul memorat.</p>}
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
      {selectedPath && <div className="mt-3 flex flex-wrap items-center gap-2"><p className="min-w-0 flex-1 break-all font-mono text-xs">{selectedPath}</p><OpenExplorerButton value={selectedPath} /></div>}
      <div className="mt-3 flex justify-end gap-3"><button type="button" onClick={onClose}>Anulează</button><button type="button" disabled={!stack.length || !rootConfirmed} className="bg-indigo-600 px-3 py-2 text-sm text-white disabled:opacity-40" onClick={async () => {
        try {
          const path = configureRoot ? normalizeServerRoot(rootPath) : joinServerFolderPath(rootPath, [...stack.slice(1).map((directory) => directory.name), ...(selectedFile ? [selectedFile] : [])]);
          onSelect(path); onClose();
        } catch (err) { setError(err instanceof Error ? err.message : "Adresa folderului este invalidă."); }
      }}>{configureRoot ? "Folosește folderul de bază" : selectedFile ? "Selectează fișierul" : "Selectează acest folder"}</button></div>
    </div>
  </div>, document.body);
}
