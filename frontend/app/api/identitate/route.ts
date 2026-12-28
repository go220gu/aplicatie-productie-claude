import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';

/** Singurele date publice ale firmei: numele, sigla și dacă aplicația a fost configurată. */
export async function GET(request: Request) {
  const db = await workflowServerAccess.administrator().catch(() => null);
  if (!db) return Response.json({ error: 'Serverul pornește.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const settings = (await db.collection('app_settings').getList(1, 1, { fields: 'id,collectionId,collectionName,nume_firma,logo,configurat,limba' })).items[0];
  if (new URL(request.url).searchParams.has('sigla')) {
    if (!settings?.logo) return new Response(null, { status: 404 });
    const file = await fetch(db.files.getURL(settings, settings.logo));
    return new Response(file.body, { status: file.status, headers: { 'Content-Type': file.headers.get('content-type') || 'image/png', 'Cache-Control': 'private, max-age=300', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } });
  }
  return Response.json({ firma: settings?.nume_firma || '', sigla: settings?.logo ? `/api/identitate?sigla=${encodeURIComponent(settings.logo)}` : null, configurat: !!settings?.configurat, limba: settings?.limba === 'en' ? 'en' : 'ro' }, { headers: { 'Cache-Control': 'no-store' } });
}
