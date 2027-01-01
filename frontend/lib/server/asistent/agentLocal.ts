import { calculeaza, cauta, comparaFormate, pieseCutie } from '@/lib/asistent/cautare';
import { citesteConstructie, corp, gabarit, SCHEMA_CONSTRUCTIE, type Constructie } from '@/lib/asistent/constructie';
import { amprenta, citestePropunere, l, liniiNomenclator, o, unitate, type Nomenclator, type Propunere } from '@/lib/asistent/propunere';
import { cereWeb, reguliActive, type QuickQuoteRules } from '@/lib/asistent/reguli';
import { aduna, CONSUM_ZERO, type Consum } from '@/lib/asistent/tarife';
import { verificaConstructie, verificaRanduri } from '@/lib/asistent/verificari';
import { formatsFor, parseSheetSize } from '@/lib/catalogMateriale';
import { EroareAI, type FisierAI, type MesajAI } from './furnizori';
import { inLimba, instructiuniConstructie, instructiuniLocal, PROMPT_IMAGINE } from './instructiuni';
import { EroareLimita, type MesajLocal, type Ollama, type Unealta } from './ollama';
import { paginiPdf } from './pdf';

type Obiect = Record<string, unknown>;
export type Pas = { fel: string; text: string };
export type Lucru = { ollama: Ollama; model: string; context: number; gandeste: boolean | undefined; vede: boolean; unelte: boolean; limba?: unknown; semnal: AbortSignal; pas: (t: string) => void };
const obiect = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Obiect : {}, lista = (v: unknown) => Array.isArray(v) ? v : [], sir = (v: unknown, n = 300) => typeof v === 'string' ? v.trim().slice(0, n) : '', nr = (v: unknown) => Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0;
const s = { type: 'string' }, n = { type: 'number' }, b = { type: 'boolean' }, piese = l(o({ nume: s, latime: n, inaltime: n, bucati: n, rotire: b }));
export const SCHEMA_PLAN = o({ raspuns: s, intrebari: l(s), ipoteze: l(s), articole: l(o({ articol: s, anterior: n, schimbat: b, nume: s, um: s, cantitate: n, descriere: s, cauta_materiale: l(s), cauta_procese: l(s), cauta_produs: s })) });
export const SCHEMA_ARTICOL = o({ produs: s, descriere: s, randuri: l(o({ sectiune: { type: 'string', enum: ['materiale', 'procese', 'ambalare'] }, ref: s, format: s, nume: s, um: s, cantitate: n, odata: b, calcul: s, sigur: b, piese, margine: n, distanta: n })) });
const SCHEMA_REZUMAT = o({ raspuns: s, reguli: l(o({ cod: s, aplicata: b, cum: s })), intrebari: l(s) }), SCHEMA_PROMPT = o({ prompt: s });
const unealta = (name: string, description: string, properties: Obiect, required = Object.keys(properties)): Unealta => ({ type: 'function', function: { name, description, parameters: { type: 'object', properties, required } } }), text = (d: string) => ({ type: 'string', description: d }), cifra = (d: string) => ({ type: 'number', description: d });
const CALCULATOR = unealta('calculeaza', 'Calculator. Folosește-l pentru orice înmulțire, împărțire sau suprafață.', { expresie: text('de exemplu 2*(600+1800)/1000') });
const CUTIE = unealta('piese_cutie', 'Dă piesele unei cutii, casete sau ale unui corp de mobilier, cu grosimea scăzută la îmbinări și cu poziția x, y, z a fiecăreia, în milimetri.', { latime: cifra('mm'), inaltime: cifra('mm'), adancime: cifra('mm'), grosime: cifra('grosimea plăcii, mm'), fata: b, spate: b, fund: b, capac: b, polite: cifra('câte polițe în interior, 0 dacă nu are') });
const UNELTE: Unealta[] = [
  unealta('cauta_materiale', 'Caută în Magazia firmei materiale și ambalaje după denumire și grosime. Dă codurile m și formatele f.', { text: text('de exemplu: pvc expandat 5 mm') }),
  unealta('cauta_procese', 'Caută în lista de procese și manoperă a firmei. Dă codurile p, unitatea și tariful.', { text: text('de exemplu: debitare cnc') }),
  unealta('cauta_produse', 'Caută produse standardizate ale firmei, cu consumul gata calculat. Dă codurile s.', { text: s }),
  unealta('lucrari_asemanatoare', 'Arată ce materiale și procese s-au folosit la lucrări vechi asemănătoare.', { text: text('denumirea produsului') }),
  unealta('incadreaza', 'Calculează câte coli ies pentru niște piese, pe fiecare format al unui material.', { material: text('codul m'), tiraj: n, piese, margine: n, distanta: n }, ['material', 'tiraj', 'piese']), CUTIE, CALCULATOR,
];

/** Imaginile și textele atașate, cât încap în memoria modelului. Ce rămâne pe dinafară se spune, nu se pierde pe tăcute. */
export async function pregatesteFisiere(f: FisierAI[], l: Pick<Lucru, 'context' | 'vede'>): Promise<{ imagini: string[]; text: string; lipsa: string[] }> {
  let locuri = l.vede ? l.context >= 32768 ? 6 : l.context >= 24576 ? 4 : 2 : 0, litere = Math.round(l.context * .9); const imagini: string[] = [], texte: string[] = [], lipsa: string[] = [];
  const pune = (nume: string, t: string) => { if (!t) return; if (!litere) { lipsa.push(`textul din „${nume}”`); return; } const x = t.slice(0, litere); litere -= x.length; texte.push(`Fișierul „${nume}”:\n${x}`); if (x.length < t.length) lipsa.push(`o parte din textul din „${nume}”`); };
  for (const x of f) {
    if (x.text !== undefined) pune(x.nume, x.text);
    else if (x.tip === 'application/pdf') {
      const p = await paginiPdf(Buffer.from(x.date!, 'base64'), locuri).catch(() => { throw new EroareAI(`„${x.nume}” nu a putut fi citit. Trimite paginile necesare ca imagini.`); }), cuImagine = p.filter(y => y.imagine); imagini.push(...cuImagine.map(y => y.imagine)); locuri -= cuImagine.length;
      pune(x.nume, p.map((y, i) => y.text && `[pagina ${i + 1}] ${y.text}`).filter(Boolean).join('\n')); if (cuImagine.length < p.length && p.some(y => !y.imagine && y.text.length < 200)) lipsa.push(l.vede ? `desenele de la pagina ${cuImagine.length + 1} încolo din „${x.nume}”` : `desenele din „${x.nume}”`);
    } else if (locuri) { imagini.push(x.date!); locuri--; } else lipsa.push(`imaginea „${x.nume}”`);
  }
  return { imagini, text: texte.join('\n\n'), lipsa };
}
class Conversatie {
  consum: Consum = CONSUM_ZERO; viteza = 0; private gandeste: boolean | undefined;
  constructor(public l: Lucru, private unelte: Unealta[], private ruleaza: (nume: string, d: Obiect) => Promise<string>, private peLimita: (t: string) => void = () => {}) { this.gandeste = l.gandeste; }
  private async cere(x: Omit<Parameters<Ollama['intreaba']>[0], 'model' | 'context' | 'semnal'>) { try { const r = await this.l.ollama.intreaba({ model: this.l.model, context: this.l.context, semnal: this.l.semnal, ...x }); this.consum = aduna(this.consum, r.consum); this.viteza = r.viteza || this.viteza; return r; } catch (e) { if (e instanceof EroareAI) { this.consum = aduna(this.consum, e.consum); throw e instanceof EroareLimita ? new EroareLimita(e.fel, this.consum) : new EroareAI(e.message, this.consum); } throw e; } }
  /** Modelul cere unelte, aplicația le rulează. Se oprește singur sau după câteva ture, ca să nu se învârtă în cerc.
   *  Dacă gândul îi umple tot locul, tura se reia fără gândire; dacă nici așa nu termină, se trece la scrierea rândurilor cu ce s-a aflat. */
  async cerceteaza(m: MesajLocal[], ture = 5) {
    if (!this.l.unelte) return; const facute = new Set<string>();
    for (let t = 0; t < ture; t++) {
      const tura = () => this.cere({ mesaje: m, unelte: this.unelte, gandeste: this.gandeste, maxim: Math.max(4000, Math.min(8000, Math.round(this.l.context / 4))) }); let r: Awaited<ReturnType<typeof tura>>;
      try { r = await tura(); } catch (e) { if (!(e instanceof EroareLimita)) throw e; if (!this.gandeste || e.fel === 'context') { this.peLimita('a trecut direct la scris'); return; } this.gandeste = false; this.peLimita('fără să se mai gândească'); t--; continue; }
      m.push({ ...r.mesaj, thinking: undefined }); if (!r.unelte.length) return;
      for (const [i, u] of r.unelte.entries()) { const cheie = `${u.nume}${JSON.stringify(u.date)}`; let c: string; if (i >= 6) c = 'Prea multe cereri odată.'; else if (facute.has(cheie)) c = 'Ai cerut deja asta; folosește rezultatul de mai sus.'; else { facute.add(cheie); try { c = await this.ruleaza(u.nume, u.date); } catch (e) { c = `Nu a mers: ${e instanceof Error ? e.message : 'eroare'}`; } } m.push({ role: 'tool', tool_name: u.nume, content: c.slice(0, 6000) }); }
    }
  }
  /** Răspuns în forma cerută. Dacă JSON-ul e stricat, mai încearcă o dată; dacă s-a umplut locul, reia cu loc dublu și cere un răspuns mai scurt. */
  async scrie(m: MesajLocal[], schema: unknown, maxim = 6000): Promise<Obiect> {
    let mesaje = m, loc = maxim, limita = false;
    for (let stricate = 0; ;) {
      let text: string;
      try { text = (await this.cere({ mesaje, schema, maxim: loc, ...(this.l.gandeste === undefined ? {} : { gandeste: false }) })).text; }
      catch (e) {
        if (!(e instanceof EroareLimita) || limita) throw e; limita = true; loc = Math.max(maxim, Math.min(maxim * 2, Math.round(this.l.context / 2))); this.peLimita(e.fel === 'context' ? 'mai pe scurt' : 'cu mai mult loc');
        // Când memoria e plină, ies întâi căutările din uneltele aplicației; listele și cererea rămân.
        mesaje = [...(e.fel === 'context' ? m.filter(x => x.role !== 'tool' && !x.tool_calls) : m), { role: 'user', content: 'Răspunsul a fost prea lung și s-a tăiat. Scrie-l din nou, complet, dar mai scurt: fără repetări, cu explicații de cel mult opt cuvinte.' }]; continue;
      }
      try { const d = JSON.parse(text.replace(/^\s*```(?:json)?|```\s*$/g, '')); if (d && typeof d === 'object' && !Array.isArray(d)) { m.push({ role: 'assistant', content: text }); return d; } } catch { /* Se mai cere o dată. */ }
      if (stricate++) throw new EroareAI('Modelul local nu a dat răspunsul în forma cerută. Încearcă din nou sau alege alt model.', this.consum);
    }
  }
}
const scriePiese = (v: unknown) => lista(v).map(obiect).map(p => ({ nume: sir(p.nume, 80), latime: nr(p.latime), inaltime: nr(p.inaltime), bucati: Math.round(nr(p.bucati)), rotire: p.rotire !== false })).filter(p => p.latime && p.inaltime && p.bucati);
const cutie = (d: Obiect) => JSON.stringify(pieseCutie({ latime: nr(d.latime), inaltime: nr(d.inaltime), adancime: nr(d.adancime), grosime: nr(d.grosime), capac: d.capac !== false, fund: d.fund !== false, fata: d.fata === true, spate: d.spate !== false, polite: nr(d.polite) }));

export type CerereLocala = { context: string; intrebare: string; fisiere: FisierAI[]; istoric: MesajAI[]; anterior: unknown; n: Nomenclator; r: QuickQuoteRules; coduri: { cod: string; id: string }[]; vechi: (text: string) => Promise<string[]> };
export async function cotatieLocala(lucru: Lucru, x: CerereLocala) {
  const toate = reguliActive(x.r), active = toate.filter(r => r.regula !== 'webPrices'), linii = liniiNomenclator(x.n, x.r), pasi: Pas[] = [], ctx = { nomenclator: x.n, reguli: x.r, articole: x.coduri, surse: [] as string[] };
  const gaseste = (t: string, zona: 'materiale' | 'procese' | 'produse', cate = 12) => zona === 'materiale' ? cauta(t, x.r.ignoreWarehouse ? [] : x.n.materials, m => m.nume, cate).map(y => linii.materiale[y.i]) : zona === 'procese' ? cauta(t, x.n.processes, p => p.nume, cate).map(y => linii.procese[y.i]) : cauta(t, x.n.produse, p => `${p.nume} ${p.descriere}`, cate).map(y => linii.produse[y.i]);
  const c = new Conversatie(lucru, UNELTE, async (nume, d) => {
    const t = sir(d.text, 200), zona = ({ cauta_materiale: 'materiale', cauta_procese: 'procese', cauta_produse: 'produse' } as const)[nume as 'cauta_materiale'];
    if (zona) { const r = zona === 'materiale' && x.r.ignoreWarehouse ? [] : gaseste(t, zona); pasi.push({ fel: zona, text: `${t} (${r.length})` }); return r.join('\n') || 'Nimic potrivit. Încearcă alt cuvânt sau lasă „ref” gol și scrie denumirea tehnică.'; }
    if (nume === 'lucrari_asemanatoare') { const r = await x.vechi(t); pasi.push({ fel: 'lucrari', text: `${t} (${r.length})` }); return r.join('\n\n') || 'Nicio lucrare asemănătoare.'; }
    if (nume === 'incadreaza') {
      const m = x.n.materials[Number(sir(d.material).match(/^m(\d+)$/i)?.[1]) - 1], p = scriePiese(d.piese), tiraj = Math.max(1, Math.round(nr(d.tiraj))); if (!m) throw new Error('Codul materialului nu există.'); if (!p.length) throw new Error('Dă cel puțin o piesă cu dimensiuni în milimetri.');
      const r = comparaFormate(m, x.n, p.map(y => ({ ...y, bucati: y.bucati * tiraj })), nr(d.margine), nr(d.distanta)); pasi.push({ fel: 'incadrare', text: m.nume }); return r.slice(0, 8).map(y => `${y.cod} ${y.format.nume}: ${y.coli} coli, ${y.utilizare}% folosit`).join('\n') || 'Piesele nu încap pe niciun format al materialului.';
    }
    if (nume === 'piese_cutie') { pasi.push({ fel: 'cutie', text: [d.latime, d.inaltime, d.adancime].map(nr).join(' × ') }); return cutie(d); }
    if (nume === 'calculeaza') { const r = calculeaza(sir(d.expresie)); pasi.push({ fel: 'calcul', text: `${sir(d.expresie, 80)} = ${r}` }); return String(r); }
    return 'Unealta nu există.';
  }, t => pasi.push({ fel: 'limita', text: t }));
  lucru.pas('Citește cererea'); const f = await pregatesteFisiere(x.fisiere, lucru), vechiArt = lista(obiect(x.anterior).articole).map(obiect), valabil = obiect(x.anterior).amprenta === amprenta(x.n);
  const baza: MesajLocal[] = [{ role: 'system', content: inLimba(instructiuniLocal(active), lucru.limba) }, ...x.istoric.slice(-6).map((m): MesajLocal => ({ role: m.rol, content: m.text.slice(0, 3000) })),
    { role: 'user', ...(f.imagini.length ? { images: f.imagini } : {}), content: `${x.context}${f.text ? `\n\n${f.text}` : ''}${vechiArt.length ? `\n\nPROPUNEREA DE ACUM:\n${vechiArt.map((a, i) => `${i + 1}. ${a.nume} × ${a.cantitate}: ${lista(a.randuri).map(obiect).map(r => `${r.nume || r.ref}${nr(r.cantitate) ? ` ${r.cantitate} ${r.um || ''}` : ''}`).join('; ') || 'produs standardizat'}`).join('\n')}` : ''}\n\nCEREREA COLEGULUI:\n${x.intrebare}\n\nPASUL 1. Nu calcula încă nimic. Spune ce articole trebuie făcute.\n- „cantitate” este tirajul cerut, „descriere” descrierea tehnică pentru ofertă, cu dimensiunile citite din text, desene și poze.\n- „articol”: codul articolului existent (A1, A2…) pe care îl completezi, altfel gol.\n- „anterior”: numărul articolului din propunerea de acum, 0 dacă este nou. „schimbat”: false numai dacă rămâne exact la fel.\n- „cauta_materiale” și „cauta_procese”: ce să caute aplicația, fiecare material și proces separat, cu grosimea lui. „cauta_produs”: denumirea produsului.\n- Dacă cererea este doar o întrebare, răspunzi la „raspuns” și lași „articole” gol.` }];
  const plan = await c.scrie(baza, SCHEMA_PLAN, 4000), cerute = lista(plan.articole).slice(0, 12).map(obiect).filter(a => sir(a.nume)), articole: Obiect[] = [], ramase: string[] = []; if (lista(plan.articole).length > 12) ramase.push('Am calculat primele 12 articole; cere-le pe celelalte într-un mesaj separat.');
  let calculate = 0, necalculat: EroareLimita | null = null;
  const fix = (r: Obiect, lot: number): Obiect => {
    const m = sir(r.ref).match(/^m(\d+)$/i), mat = r.sectiune !== 'procese' && m ? x.n.materials[Number(m[1]) - 1] : undefined, p = scriePiese(r.piese); if (!mat || !p.length || /^f\d+$/i.test(sir(r.format))) return r;
    const rezerva = x.r.marginEnabled ? x.r.marginPercent : 0, bune = comparaFormate(mat, x.n, p.map(y => ({ ...y, bucati: Math.ceil(y.bucati * (r.odata === true ? 1 : lot) * (1 + rezerva / 100) - 1e-9) })), nr(r.margine), nr(r.distanta)), oricare = formatsFor(mat, x.n.formats).find(y => parseSheetSize(y.nume));
    return { ...r, format: bune[0]?.cod || (oricare ? `f${x.n.formats.indexOf(oricare) + 1}` : '') };
  };
  for (const [i, a] of cerute.entries()) {
    lucru.pas(`Calculează articolul ${i + 1} din ${cerute.length}`); const vechi = valabil ? vechiArt[nr(a.anterior) - 1] : undefined; if (vechi && a.schimbat === false) { articole.push(vechi); calculate++; continue; }
    const comun = { articol: sir(a.articol, 20), nume: sir(a.nume, 180), um: unitate(a.um) || 'buc', cantitate: nr(a.cantitate) || 1, descriere: sir(a.descriere, 6000) }, unic = (v: string[], max: number) => [...new Set(v)].slice(0, max);
    const mat = linii.materiale.length <= 60 ? linii.materiale : unic([...lista(a.cauta_materiale).slice(0, 14).flatMap(t => gaseste(sir(t, 160), 'materiale', 6)), ...gaseste(comun.nume, 'materiale', 4)], 45), proc = linii.procese.length <= 60 ? linii.procese : unic([...lista(a.cauta_procese).slice(0, 12).flatMap(t => gaseste(sir(t, 160), 'procese', 6)), ...gaseste(comun.nume, 'procese', 4)], 35);
    const std = gaseste(sir(a.cauta_produs, 200) || comun.nume, 'produse', 4), asemenea = await x.vechi(comun.nume).catch(() => []); pasi.push({ fel: 'materiale', text: `${lista(a.cauta_materiale).map(t => sir(t, 60)).join(', ') || comun.nume} (${mat.length})` }); if (asemenea.length) pasi.push({ fel: 'lucrari', text: `${comun.nume} (${asemenea.length})` });
    const m: MesajLocal[] = [...baza, { role: 'user', content: `PASUL 2. Articolul: ${comun.nume}, ${comun.cantitate} ${comun.um}. ${comun.descriere}${vechi ? `\nRândurile lui de acum:\n${JSON.stringify(vechi.randuri)}` : ''}\n\nMATERIALE DIN MAGAZIE (cod denumire [unitate] preț | formate)\n${mat.join('\n') || 'Nimic găsit.'}\n\nPROCESE\n${proc.join('\n') || 'Niciunul.'}${std.length ? `\n\nPRODUSE STANDARDIZATE care ar putea fi același lucru\n${std.join('\n')}` : ''}${asemenea.length ? `\n\nLUCRĂRI VECHI ASEMĂNĂTOARE, numai ca exemplu\n${asemenea.join('\n\n')}` : ''}\n\n${lucru.unelte ? 'Folosește uneltele pentru ce lipsește din liste, pentru piesele cutiilor și pentru calcule. Când ai tot ce îți trebuie, răspunde „gata”.' : 'Gândește-te ce materiale, procese și piese sunt necesare.'}` }];
    await c.cerceteaza(m); m.push({ role: 'user', content: 'Scrie acum rândurile articolului, în forma cerută. „produs” este codul s numai dacă cererea se potrivește fără schimbări de construcție; atunci lași „randuri” gol. Altfel „produs” rămâne gol.' });
    let bun: { brut: Obiect; greseli: string[] } | null = null;
    for (let t = 0; t < 3; t++) {
      if (t) lucru.pas(`Corectează articolul ${i + 1} din ${cerute.length}`); let r: Obiect;
      // O corectare care nu reușește nu strică ce a ieșit înainte, iar un articol necalculat nu le strică pe celelalte.
      try { r = await c.scrie(m, SCHEMA_ARTICOL); } catch (e) { if (lucru.semnal.aborted || !(e instanceof EroareAI) || !bun && !(e instanceof EroareLimita)) throw e; if (!bun) necalculat = e as EroareLimita; break; }
      const brut: Obiect = { ...comun, descriere: sir(r.descriere, 6000) || comun.descriere, produs: sir(r.produs, 20), randuri: lista(r.randuri).map(obiect).map(y => fix(y, comun.cantitate)) };
      const greseli = verificaRanduri(brut, citestePropunere({ articole: [brut] }, ctx), x.n, x.r.ignoreWarehouse); if (!bun || greseli.length < bun.greseli.length) bun = { brut, greseli }; if (!greseli.length) break;
      if (t < 2) { pasi.push({ fel: 'corectare', text: greseli.join(' ') }); m.push({ role: 'user', content: `Aplicația a verificat rândurile și a găsit:\n${greseli.map(g => `- ${g}`).join('\n')}\nScrie din nou TOATE rândurile articolului, corectate.` }); }
    }
    if (!bun) { ramase.push(vechi ? `${comun.nume}: modelul nu a reușit să îl recalculeze. Rândurile lui sunt cele de dinainte, fără schimbările cerute.` : `${comun.nume}: modelul nu a reușit să îl calculeze. Cere-l într-un mesaj separat.`); if (vechi) articole.push(vechi); continue; }
    calculate++; articole.push(bun.brut); if (bun.greseli.length) ramase.push(`${comun.nume}: modelul nu a reușit să îndrepte tot ce i-a cerut aplicația. Verifică rândurile unul câte unul.`);
  }
  if (necalculat && !calculate) throw new EroareLimita((necalculat as EroareLimita).fel, c.consum);
  const text = (v: unknown) => lista(v).map(y => sir(y, 600)).filter(Boolean); let final: Obiect = { raspuns: plan.raspuns, intrebari: text(plan.intrebari), ipoteze: [...text(plan.ipoteze), ...(f.lipsa.length ? [`Nu am putut citi ${f.lipsa.join(', ')}: nu încape în memoria modelului.`] : [])], reguli: [] };
  if (articole.length) {
    lucru.pas('Verifică și rezumă'); const p = citestePropunere({ articole }, ctx), tabel = p.articole.map(a => `${a.nume} × ${a.cantitate}\n${a.randuri.map(r => `- ${r.nume}${r.format ? ` (${r.format})` : ''}: ${r.cantitate ?? '?'} ${r.um}`).join('\n') || '- produs standardizat'}`).join('\n\n');
    // Rezumatul lipsă nu strică devizul: rândurile sunt deja calculate.
    try { const r = await c.scrie([...baza, { role: 'user', content: `PASUL 3. Estimarea calculată de aplicație:\n${tabel}\n\nScrie la „raspuns” două-trei fraze pentru coleg: ce ai propus și ce trebuie verificat, fără totaluri. La „reguli” răspunde pentru fiecare cod de regulă al firmei. La „intrebari” pune numai ce schimbă rezultatul.` }], SCHEMA_REZUMAT, 2500); final = { ...final, raspuns: r.raspuns || final.raspuns, reguli: r.reguli, intrebari: [...new Set([...text(final.intrebari), ...text(r.intrebari)])].slice(0, 10) }; } catch (e) { if (lucru.semnal.aborted) throw e; }
    final.ipoteze = [...lista(final.ipoteze), ...ramase];
  }
  const faraWeb = toate.find(r => r.regula === 'webPrices'); if (faraWeb) final.reguli = [...lista(final.reguli), { cod: faraWeb.cod, aplicata: false, cum: 'AI-ul local nu are acces la internet, deci nu a căutat prețuri. Regula se aplică numai la Claude și ChatGPT.' }];
  if (articole.length && !faraWeb && cereWeb(x.intrebare, x.r)) final.ipoteze = [...lista(final.ipoteze), 'Nu am căutat prețuri pe internet: AI-ul local nu are acces la el.'];
  const propunere: Propunere = citestePropunere({ ...final, articole }, ctx); if (!propunere.raspuns && !propunere.articole.length) throw new EroareAI('Modelul local nu a dat niciun rezultat. Scrie cererea mai pe larg sau alege alt model.', c.consum);
  return { propunere, brut: { articole, amprenta: amprenta(x.n) }, pasi: pasi.slice(0, 60), consum: c.consum, viteza: c.viteza };
}
export async function constructieLocala(lucru: Lucru, x: Pick<CerereLocala, 'context' | 'intrebare' | 'fisiere' | 'istoric' | 'r'>) {
  const pasi: Pas[] = [], c = new Conversatie(lucru, [CUTIE, CALCULATOR], async (nume, d) => { if (nume === 'piese_cutie') { pasi.push({ fel: 'cutie', text: [d.latime, d.inaltime, d.adancime].map(nr).join(' × ') }); return cutie(d); } if (nume === 'calculeaza') { const r = calculeaza(sir(d.expresie)); pasi.push({ fel: 'calcul', text: `${sir(d.expresie, 80)} = ${r}` }); return String(r); } return 'Unealta nu există.'; }, t => pasi.push({ fel: 'limita', text: t }));
  lucru.pas('Citește cererea'); const f = await pregatesteFisiere(x.fisiere, lucru), m: MesajLocal[] = [{ role: 'system', content: inLimba(instructiuniConstructie(reguliActive(x.r)), lucru.limba) }, ...x.istoric.slice(-4).map((y): MesajLocal => ({ role: y.rol, content: y.text.slice(0, 12000) })), { role: 'user', ...(f.imagini.length ? { images: f.imagini } : {}), content: `${x.context}${f.text ? `\n\n${f.text}` : ''}\n\nCEREREA COLEGULUI:\n${x.intrebare}\n\n${lucru.unelte ? 'Pentru orice cutie, casetă, raft sau corp cere întâi piesele de la unealta „piese_cutie” și păstrează pozițiile ei. Când ai tot ce îți trebuie, răspunde „gata”.' : 'Gândește-te ce piese are produsul și unde stă fiecare.'}` }];
  lucru.pas('Așază piesele'); await c.cerceteaza(m, 4); m.push({ role: 'user', content: 'Scrie acum construcția completă, în forma cerută.' }); let bun: { k: Constructie; greseli: string[] } | null = null;
  for (let t = 0; t < 3; t++) {
    if (t) lucru.pas('Corectează îmbinările'); let r: Obiect; try { r = await c.scrie(m, SCHEMA_CONSTRUCTIE, 8000); } catch (e) { if (bun && !lucru.semnal.aborted && e instanceof EroareAI) break; throw e; } let k: Constructie | null = null, greseli: string[]; try { k = citesteConstructie(r); greseli = verificaConstructie(k); } catch (e) { greseli = [(e as Error).message]; }
    if (k && (!bun || greseli.length < bun.greseli.length)) bun = { k, greseli }; if (!greseli.length) break; if (t === 2) break; const g = k && gabarit(corp(k.piese)); pasi.push({ fel: 'corectare', text: greseli.join(' ') });
    m.push({ role: 'user', content: `Aplicația a desenat piesele și a găsit:\n${greseli.map(y => `- ${y}`).join('\n')}${g ? `\nGabaritul a ieșit ${g.latime} × ${g.inaltime} × ${g.adancime} mm (lățime × înălțime × adâncime); trebuie să fie cel cerut.` : ''}\nScrie din nou TOATE piesele, corectate.` });
  }
  if (!bun) throw new EroareAI('Modelul local nu a dat nicio piesă cu dimensiuni complete. Precizează cotele și încearcă din nou.', c.consum);
  return { constructie: { ...bun.k, verificari: [...bun.k.verificari, ...(f.lipsa.length ? [`Nu am putut citi ${f.lipsa.join(', ')}: nu încape în memoria modelului.`] : [])] }, pasi, consum: c.consum, viteza: c.viteza };
}
/** Generatorul de imagini înțelege mai bine engleza; modelul de text îi rescrie cererea. Dacă nu reușește, pleacă textul colegului. */
export async function promptImagine(lucru: Lucru, text: string, context: string, referinte: FisierAI[]) {
  const c = new Conversatie(lucru, [], async () => ''), r = await c.scrie([{ role: 'system', content: PROMPT_IMAGINE }, { role: 'user', ...(lucru.vede && referinte.length ? { images: referinte.slice(0, 2).map(f => f.date!) } : {}), content: `REQUEST:\n${text}\n\nABOUT THE JOB:\n${context.slice(0, 3000)}` }], SCHEMA_PROMPT, 1000).catch(e => { if (lucru.semnal.aborted) throw e; return null; });
  return { text: sir(r?.prompt, 3000) || text, consum: c.consum };
}
/** Proba scurtă din administrare: știe să ceară o unealtă, să răspundă în forma cerută și cât de repede scrie. */
export async function probaScurta(lucru: Lucru) {
  let unealta = false; const c = new Conversatie({ ...lucru, gandeste: lucru.gandeste === undefined ? undefined : false }, [CALCULATOR], async (_, d) => { unealta = true; return String(calculeaza(sir(d.expresie))); }), m: MesajLocal[] = [{ role: 'user', content: 'Câți metri pătrați au 24 de panouri de 1250 × 800 mm? Folosește unealta „calculeaza”.' }], t0 = Date.now();
  await c.cerceteaza(m, 2); m.push({ role: 'user', content: 'Scrie rezultatul în metri pătrați la „valoare”.' }); const r = await c.scrie(m, o({ valoare: n }), 300);
  return { unealta, corect: Math.abs(nr(r.valoare) - 24) < .01, viteza: c.viteza, secunde: Math.round((Date.now() - t0) / 1000) };
}
