import type PocketBase from 'pocketbase';
import { runtimeAppFeatureEnabled, runtimeAppFeaturesReady } from './appFeatureRuntime';
import { APP_FEATURES_EVENT } from './appFeatures';
import { standaloneProductionProjection, linkedProductionOrder } from './productionTaskTargets';

type Source = { collection: string; id: string; data: Record<string, unknown> };
type Queued = { token: string; fallback: boolean; source: Source };
type Options = Parameters<NonNullable<PocketBase['beforeSend']>>[1];
const fields: Record<string, string[]> = {
  comenzi: ['titlu','descriere','elemente_oferta','manual_path','path_nas_print','necesar_aprovizionare','status_flux'],
  estimari: ['articol_id','selectata','descriere_tehnica','json_procese','json_materiale','json_ambalare','setari_financiare'],
  estimari_articole: ['comanda_id','nume','tiraj','descriere'],
  calendar_entries: ['text','notes','group_id'],
};
export function productionMutation(url: string, options: { method?: string; body?: unknown }): Source | null {
  const match = /\/api\/collections\/(comenzi|estimari|estimari_articole|calendar_entries)\/records(?:\/([a-z0-9]{15}))?\/?$/.exec(new URL(url, 'http://fixture.invalid').pathname);
  if (!match || !['POST','PATCH','DELETE'].includes(String(options.method).toUpperCase())) return null;
  const collection = match[1], id = match[2] || ''; if (collection === 'comenzi' && (!id || options.method?.toUpperCase() === 'DELETE')) return null;
  if (collection === 'calendar_entries' && (!id || options.method?.toUpperCase() !== 'PATCH')) return null;
  let value: Record<string, unknown>;
  try {
    const body = options.body;
    value = typeof body === 'string' ? JSON.parse(body) : typeof FormData !== 'undefined' && body instanceof FormData ? Object.fromEntries(body.entries()) : body && typeof body === 'object' ? body as Record<string, unknown> : {};
  } catch { return null; }
  if (options.method?.toUpperCase() !== 'DELETE' && !fields[collection].some(field => field in value)) return null;
  return { collection, id, data: Object.fromEntries(['comanda_id','articol_id'].filter(field => typeof value[field] === 'string').map(field => [field, value[field]])) };
}

/** Outbox contains IDs only, never authentication tokens or production file contents. */
export function createProductionRevisionTracker(deps: {
  actor: () => string; request: (path: string, body: unknown) => Promise<{ token?: string | null }>;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>; emit: (state: { pending: number; error?: string }) => void; random: () => string; enabled?: () => boolean;
}) {
  const captures = new WeakMap<object, { actor: string; queued: Queued }[]>();
  const sourceHints = new Map<string, Record<string, unknown>>();
  // Specifications stay in memory only. Outbox entries below still contain IDs only.
  const specifications = new Map<string, Record<string, unknown>>();
  const memory = new Map<string, Queued[]>(); let draining = false;
  const storageKey = (actor: string) => `production-revision-outbox-v1:${actor}:`;
  const load = (actor: string): Queued[] => {
    const rows = new Map((memory.get(actor) || []).map(row => [row.token, row]));
    try { for (let i = 0; i < deps.storage.length; i++) { const key = deps.storage.key(i); if (!key?.startsWith(storageKey(actor))) continue; const row = JSON.parse(deps.storage.getItem(key) || 'null'); if (/^[a-z0-9]{15}$/.test(row?.token) && row.source && fields[row.source.collection]) rows.set(row.token, row); } } catch { /* Memory remains available if persistent storage is blocked. */ }
    return [...rows.values()];
  };
  const add = (actor: string, row: Queued) => { try { deps.storage.setItem(storageKey(actor)+row.token, JSON.stringify(row)); } catch { memory.set(actor, [...(memory.get(actor) || []), row]); if (deps.actor() === actor) deps.emit({ pending: load(actor).length, error: 'Coada de notificări nu poate fi păstrată la închiderea browserului. Reîncearcă trimiterea înainte de a închide.' }); } };
  const remove = (actor: string, token: string) => { deps.storage.removeItem(storageKey(actor)+token); memory.set(actor, (memory.get(actor) || []).filter(row => row.token !== token)); };
  const retry = async () => {
    const actor = deps.actor(); if (!actor || draining || deps.enabled?.() === false) return;
    draining = true;
    try {
      while (load(actor).length) {
        const queued = load(actor)[0];
        if (deps.actor() !== actor || deps.enabled?.() === false) break;
        try { await deps.request(queued.fallback ? 'fallback' : 'finish', queued.fallback ? { ...queued.source, token: queued.token } : { token: queued.token }); remove(actor, queued.token); if (deps.actor() === actor) deps.emit({ pending: load(actor).length }); }
        catch { if (deps.actor() === actor) deps.emit({ pending: load(actor).length, error: 'Modificarea a fost salvată, dar notificarea colegilor nu este încă finalizată. Reîncearcă trimiterea.' }); break; }
      }
    } finally { draining = false; }
  };
  return {
    pending: () => deps.actor() ? load(deps.actor()).length : 0,
    retry,
    before: async (url: string, options: Options) => {
      const actor = deps.actor(); if (!actor || deps.enabled?.() === false) return;
      let body: Record<string, unknown> = {};
      try { body = typeof options.body === 'string' ? JSON.parse(options.body) : typeof FormData !== 'undefined' && options.body instanceof FormData ? Object.fromEntries(options.body.entries()) : options.body && typeof options.body === 'object' ? options.body as Record<string, unknown> : {}; } catch { return; }
      const match = /\/api\/collections\/(comenzi|calendar_entries)\/records\/([a-z0-9]{15})\/?$/.exec(new URL(url,'http://fixture.invalid').pathname);
      const source = productionMutation(url, options), sources: Source[] = [];
      const saved = match ? specifications.get(`${actor}:${match[1]}:${match[2]}`) : undefined;
      if (source) {
        const relevant = source.collection !== 'calendar_entries' || !saved || JSON.stringify(standaloneProductionProjection(saved)) !== JSON.stringify(standaloneProductionProjection({...saved,...body}));
        if (relevant) sources.push(source);
      }
      // Converted tasks retain their own preparation/history alongside the order's history.
      if (match?.[1] === 'comenzi' && options.method?.toUpperCase() === 'PATCH' && saved && ['manual_path','path_nas_print','planificare_resurse'].some(field=>field in body)) {
        const plans = saved.planificare_resurse;
        if (plans && typeof plans === 'object') for (const [operation, raw] of Object.entries(plans)) {
          const id = String(raw?.source_task_id || '');
          if (!/^[a-z0-9]{15}$/.test(id) || !operation.endsWith('__task_'+id)) continue;
          const before = linkedProductionOrder(saved,id), after = linkedProductionOrder({...saved,...body},id);
          const specs = (value: Record<string,unknown> | null) => value && [value.titlu,value.descriere,value.manual_path,value.path_nas_print,value.operator_details,value._taskMachine];
          if (after && JSON.stringify(specs(before)) !== JSON.stringify(specs(after))) sources.push({collection:'calendar_entries',id,data:{}});
        }
      }
      const captured: { actor: string; queued: Queued }[] = [];
      for (const source of sources) {
        source.data = { ...sourceHints.get(`${actor}:${source.collection}:${source.id}`), ...source.data };
        try { const prepared = await deps.request('prepare', source); if (prepared.token) captured.push({ actor, queued: { token: prepared.token, source, fallback: false } }); }
        catch { captured.push({ actor, queued: { token: deps.random(), source, fallback: true } }); }
      }
      if (captured.length) captures.set(options,captured);
    },
    after: (response: Response, data: unknown, options: Options) => {
      if (response.ok && data && typeof data === 'object') {
        const entries = Array.isArray((data as { items?: unknown[] }).items) ? (data as { items: unknown[] }).items : [data];
        for (const entry of entries) if (entry && typeof entry === 'object') {
          const row = entry as Record<string, unknown>;
          if (typeof row.id === 'string' && ['comenzi','calendar_entries'].includes(String(row.collectionName))) {
            const key = `${deps.actor()}:${row.collectionName}:${row.id}`;
            specifications.set(key,{...specifications.get(key),...row});
          }
          if (typeof row.id === 'string' && ['estimari','estimari_articole'].includes(String(row.collectionName))) sourceHints.set(`${deps.actor()}:${row.collectionName}:${row.id}`, Object.fromEntries(['comanda_id','articol_id'].filter(field => typeof row[field] === 'string').map(field => [field, row[field]])));
        }
      }
      const captured = captures.get(options); captures.delete(options);
      if (!captured || !response.ok) return;
      const id = data && typeof data === 'object' ? String((data as { id?: string }).id || '') : '';
      for (const capture of captured) {
      if (!capture.queued.source.id && id) capture.queued.source.id = id;
      const queue = load(capture.actor); if (!queue.some(item => item.token === capture.queued.token)) add(capture.actor, capture.queued);
      if (capture.actor === deps.actor()) { deps.emit({ pending: load(capture.actor).length }); void retry(); }
      }
    },
  };
}

export function installProductionRevisionTracking(pb: PocketBase) {
  if (typeof window === 'undefined') return;
  let storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
  try { storage = window.localStorage; }
  catch { storage = { getItem: () => null, setItem: () => { throw Error('Stocarea browserului este blocată.'); }, removeItem: () => {}, key: () => null, length: 0 }; }
  const enabled = () => runtimeAppFeaturesReady() && runtimeAppFeatureEnabled('productionRevisions');
  const tracker = createProductionRevisionTracker({
    enabled,
    actor: () => pb.authStore.record?.id || '', storage, random: () => crypto.randomUUID().replaceAll('-', '').slice(0, 15),
    emit: state => window.dispatchEvent(new CustomEvent('production-revision-outbox', { detail: state })),
    request: async (path, body) => {
      const response = await fetch(`/api/production-revisions/${path}`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${pb.authStore.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await response.json(); if (!response.ok) throw Error(data.error || 'Notificarea nu a fost trimisă.'); return data;
    },
  });
  const before = pb.beforeSend, after = pb.afterSend;
  const retry = () => { if (enabled()) void tracker.retry(); };
  pb.beforeSend = async (url, options) => { const result = before ? await before(url, options) : { url, options }; const nextUrl = result?.url || url, nextOptions = result?.options || options; if (enabled()) await tracker.before(nextUrl, nextOptions); return { url: nextUrl, options: nextOptions }; };
  pb.afterSend = async (response, data, options?: Options) => { const result = after ? await after(response, data, options!) : data; if (options) tracker.after(response, result, options); return result; };
  window.addEventListener('production-revision-retry', retry);
  window.addEventListener('focus', retry);
  window.addEventListener(APP_FEATURES_EVENT, retry);
  window.addEventListener('storage', event => { if (event.key?.startsWith('production-revision-outbox-v1:')) retry(); });
  window.setInterval(() => { if (document.visibilityState === 'visible') retry(); }, 30000);
  pb.authStore.onChange(retry);
  retry();
}
