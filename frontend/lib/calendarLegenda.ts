/** Culorile cartonașelor din calendar și ce înseamnă fiecare. Lista aparține firmei și se păstrează în `app_settings.calendar_legenda`. */
export type CuloareLegenda = { id: string; nume: string; culoare: string };
/** Aplicația pune singură aceste două culori, deci pot fi redenumite și recolorate, dar nu șterse. */
export const AUTOMATE: Record<string, string> = { done: 'Se pune singură pe lucrările bifate ca livrate.', amber: 'Se pune singură pe comenzile aflate în producție.' };
export const LEGENDA_IMPLICITA: readonly CuloareLegenda[] = [
  { id: 'done', nume: 'Livrat', culoare: '#10b981' }, { id: 'blue', nume: 'Montaj', culoare: '#3b82f6' }, { id: 'amber', nume: 'În lucru', culoare: '#f59e0b' },
  { id: 'purple', nume: 'Gata de livrare', culoare: '#8b5cf6' }, { id: 'red', nume: 'Neintrată în producție', culoare: '#ef4444' }, { id: 'pink', nume: 'Termen flexibil', culoare: '#ec4899' },
  { id: 'externalizat', nume: 'Externalizat', culoare: '#c026d3' }, { id: 'lipsa_comanda', nume: 'Lipsă comandă', culoare: '#ea580c' }, { id: 'slate', nume: 'Comandă sistată', culoare: '#64748b' },
];
/** Culori care se deosebesc ușor între ele; oricare alta se poate alege din selector. */
export const PALETA = ['#ef4444', '#ea580c', '#f59e0b', '#a3a310', '#65a30d', '#10b981', '#0d9488', '#0891b2', '#3b82f6', '#4f46e5', '#8b5cf6', '#c026d3', '#ec4899', '#92400e', '#64748b', '#1e293b'];
export const MAX_CULORI = 20;
/** Folosite de cartonașe vechi, fără să apară în legendă. */
const VECHI: Record<string, string> = { green: '#10b981', ...Object.fromEntries(LEGENDA_IMPLICITA.map(c => [c.id, c.culoare])) };
const cheie = (id?: string | null) => String(id || '').trim().toLowerCase();

export function legendaCalendar(v: unknown): CuloareLegenda[] {
  if (!Array.isArray(v) || !v.length) return [...LEGENDA_IMPLICITA];
  const vazute = new Set<string>(), l: CuloareLegenda[] = [];
  for (const x of v as Partial<CuloareLegenda>[]) { const id = cheie(x?.id).slice(0, 32), nume = String(x?.nume || '').trim().slice(0, 40), culoare = String(x?.culoare || '').toLowerCase(); if (!id || !nume || vazute.has(id) || !/^#[0-9a-f]{6}$/.test(culoare) || l.length >= MAX_CULORI) continue; vazute.add(id); l.push({ id, nume, culoare }); }
  return [...l, ...LEGENDA_IMPLICITA.filter(c => c.id in AUTOMATE && !vazute.has(c.id))];
}
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const amestec = (a: string, b: string, cat: number) => `#${rgb(a).map((x, i) => Math.round(x * cat + rgb(b)[i] * (1 - cat)).toString(16).padStart(2, '0')).join('')}`;
export type Nuante = { fundal: string; margine: string; text: string };
export const FARA_CULOARE: Nuante = { fundal: '#ffffff', margine: '#e2e8f0', text: '#1e293b' };
/** Din culoarea aleasă ies un fundal deschis, o margine și un text închis, astfel încât scrisul se citește pe orice culoare. */
export const nuante = (culoare: string): Nuante => ({ fundal: amestec(culoare, '#ffffff', 0.18), margine: amestec(culoare, '#ffffff', 0.55), text: amestec(culoare, '#0f172a', 0.22) });
export function culoareCartonas(legenda: readonly CuloareLegenda[], id?: string | null): Nuante & { nume?: string } {
  const k = cheie(id), c = legenda.find(x => x.id === k); if (c) return { ...nuante(c.culoare), nume: c.nume };
  return VECHI[k] ? nuante(VECHI[k]) : FARA_CULOARE;
}
/** Aceeași regulă pentru cartonaș, sugestia de la mouse și PDF. */
export const culoareIntrare = (legenda: readonly CuloareLegenda[], e?: { done?: boolean; orderInProduction?: boolean; color?: string } | null) => culoareCartonas(legenda, e?.done ? 'done' : e?.orderInProduction ? 'amber' : e?.color);
