import { inCloud } from '@/lib/asistent/local';
import { CONSUM_ZERO, type Consum } from '@/lib/asistent/tarife';
import { EroareAI } from './furnizori';

type Obiect = Record<string, unknown>; type Fetch = typeof globalThis.fetch;
export type MesajLocal = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string; images?: string[]; tool_calls?: unknown[]; tool_name?: string; thinking?: string };
export type Unealta = { type: 'function'; function: { name: string; description: string; parameters: unknown } };
export type ModelInstalat = { id: string; gb: number; parametri: string; vede: boolean; unelte: boolean; gandeste: boolean };
const obiect = (v: unknown): Obiect => v && typeof v === 'object' && !Array.isArray(v) ? v as Obiect : {}, lista = (v: unknown) => Array.isArray(v) ? v : [], numar = (v: unknown) => Number(v) > 0 && Number.isFinite(Number(v)) ? Number(v) : 0;
const OPRITA = 'Analiza a fost oprită.';
export type Limita = 'gandit' | 'context' | 'text';
const LIMITA: Record<Limita, string> = {
  gandit: 'Modelul local s-a gândit prea mult și nu a mai ajuns să scrie răspunsul, nici după ce aplicația a reluat cererea. În Administrare → Cotații AI alege „Puțin” la „Cât se gândește” și încearcă din nou.',
  context: 'Cererea nu încape în memoria de lucru a modelului local, nici după ce aplicația a reluat-o pe scurt. Începe o discuție nouă și atașează numai fișierele necesare.',
  text: 'Modelul local a scris prea mult și nu a terminat, nici după ce aplicația i-a dat mai mult loc. Încearcă din nou, împarte produsul în părți mai mici sau alege alt model.',
};
/** S-a umplut locul de răspuns. `fel` spune din ce cauză, ca aplicația să știe cum reia cererea. */
export class EroareLimita extends EroareAI { constructor(public fel: Limita, consum?: Consum) { super(LIMITA[fel], consum); } }
export const FARA_LEGATURA = 'Ollama nu răspunde. Verifică dacă programul este pornit pe calculatorul cu placa video și dacă adresa este corectă.';

export class Ollama {
  constructor(private adresa: string, private fetch: Fetch = globalThis.fetch) {}
  private async cere(cale: string, corp?: unknown, semnal: AbortSignal = AbortSignal.timeout(15000), metoda?: string) {
    let r: Response; try { r = await this.fetch(`${this.adresa}${cale}`, { method: metoda || (corp === undefined ? 'GET' : 'POST'), ...(corp === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corp) }), signal: semnal, redirect: 'error' }); }
    catch (e) { throw new EroareAI(semnal.aborted && (e as Error)?.name !== 'TimeoutError' ? OPRITA : (e as Error)?.name === 'TimeoutError' ? 'Ollama nu a răspuns la timp.' : FARA_LEGATURA); }
    if (!r.ok) { const d = String(obiect(await r.json().catch(() => null)).error || ''); throw new EroareAI(r.status === 404 && /model/i.test(d) ? 'Modelul ales nu mai este instalat în Ollama. Descarcă-l din nou în Administrare → Cotații AI.' : /memory|allocate|VRAM/i.test(d) ? 'Modelul nu încape în memoria calculatorului. Alege unul mai mic sau închide programele care folosesc placa video.' : `Ollama a refuzat cererea.${d ? ` Mesajul lui: ${d.slice(0, 200)}` : ''}`); }
    return r;
  }
  private async json(cale: string, corp?: unknown, metoda?: string) { return obiect(await (await this.cere(cale, corp, undefined, metoda)).json().catch(() => null)); }
  async versiune() { const v = (await this.json('/api/version')).version; if (typeof v !== 'string') throw new EroareAI('La adresa aceasta răspunde alt program, nu Ollama.'); return v; }
  async detalii(model: string) { const d = await this.json('/api/show', { model }), c = lista(d.capabilities).map(String), g = lista(obiect(d.thinking).values); return { vede: c.includes('vision'), unelte: c.includes('tools'), gandeste: c.includes('thinking') || g.some(x => x !== false), cloud: inCloud(d) }; }
  /** Numai modelele care rulează aici; cele din cloudul Ollama nu se arată, fiindcă ar trimite datele afară. */
  async modele(): Promise<ModelInstalat[]> {
    const m = lista((await this.json('/api/tags')).models).map(obiect).filter(x => !inCloud(x)).slice(0, 60);
    return (await Promise.all(m.map(async x => { const id = String(x.name || x.model), d = await this.detalii(id).catch(() => ({ vede: false, unelte: false, gandeste: false, cloud: false })); return d.cloud ? [] : [{ id, gb: Math.round(numar(x.size) / 1e8) / 10, parametri: String(obiect(x.details).parameter_size || ''), vede: d.vede, unelte: d.unelte, gandeste: d.gandeste }]; }))).flat().sort((a, b) => a.id.localeCompare(b.id));
  }
  /** Cât din modelul pornit stă în placa video; restul merge pe procesor, mult mai încet. */
  async inPlaca(model: string): Promise<number | null> { const x = lista((await this.json('/api/ps')).models).map(obiect).find(y => y.name === model || y.model === model), t = numar(x?.size); return x && t ? Math.round(100 * Math.min(1, numar(x.size_vram) / t)) : null; }
  async sterge(model: string) { await this.cere('/api/delete', { model }, undefined, 'DELETE'); }
  /** Golește placa video înainte de o imagine: cele două modele nu încap împreună în 16 GB. */
  async elibereaza(model: string) { await this.json('/api/generate', { model, keep_alive: 0 }).catch(() => {}); }
  private async randuri(r: Response, f: (x: Obiect) => void, consum = () => CONSUM_ZERO) {
    const c = r.body!.getReader(), d = new TextDecoder(); let rest = '';
    const linie = (t: string) => { if (!t.trim()) return; let x: Obiect; try { x = obiect(JSON.parse(t)); } catch { throw new EroareAI('Răspunsul de la Ollama nu poate fi citit.', consum()); } if (x.error) throw new EroareAI(`Ollama s-a oprit. Mesajul lui: ${String(x.error).slice(0, 200)}`, consum()); f(x); };
    for (;;) { const { done, value } = await c.read(); rest += d.decode(value, { stream: !done }); const l = rest.split('\n'); rest = l.pop()!; l.forEach(linie); if (done) { linie(rest); return; } }
  }
  async descarca(model: string, progres: (t: { gata: number; total: number }) => void, semnal: AbortSignal) {
    const bucati = new Map<string, { gata: number; total: number }>(); let bine = false;
    try { await this.randuri(await this.cere('/api/pull', { model }, semnal), x => { if (x.status === 'success') bine = true; if (x.digest && numar(x.total)) { bucati.set(String(x.digest), { gata: numar(x.completed), total: numar(x.total) }); const t = [...bucati.values()]; progres({ gata: t.reduce((s, y) => s + y.gata, 0), total: t.reduce((s, y) => s + y.total, 0) }); } }); }
    catch (e) { if (e instanceof EroareAI) throw e; throw new EroareAI(semnal.aborted ? 'Descărcarea a fost oprită. O poți relua de unde a rămas.' : 'Descărcarea s-a întrerupt. Pornește-o din nou; continuă de unde a rămas.'); }
    if (!bine) throw new EroareAI('Descărcarea nu s-a terminat. Pornește-o din nou; continuă de unde a rămas.');
  }
  async intreaba(c: { model: string; mesaje: MesajLocal[]; context: number; schema?: unknown; unelte?: Unealta[]; gandeste?: boolean; maxim?: number; semnal: AbortSignal }): Promise<{ text: string; unelte: { nume: string; date: Obiect }[]; mesaj: MesajLocal; consum: Consum; viteza: number }> {
    let text = '', gand = '', final: Obiect = {}; const apeluri: unknown[] = [], consum = (): Consum => ({ ...CONSUM_ZERO, intrare: numar(final.prompt_eval_count), iesire: numar(final.eval_count) });
    const lucru = async (gandeste: boolean | undefined) => this.cere('/api/chat', { model: c.model, messages: c.mesaje, stream: true, keep_alive: '15m', ...(c.schema ? { format: c.schema } : {}), ...(c.unelte ? { tools: c.unelte } : {}), ...(gandeste === undefined ? {} : { think: gandeste }), options: { num_ctx: c.context, num_predict: c.maxim || 6000, temperature: c.schema ? .1 : .3 } }, c.semnal);
    try {
      await this.randuri(await lucru(c.gandeste), x => { const m = obiect(x.message); if (typeof m.content === 'string') text += m.content; if (typeof m.thinking === 'string') gand += m.thinking; apeluri.push(...lista(m.tool_calls)); if (x.done) final = x; }, consum);
    } catch (e) { if (e instanceof EroareAI) throw e; throw new EroareAI(c.semnal.aborted ? OPRITA : 'Răspunsul modelului local s-a întrerupt. Încearcă din nou.', consum()); }
    if (!final.done) throw new EroareAI(c.semnal.aborted ? OPRITA : 'Răspunsul modelului local s-a întrerupt. Încearcă din nou.', consum());
    if (final.done_reason === 'length' && !apeluri.length) throw new EroareLimita(numar(final.prompt_eval_count) + numar(final.eval_count) >= c.context * .97 ? 'context' : gand.trim() && !text.trim() ? 'gandit' : 'text', consum());
    return { text, unelte: apeluri.map(a => { const f = obiect(obiect(a).function); let d = f.arguments; if (typeof d === 'string') try { d = JSON.parse(d); } catch { d = {}; } return { nume: String(f.name || ''), date: obiect(d) }; }), mesaj: { role: 'assistant', content: text, ...(gand ? { thinking: gand } : {}), ...(apeluri.length ? { tool_calls: apeluri } : {}) }, consum: consum(), viteza: numar(final.eval_duration) ? Math.round(numar(final.eval_count) / (numar(final.eval_duration) / 1e9)) : 0 };
  }
}
