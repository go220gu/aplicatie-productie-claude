export const SLOW_MS = 3000;
export type Sample = {
  at: number;
  kind: 'Aplicație' | 'PocketBase' | 'Eroare de interfață' | 'Operație întreruptă' | 'Conexiune pierdută';
  ms?: number;
  status?: number;
};
export type ServerHealth = {
  version:string; authMs:number; drive:boolean; firebase:boolean; notifications:boolean;
  backup:{state:'unknown'|'empty'|'available'; modified?:number};
};

export function resourceSample(entry: PerformanceResourceTiming, appOrigin:string, pbOrigin:string): Sample | null {
  if (entry.initiatorType !== 'fetch' && entry.initiatorType !== 'xmlhttprequest') return null;
  let url:URL;
  try { url = new URL(entry.name); } catch { return null; }
  if (!url.pathname.startsWith('/api/')) return null;
  const kind = url.origin === appOrigin ? 'Aplicație' : url.origin === pbOrigin ? 'PocketBase' : null;
  if (!kind || !Number.isFinite(entry.duration) || entry.duration < 0) return null;
  return {at:Date.now(),kind,ms:Math.round(entry.duration),status:entry.responseStatus || undefined};
}

export function summarize(samples:readonly Sample[]) {
  const calls = samples.filter(row => row.ms !== undefined);
  const slow = calls.filter(row => row.ms! >= SLOW_MS);
  const issues = samples.filter(row => row.ms === undefined || (row.status ?? 0) >= 400 || row.ms >= SLOW_MS);
  return {
    calls:calls.length, slow:slow.length,
    mean:calls.length ? Math.round(calls.reduce((sum,row)=>sum+row.ms!,0)/calls.length) : null,
    errors:calls.filter(row => (row.status ?? 0) >= 400).length,
    unknown:calls.filter(row=>!row.status).length,
    issues:issues.slice(-20).reverse(),
  };
}

const empty: readonly Sample[] = [];
let owner = '';
let samples = empty;
const listeners = new Set<() => void>();
function publish(next:readonly Sample[]) {
  samples = next;
  listeners.forEach(callback=>callback());
}
export function subscribeHealth(callback:()=>void) {
  listeners.add(callback);
  return () => { listeners.delete(callback); };
}
export function readHealth(uid:string) { return uid && uid === owner ? samples : empty; }
export function clearHealth(uid:string) { if (owner === uid) publish(empty); }

export function observeHealth(uid:string, pbOrigin:string) {
  owner = uid;
  publish(empty);
  let live = true;
  const add = (rows:Sample[]) => {
    if (live && rows.length) publish([...samples,...rows].slice(-200));
  };
  const error = () => add([{at:Date.now(),kind:'Eroare de interfață'}]);
  const rejection = (event:PromiseRejectionEvent) => {
    if (event.reason?.name !== 'AbortError' && !event.reason?.isAbort) add([{at:Date.now(),kind:'Operație întreruptă'}]);
  };
  const offline = () => add([{at:Date.now(),kind:'Conexiune pierdută'}]);
  window.addEventListener('error',error);
  window.addEventListener('app-page-error',error);
  window.addEventListener('app-recovery-error',error);
  window.addEventListener('unhandledrejection',rejection);
  window.addEventListener('offline',offline);
  let observer:PerformanceObserver | undefined;
  try {
    observer = new PerformanceObserver(list => {
      const rows:Sample[] = [];
      for (const entry of list.getEntries()) {
        const sample = resourceSample(entry as PerformanceResourceTiming,location.origin,pbOrigin);
        if (sample) rows.push(sample);
      }
      add(rows);
    });
    observer.observe({entryTypes:['resource']});
  } catch { /* Older browsers can still report runtime and connectivity events. */ }
  return () => {
    live = false;
    observer?.disconnect();
    window.removeEventListener('error',error);
    window.removeEventListener('app-page-error',error);
    window.removeEventListener('app-recovery-error',error);
    window.removeEventListener('unhandledrejection',rejection);
    window.removeEventListener('offline',offline);
    owner = '';
    publish(empty);
  };
}
