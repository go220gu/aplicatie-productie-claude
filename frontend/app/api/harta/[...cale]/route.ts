import { gzipSync } from 'node:zlib';
import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { adresaPunctului, cauta, fisierHarta, gaseste, placa, stareHarta, traseu } from '@/lib/server/harta';
export const runtime = 'nodejs';
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
type Ctx = { params: Promise<{ cale: string[] }> };
// Plăcile sunt date publice OpenStreetMap; căutarea și traseele, care ocupă serverul, cer autentificare.
const autentificat = (r: Request) => workflowServerAccess.authenticate(r).catch(() => null);
const fix = (corp: Uint8Array, tip: string) => new Response(gzipSync(corp, { level: 5 }), { headers: { 'Content-Type': tip, 'Content-Encoding': 'gzip', 'Cache-Control': 'public, max-age=604800' } });
export async function GET(request: Request, { params }: Ctx) {
  const [fel, ...rest] = (await params).cale, s = stareHarta(); if (fel === 'stare') return reply(s); if (!s.disponibila) return reply({ error: 'Harta României nu este instalată.' }, 404);
  if (fel === 'placa' && (rest[0] === 'fond' || rest[0] === 'drumuri' || rest[0] === 'numere') && rest.length === 4 && rest.slice(1).every(x => /^\d{1,6}$/.test(x))) { const d = await placa(rest[0], +rest[1], +rest[2], +rest[3]).catch(() => null); return d ? fix(new Uint8Array(d), 'application/x-protobuf') : new Response(null, { status: 204, headers: { 'Cache-Control': 'public, max-age=86400' } }); }
  if (fel === 'locuri.json' || fel === 'limite.json') return fix(fisierHarta(fel), 'application/geo+json');
  if (fel === 'cauta') { if (!await autentificat(request)) return reply({ error: 'Autentificarea este necesară.' }, 401); return reply({ rezultate: cauta((new URL(request.url).searchParams.get('q') || '').slice(0, 200)) }); }
  if (fel === 'adresa') { if (!await autentificat(request)) return reply({ error: 'Autentificarea este necesară.' }, 401); return reply({ adresa: await adresaPunctului(request.url) }); }
  return reply({ error: 'Necunoscut.' }, 404);
}
export async function POST(request: Request, { params }: Ctx) {
  const [fel] = (await params).cale; if (!await autentificat(request)) return reply({ error: 'Autentificarea este necesară.' }, 401); if (!stareHarta().disponibila) return reply({ error: 'Harta României nu este instalată.' }, 404);
  const corp = await request.json().catch(() => null) as { adrese?: unknown } | null, adrese = Array.isArray(corp?.adrese) ? corp.adrese.map(a => String(a).slice(0, 400)) : []; if (!adrese.length || adrese.length > 40) return reply({ error: 'Trimite între una și 40 de adrese.' }, 400);
  const puncte = adrese.map(gaseste); if (fel === 'puncte') return reply({ puncte }); if (fel !== 'traseu') return reply({ error: 'Necunoscut.' }, 404);
  // Adresele negăsite se sar, iar interfața spune care sunt.
  const bune = puncte.flatMap((p, i) => p ? [i] : []); return reply({ puncte, folosite: bune, traseu: bune.length > 1 ? traseu(bune.map(i => puncte[i]!)) : null });
}
