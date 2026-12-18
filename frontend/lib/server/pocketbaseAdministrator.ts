import type PocketBase from 'pocketbase';
import type { RecordModel, SendOptions } from 'pocketbase';
import { createHash } from 'node:crypto';

type Configuration = { url: string; email: string; password: string };
type Session = { token: string; record: RecordModel; expiresAt: number };
type Entry = { key: string; session?: Session; pending?: Promise<Session>; failedUntil?: number };
const fingerprint = (config: Configuration) => createHash('sha256').update(JSON.stringify([config.url, config.email, config.password])).digest('hex');

/** Process-local technical token only. Actor sessions and permission results are never cached here. */
export function createPocketBaseAdministrator({ configuration, createClient, clock = Date.now, ttlMs = 5 * 60000, failureCooldownMs = 5000 }: {
  configuration: () => Configuration; createClient: (url: string) => PocketBase; clock?: () => number; ttlMs?: number; failureCooldownMs?: number;
}) {
  let current: Entry | undefined;
  const sessionFor = (entry: Entry, config: Configuration, rejected?: Session): Promise<Session> => {
    if (rejected && entry.session === rejected) entry.session = undefined;
    if (entry.session && entry.session.expiresAt > clock()) return Promise.resolve(entry.session);
    if (entry.pending) return entry.pending;
    if ((entry.failedUntil || 0) > clock()) return Promise.reject(new Error('Autentificarea serverului în PocketBase nu a reușit.'));
    const pending = (async () => {
      try {
        const client = createClient(config.url);
        const auth = await client.collection('_superusers').authWithPassword(config.email, config.password, { requestKey: null });
        if (!auth.token || !client.authStore.isValid) throw new Error('Invalid technical session');
        const payload = JSON.parse(Buffer.from(auth.token.split('.')[1], 'base64url').toString('utf8'));
        const expiration = Number(payload.exp) * 1000;
        if (!Number.isFinite(expiration) || expiration <= clock()) throw new Error('Expired technical session');
        const session = { token: auth.token, record: structuredClone(auth.record), expiresAt: Math.min(clock() + ttlMs, expiration - 30000) };
        entry.session = session; entry.failedUntil = undefined;
        return session;
      } catch {
        entry.session = undefined; entry.failedUntil = clock() + failureCooldownMs;
        throw new Error('Autentificarea serverului în PocketBase nu a reușit.');
      }
    })();
    entry.pending = pending;
    void pending.finally(() => { if (entry.pending === pending) entry.pending = undefined; }).catch(() => {});
    return pending;
  };
  return async function administrator(): Promise<PocketBase> {
    const config = configuration(), key = fingerprint(config);
    if (!current || current.key !== key) current = { key };
    const entry = current;
    let session = await sessionFor(entry, config);
    const unchanged = () => current === entry && fingerprint(configuration()) === key;
    if (!unchanged()) throw new Error('Configurația PocketBase s-a schimbat. Reîncearcă cererea.');
    const client = createClient(config.url);
    client.authStore.save(session.token, structuredClone(session.record));
    const send = client.send.bind(client);
    client.send = async <T>(path: string, options: SendOptions): Promise<T> => {
      const usedSession = session;
      try { return await send<T>(path, options); }
      catch (error) {
        const failure = error as { status?: number; isAbort?: boolean };
        if (Number(failure.status) !== 401 || failure.isAbort || options.signal?.aborted) throw error;
        // JSON and FormData can be replayed after an authentication rejection; streams cannot.
        const body = options.body as { getReader?: unknown; pipe?: unknown } | undefined;
        if (typeof body?.getReader === 'function' || typeof body?.pipe === 'function' || !unchanged()) throw error;
        session = await sessionFor(entry, config, usedSession);
        if (!unchanged()) throw new Error('Configurația PocketBase s-a schimbat. Reîncearcă cererea.');
        client.authStore.save(session.token, structuredClone(session.record));
        const headers = new Headers(options.headers); headers.delete('authorization');
        try { return await send<T>(path, { ...options, headers: Object.fromEntries(headers.entries()) }); }
        catch (retryError) {
          if (Number((retryError as { status?: number }).status) === 401 && entry.session === session) {
            entry.session = undefined; entry.failedUntil = clock() + failureCooldownMs;
          }
          throw retryError;
        }
      }
    };
    return client;
  };
}
