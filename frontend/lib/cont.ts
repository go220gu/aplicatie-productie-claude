import type { ClientResponseError, RecordModel } from 'pocketbase';
import pb from '@/lib/pocketbase';
/** Operațiile contului propriu; mesajele de eroare vin gata scrise de la server. */
export async function cont<T = { ok: boolean }>(cale: string, corp: Record<string, unknown>): Promise<T> {
  try { return await pb.send<T>(`/api/craftelis/cont/${cale}`, { method: 'POST', body: corp, requestKey: null }); }
  catch (e) { const x = e as ClientResponseError; throw new Error(x.status === 0 ? 'Serverul nu răspunde.' : x.response?.message || 'Operația nu a reușit.'); }
}
export type StareCont = { email: boolean; ceruta: string; lipseste: boolean };
export const codLipsa = (e: unknown) => { const x = e as ClientResponseError, c = x?.response?.data?.cod?.code; return c === 'cod_necesar' ? 'necesar' : c === 'cod_gresit' ? 'gresit' : null; };
export type Autentificare = { token: string; record: RecordModel };
