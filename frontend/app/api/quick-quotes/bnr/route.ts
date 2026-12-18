import { authenticate } from '@/lib/server/quickQuotesService';
import { fetchBnrRate } from '@/lib/bnrRate';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  let auth;
  try { auth = await authenticate(request); } catch { return Response.json({ error: 'Autentifică-te din nou.' }, { status: 401 }); }
  if (!auth.access.allowed) return Response.json({ error: 'Nu ai acces la cotații.' }, { status: 403 });
  try { return Response.json(await fetchBnrRate(), { headers: { 'Cache-Control': 'no-store' } }); }
  catch { return Response.json({ error: 'Cursul BNR nu a putut fi preluat. Cursul introdus manual a fost păstrat.' }, { status: 502 }); }
}
