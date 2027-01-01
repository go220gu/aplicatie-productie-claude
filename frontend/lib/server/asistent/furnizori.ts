import Anthropic from '@anthropic-ai/sdk';
import { aduna, CAUTARI_MAX, CONSUM_ZERO, FURNIZORI, IESIRE_MAX, type Atentie, type Cloud, type Consum } from '@/lib/asistent/tarife';

export type FisierAI = { nume: string; tip: string; date?: string; text?: string };
export type MesajAI = { rol: 'user' | 'assistant'; text: string; fisiere?: FisierAI[] };
export type CerereAI = { furnizor: Cloud; cheie: string; model: string; atentie: Atentie; stabil: string; mesaje: MesajAI[]; schema?: Record<string, unknown>; web?: boolean };
export type RaspunsAI = { text: string; consum: Consum; surse: { adresa: string; titlu: string }[]; model: string };
/** Eroarea poartă consumul de până atunci: banii cheltuiți se văd și când răspunsul nu a ieșit bun. */
export class EroareAI extends Error { constructor(mesaj: string, public consum: Consum = CONSUM_ZERO) { super(mesaj); } }
const obiect = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}, lista = (v: unknown) => Array.isArray(v) ? v : [], numar = (v: unknown) => Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0;
const TIMP = 10 * 60000;
const mesajCod = (cod: number | undefined, f: Cloud, detaliu = '') => {
  const x = FURNIZORI[f];
  if (/credit|billing|quota|balance/i.test(detaliu)) return `Contul ${x.firma} nu mai are credit. Alimentează-l pe ${x.pagina}.`;
  if (cod === 401) return `Cheia ${x.nume} nu este acceptată. Administratorul o verifică în Administrare → Cotații AI.`;
  if (cod === 403) return `Contul ${x.firma} nu are acces la modelul ales. Alege alt model în Administrare → Cotații AI.`;
  if (cod === 404) return `Modelul ales nu există la ${x.firma}. Alege altul în Administrare → Cotații AI.`;
  if (cod === 413) return 'Fișierele sunt prea mari pentru o singură analiză.';
  if (cod === 429) return `${x.firma} a refuzat cererea: s-a atins o limită a contului. Încearcă peste câteva minute.`;
  if (cod === 400) return `${x.firma} nu a acceptat cererea.${detaliu ? ` Mesajul lor: ${detaliu.slice(0, 200)}` : ''}`;
  if (cod && cod >= 500) return `Serviciul ${x.firma} nu răspunde acum. Încearcă din nou peste câteva minute.`;
  return `Serverul firmei nu poate ajunge la ${x.firma}. Verifică legătura la internet.`;
};

async function claude(c: CerereAI, fetch: typeof globalThis.fetch): Promise<RaspunsAI> {
  const client = new Anthropic({ apiKey: c.cheie, authToken: null, baseURL: 'https://api.anthropic.com', timeout: TIMP, maxRetries: 1, fetch }); let consum = CONSUM_ZERO;
  const mesaje: Anthropic.MessageParam[] = c.mesaje.map(m => ({ role: m.rol, content: [...(m.fisiere || []).map((f): Anthropic.ContentBlockParam => f.text !== undefined ? { type: 'text', text: `Fișierul „${f.nume}”:\n${f.text}` } : f.tip === 'application/pdf' ? { type: 'document', title: f.nume, source: { type: 'base64', media_type: 'application/pdf', data: f.date! } } : { type: 'image', source: { type: 'base64', media_type: f.tip as 'image/png', data: f.date! } }), { type: 'text', text: m.text }] }));
  const surse = new Map<string, string>(), bucati: string[] = [];
  try {
    for (let tura = 0; ; tura++) {
      const r = await client.messages.stream({
        model: c.model, max_tokens: c.web ? 4000 + IESIRE_MAX / 2 : IESIRE_MAX, system: [{ type: 'text', text: c.stabil, ...(c.schema ? { cache_control: { type: 'ephemeral' as const } } : {}) }], messages: mesaje,
        output_config: { effort: c.atentie, ...(c.schema ? { format: { type: 'json_schema' as const, schema: c.schema } } : {}) },
        ...(c.web ? { tools: [{ type: 'web_search_20260318' as const, name: 'web_search' as const, max_uses: CAUTARI_MAX, allowed_callers: ['direct' as const], user_location: { type: 'approximate' as const, country: 'RO' } }] } : {}),
      }).finalMessage();
      const u = r.usage; consum = aduna(consum, { intrare: numar(u.input_tokens), iesire: numar(u.output_tokens), scris: numar(u.cache_creation_input_tokens), citit: numar(u.cache_read_input_tokens), cautari: numar(u.server_tool_use?.web_search_requests) });
      for (const b of r.content) {
        if (b.type === 'web_search_tool_result') for (const x of lista(b.content).map(obiect)) if (typeof x.url === 'string') surse.set(x.url, String(x.title || ''));
        if (b.type === 'text') { bucati.push(b.text); for (const x of lista(b.citations).map(obiect)) if (typeof x.url === 'string') surse.set(x.url, String(x.title || '')); }
      }
      if (r.stop_reason === 'pause_turn' && tura < 3) { mesaje.push({ role: 'assistant', content: r.content }); continue; }
      if (r.stop_reason === 'refusal') throw new EroareAI('Claude a refuzat această cerere. Reformulează sau scoate fișierul care poate crea probleme.', consum);
      if (r.stop_reason === 'max_tokens' || r.stop_reason === 'model_context_window_exceeded') throw new EroareAI('Răspunsul este prea lung. Împarte cererea pe mai puține articole.', consum);
      if (r.stop_reason !== 'end_turn') throw new EroareAI('Claude nu a terminat răspunsul. Încearcă din nou.', consum);
      return { text: c.schema ? bucati[bucati.length - 1] || '' : bucati.join(''), consum, surse: [...surse].map(([adresa, titlu]) => ({ adresa, titlu })), model: r.model };
    }
  } catch (e) {
    if (e instanceof EroareAI) throw e;
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new EroareAI('Claude nu a răspuns în 10 minute. Încearcă o cerere mai scurtă.', consum);
    if (e instanceof Anthropic.APIError) throw new EroareAI(mesajCod(e.status, 'claude', String(obiect(obiect(e.error).error).message || '')), consum);
    throw new EroareAI('Răspunsul de la Claude s-a întrerupt. Încearcă din nou.', consum);
  }
}
async function openai(c: CerereAI, fetch: typeof globalThis.fetch): Promise<RaspunsAI> {
  const input = c.mesaje.map(m => m.rol === 'assistant' ? { role: 'assistant', content: m.text } : { role: 'user', content: [...(m.fisiere || []).map(f => f.text !== undefined ? { type: 'input_text', text: `Fișierul „${f.nume}”:\n${f.text}` } : f.tip === 'application/pdf' ? { type: 'input_file', filename: f.nume, file_data: `data:${f.tip};base64,${f.date}` } : { type: 'input_image', image_url: `data:${f.tip};base64,${f.date}`, detail: 'auto' }), { type: 'input_text', text: m.text }] });
  let r: Response, d: Record<string, unknown>;
  try {
    r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { Authorization: `Bearer ${c.cheie}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(TIMP), body: JSON.stringify({
      model: c.model, store: false, instructions: c.stabil, input, max_output_tokens: c.web ? 4000 + IESIRE_MAX / 2 : IESIRE_MAX, reasoning: { effort: c.atentie },
      ...(c.schema ? { text: { format: { type: 'json_schema', name: 'raspuns', strict: true, schema: c.schema } } } : {}),
      ...(c.web ? { tools: [{ type: 'web_search', search_context_size: 'medium', user_location: { type: 'approximate', country: 'RO' } }], max_tool_calls: CAUTARI_MAX, include: ['web_search_call.action.sources'] } : {}),
    }) }); d = obiect(await r.json().catch(() => null));
  } catch (e) { throw new EroareAI((e as Error)?.name === 'TimeoutError' ? 'ChatGPT nu a răspuns în 10 minute. Încearcă o cerere mai scurtă.' : mesajCod(undefined, 'openai')); }
  if (!r.ok) throw new EroareAI(mesajCod(r.status, 'openai', String(obiect(d.error).message || '')));
  const u = obiect(d.usage), det = obiect(u.input_tokens_details), citit = numar(det.cached_tokens), scris = numar(det.cache_write_tokens), iesiri = lista(d.output).map(obiect);
  const consum: Consum = { intrare: Math.max(0, numar(u.input_tokens) - citit - scris), iesire: numar(u.output_tokens), scris, citit, cautari: iesiri.filter(x => x.type === 'web_search_call' && (obiect(x.action).type ?? 'search') === 'search').length };
  const continut = iesiri.filter(x => x.type === 'message').flatMap(x => lista(x.content).map(obiect)), surse = new Map<string, string>();
  for (const x of iesiri) for (const y of lista(obiect(x.action).sources).map(obiect)) if (typeof y.url === 'string') surse.set(y.url, String(y.title || ''));
  for (const x of continut) for (const y of lista(x.annotations).map(obiect)) if (typeof y.url === 'string') surse.set(y.url, String(y.title || ''));
  if (continut.some(x => x.type === 'refusal')) throw new EroareAI('ChatGPT a refuzat această cerere. Reformulează sau scoate fișierul care poate crea probleme.', consum);
  if (d.status !== 'completed') throw new EroareAI(obiect(d.incomplete_details).reason === 'max_output_tokens' ? 'Răspunsul este prea lung. Împarte cererea pe mai puține articole.' : 'ChatGPT nu a terminat răspunsul. Încearcă din nou.', consum);
  return { text: continut.filter(x => x.type === 'output_text').map(x => String(x.text || '')).join(''), consum, surse: [...surse].map(([adresa, titlu]) => ({ adresa, titlu })), model: String(d.model || c.model) };
}
export const intreaba = (c: CerereAI, fetch: typeof globalThis.fetch = globalThis.fetch) => c.furnizor === 'claude' ? claude(c, fetch) : openai(c, fetch);
export function dinJson(r: RaspunsAI): unknown { try { return JSON.parse(r.text); } catch { throw new EroareAI('Răspunsul AI nu are forma cerută. Încearcă din nou.', r.consum); } }

/** Verifică numai dacă furnizorul acceptă cheia și modelul; nu consumă tokeni. */
export async function verificaCheia(furnizor: Cloud, cheie: string, model: string, fetch: typeof globalThis.fetch = globalThis.fetch) {
  if (furnizor === 'claude') { try { await new Anthropic({ apiKey: cheie, authToken: null, baseURL: 'https://api.anthropic.com', timeout: 15000, maxRetries: 0, fetch }).models.retrieve(model); } catch (e) { throw new EroareAI(e instanceof Anthropic.APIError ? mesajCod(e.status, furnizor) : mesajCod(undefined, furnizor)); } return; }
  let r: Response; try { r = await fetch(`https://api.openai.com/v1/models/${encodeURIComponent(model)}`, { headers: { Authorization: `Bearer ${cheie}` }, signal: AbortSignal.timeout(15000) }); } catch { throw new EroareAI(mesajCod(undefined, furnizor)); }
  if (!r.ok) throw new EroareAI(mesajCod(r.status, furnizor));
}
/** Serverul local de imagini (stable-diffusion.cpp) vorbește la fel ca OpenAI, dar stă în firmă și nu cere cheie. */
export async function imagineAI(cheie: string, p: { model: string; text: string; calitate: string; format: string; referinte: FisierAI[]; local?: { adresa: string; semnal: AbortSignal } }, fetch: typeof globalThis.fetch = globalThis.fetch) {
  const campuri = { ...(p.local ? {} : { model: p.model, quality: p.calitate }), prompt: p.text, size: p.format, n: 1, output_format: 'jpeg', output_compression: 88 }, headers: Record<string, string> = p.local ? {} : { Authorization: `Bearer ${cheie}` }; let body: string | FormData;
  if (p.referinte.length) { body = new FormData(); for (const [k, v] of Object.entries(campuri)) body.set(k, String(v)); for (const f of p.referinte) body.append('image[]', new Blob([new Uint8Array(Buffer.from(f.date!, 'base64'))], { type: f.tip }), f.nume); }
  else { headers['Content-Type'] = 'application/json'; body = JSON.stringify(campuri); }
  let r: Response; try { r = await fetch(`${p.local?.adresa || 'https://api.openai.com'}/v1/images/${p.referinte.length ? 'edits' : 'generations'}`, { method: 'POST', headers, body, signal: p.local?.semnal || AbortSignal.timeout(300000), redirect: 'error' }); } catch { throw new EroareAI(p.local ? p.local.semnal.aborted ? 'Imaginea a fost oprită.' : 'Programul de imagini nu răspunde. Verifică dacă este pornit pe calculatorul cu placa video.' : mesajCod(undefined, 'openai')); }
  const d = obiect(await r.json().catch(() => null)); if (!r.ok) throw new EroareAI(p.local ? `Programul de imagini a refuzat cererea.${d.error ? ` Mesajul lui: ${String(obiect(d.error).message || d.error).slice(0, 200)}` : ''}` : mesajCod(r.status, 'openai', String(obiect(d.error).message || '')));
  const u = obiect(d.usage), det = obiect(u.input_tokens_details), date = obiect(lista(d.data)[0]).b64_json; if (typeof date !== 'string') throw new EroareAI('Imaginea nu a putut fi citită. Încearcă din nou.');
  return { imagine: Buffer.from(date, 'base64'), text: numar(det.text_tokens), imagini: numar(det.image_tokens), iesire: numar(u.output_tokens) };
}
