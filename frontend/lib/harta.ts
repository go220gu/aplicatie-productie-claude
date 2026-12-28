import pb from '@/lib/pocketbase';
export * from './hartaText';
export async function apelHarta<T>(cale: string, corp?: object, signal?: AbortSignal): Promise<T> {
  const r = await fetch(`/api/harta/${cale}`, { method: corp ? 'POST' : 'GET', signal, headers: { Authorization: `Bearer ${pb.authStore.token}`, ...(corp ? { 'Content-Type': 'application/json' } : {}) }, body: corp && JSON.stringify(corp) }), d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Harta nu răspunde.'); return d as T;
}
let stare: Promise<{ disponibila: boolean; versiune: string; numere?: boolean }> | null = null;
export const stareaHartii = () => stare ??= fetch('/api/harta/stare', { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject(Error('Harta nu răspunde.'))).then(s => { if (!s.disponibila) stare = null; return s; }).catch(e => { stare = null; throw e; });
