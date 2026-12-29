// Traducerea interfeței la afișare: textele românești din cod rămân sursa, iar în engleză fiecare text care ajunge pe ecran trece prin dicționar.
// Se traduc numai textele cunoscute; numele scrise de utilizatori și valorile din câmpuri rămân neatinse.
import { Fragment } from 'react/jsx-runtime';
export type Dictionar = Record<string, string>;
type Tipar = { regex: RegExp; en: string; cheie: string; nume: string[] };
const curat = (s: string) => s.replace(/\s+/g, ' ').trim();
const scapa = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const faraDiacritice = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const PREFIX = 3, LOC = /\{(\w+)\}/g;

function pregateste(d: Dictionar) {
  const harta = new Map<string, string>(), tipare = new Map<string, Tipar[]>(), libere: Tipar[] = [];
  for (const [ro, en] of Object.entries(d)) {
    const nume = [...ro.matchAll(LOC)].map(x => x[1]); if (!nume.length) { harta.set(ro, en); continue; }
    // Șabloanele notificărilor („Cerere nouă {numar}”) se văd și întregi, în administrare, și completate.
    if (nume.some(x => !/^\d+$/.test(x))) harta.set(ro, en);
    const t = { regex: new RegExp(`^${ro.split(/\{\w+\}/).map(scapa).join('([\\s\\S]*?)')}$`), en, nume, cheie: ro.replace(LOC, '') };
    const inceput = ro.slice(0, ro.indexOf('{'));
    if (inceput.length >= PREFIX) { const k = inceput.slice(0, PREFIX); tipare.set(k, [...tipare.get(k) || [], t]); } else libere.push(t);
  }
  // Tiparele mai precise se încearcă primele.
  const ordine = (a: Tipar, b: Tipar) => b.cheie.length - a.cheie.length; for (const l of tipare.values()) l.sort(ordine); libere.sort(ordine);
  return { harta, tipare, libere };
}
/** Un traducător pentru un dicționar român–englez: texte întregi, tipare cu locuri libere și bucăți despărțite de semne. */
export function traducator(d: Dictionar) {
  const { harta, tipare, libere } = pregateste(d), gasite = new Map<string, string>(), englezesti = new Set(harta.values());
  /** Traducerea unei bucăți întregi sau bucata neschimbată, când e număr ori e deja în engleză; altfel nu se știe ce este. */
  const cunoscut = (x: string) => harta.get(x) ?? (englezesti.has(x) || /^[^\p{L}]*$/u.test(x) ? x : null);
  /** „Montaj: În lucru” sau „Print, CNC”: se traduc numai când toate bucățile sunt cuvinte ale aplicației, nu text scris de om. */
  const bucati = (c: string): string | null => { for (const sep of [': ', ', ']) if (c.includes(sep)) { const l = c.split(sep).map(x => cunoscut(x) ?? bucati(x)); if (l.every(x => x !== null)) return l.join(sep); } return null; };
  function cauta(s: string, adanc: number): string | null {
    const direct = harta.get(s); if (direct !== undefined) return direct;
    if (!/\p{L}/u.test(s) || s.length > 2000 || adanc > 3) return null;
    for (const t of [...tipare.get(s.slice(0, PREFIX)) || [], ...libere]) {
      if (t.cheie.replace(/[^\p{L}]/gu, '').length < 2) continue;
      const m = t.regex.exec(s); if (!m) continue;
      // „Comanda {numar}” privește „Comanda CMD-2026-0004”, nu „Comanda mea”.
      const nr = t.nume.indexOf('numar'); if (nr >= 0 && !/^[^\s]*\d$/.test(m[nr + 1].trim())) continue;
      // „Necesar · 2 poziții” se desparte întâi la punct, apoi se traduce fiecare parte.
      if (!t.cheie.includes(' · ') && m[1].includes(' · ') && s.startsWith(m[1])) continue;
      // „{0} din {1}” s-ar potrivi cu orice propoziție scrisă de om; cere numere sau cuvinte ale aplicației.
      if ((m.length > 2 || !m[0].startsWith(t.cheie.slice(0, 2))) && t.cheie.replace(/[^\p{L}]/gu, '').length < 5 && !m.slice(1).every(x => /^\s*[\d+−-]/.test(x) && !x.includes(' · ') || cunoscut(curat(x)) !== null)) continue;
      const v = m.slice(1).map(x => { const c = curat(x), r = c && (cauta(c, adanc + 1) ?? cuPunctuatie(c)); return r ? x.replace(c, () => r) : x; });
      // „{0:order|orders}” alege forma după numărul prins la poziția 0.
      return t.en.replace(/\{(\w+)(?::([^|}]*)\|([^}]*))?\}/g, (_, n, unu, multe) => { const i = t.nume.indexOf(n); return unu === undefined ? v[i] ?? '' : m[i + 1]?.trim() === '1' ? unu : multe; });
    }
    return null;
  }
  // „Client:” și „Client *” folosesc traducerea lui „Client”; listele „Print · Livrat” se traduc bucată cu bucată.
  function cuPunctuatie(c: string): string | null {
    const m = /^(.*?)(\s*[:*…!?.]+)$/.exec(c); if (m) { const r = cauta(m[1], 1); if (r) return r + m[2]; }
    // Bucățile adăugate la coada unui rând încep cu punctul: „· Rezolvată”.
    const p = /^([·•] )(.+)$/.exec(c); if (p) { const r = cauta(p[2], 1) ?? cuPunctuatie(p[2]); if (r) return p[1] + r; }
    for (const sep of [' · ', ' → ', ' | ', '\n']) if (c.includes(sep)) { let schimbat = false; const l = c.split(sep).map(x => { const r = cauta(x, 1) ?? bucati(x); if (r && r !== x) schimbat = true; return r ?? x; }); if (schimbat) return l.join(sep); }
    return bucati(c);
  }
  const una = (s: string): string => {
    if (s.length < 2) return s;
    const retinut = gasite.get(s); if (retinut !== undefined) return retinut;
    const c = curat(s); let r = s;
    // Mesajele pe mai multe rânduri se traduc rând cu rând, cu rândurile păstrate.
    if (!harta.has(c) && s.trim().includes('\n')) { const l = s.split('\n').map(una).join('\n'); if (l !== s) { gasite.set(s, l); return l; } }
    if (c) { const g = cauta(c, 0) ?? cuPunctuatie(c); if (g !== null) r = (/^\s/.test(s) ? ' ' : '') + g + (/\s$/.test(s) ? ' ' : ''); }
    if (gasite.size > 20000) gasite.clear(); gasite.set(s, r); return r;
  };
  return una;
}
let dictionar: Dictionar | null = null, activ: ((s: string) => string) | null = null, activPdf: ((s: string) => string) | null = null;
export function activeaza(d: Dictionar | null) { dictionar = d; activ = d && traducator(d); activPdf = null; }
export const inEngleza = () => activ !== null;
export const tr = (s: string): string => activ ? activ(s) : s;
/** Ca „tr”, pentru documentele PDF: multe își scriu textele fără diacritice. */
export function trPdf(s: string): string {
  if (!activ || !dictionar) return s; const r = activ(s); if (r !== s) return r;
  activPdf ??= traducator(Object.fromEntries(Object.entries(dictionar).map(([k, v]) => [faraDiacritice(k), v]))); return activPdf(s);
}
/** Selectorii care caută după un text afișat („aria-label”, „title”) urmează textul tradus. */
export const trSelector = (s: string) => activ ? s.replace(/\[(aria-label|title|placeholder)([\^*$~]?=)"([^"]*)"\]/g, (_, a, op, v) => `[${a}${op}"${tr(v).replace(/["\\]/g, '\\$&')}"]`) : s;
const simplu = (x: unknown) => x === null || x === undefined || typeof x === 'string' || typeof x === 'number' || typeof x === 'boolean';
/** Textele dintre etichete. Un text scris din bucăți („Ai ”, 3, „ cereri”) se caută întâi întreg, apoi pe bucăți. */
function copii(c: unknown): unknown {
  if (typeof c === 'string') return tr(c);
  if (!Array.isArray(c)) return c;
  if (c.length > 1 && c.every(simplu) && c.some(x => typeof x === 'string')) { const tot = c.filter(x => typeof x === 'string' || typeof x === 'number').join(''), r = tr(tot); if (r !== tot) return [r]; }
  const l = c.map(copii); return l.some((x, i) => x !== c[i]) ? l : c;
}
const ATRIBUTE = ['title', 'placeholder', 'aria-label', 'aria-description', 'aria-valuetext', 'aria-roledescription', 'alt', 'label', 'data-label'] as const;
const faraTraducere = new Set(['textarea', 'style', 'script', 'code']);

/** Proprietățile unui element HTML, cu textele traduse. Întoarce același obiect dacă nu e nimic de schimbat. */
export function traduce(tip: unknown, props: Record<string, unknown>): Record<string, unknown> {
  if (!activ || !props) return props;
  if (typeof tip !== 'string') { if (typeof props.placeholderText === 'string') return { ...props, placeholderText: tr(props.placeholderText) }; if (tip !== Fragment) return props; const c = copii(props.children); return c === props.children ? props : { ...props, children: c }; }
  if (props.translate === 'no') return props;
  let nou: Record<string, unknown> | null = null; const pune = (k: string, v: unknown) => { nou ??= { ...props }; nou[k] = v; };
  for (const a of ATRIBUTE) { const v = props[a]; if (typeof v === 'string' && v) { const r = tr(v); if (r !== v) pune(a, r); } }
  if (faraTraducere.has(tip) || props.contentEditable) return nou || props;
  const c = props.children, r = copii(c);
  if (r !== c) { pune('children', r); if (tip === 'option' && props.value === undefined) pune('value', Array.isArray(c) ? c.join('') : c); }
  return nou || props;
}
