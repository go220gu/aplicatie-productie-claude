import pb from '@/lib/pocketbase';

/** Apel către serverul aplicației; erorile ajung la utilizator în română, fără detalii tehnice. */
export async function apel<T = Record<string, unknown>>(cale: string, corp?: unknown, metoda = corp === undefined ? 'GET' : 'POST'): Promise<T> {
  let r: Response;
  try { r = await fetch(cale, { method: metoda, cache: 'no-store', headers: { Authorization: `Bearer ${pb.authStore.token}`, ...(corp !== undefined && !(corp instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) }, body: corp === undefined ? undefined : corp instanceof FormData ? corp : JSON.stringify(corp) }); }
  catch { throw new Error('Serverul nu răspunde. Verifică legătura la rețea și încearcă din nou.'); }
  const date = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(date?.error || 'Operația nu a reușit.'), { cod: r.status });
  return date as T;
}
export const comercial = <T = Record<string, unknown>>(cale: string, corp: unknown = {}) => apel<T>(`/api/comercial/${cale}`, corp);
export const trimiteFisiere = (cale: string, fisiere: File[]) => { const f = new FormData(); for (const x of fisiere) f.append('fisiere', x, x.name); return comercial(cale, f); };
export const mesajEroare = (e: unknown) => e instanceof Error && e.message ? e.message : 'Operația nu a reușit.';
