/** Drafturile din vechile cotații rapide stăteau numai în browser. Se citesc doar ca să poată fi păstrate. */
export type DraftVechi = { nume: string; data: string; descriere: string; articole: { nume: string; cantitate: string; descriere: string; randuri: string[] }[]; discutie: string[] };
const o = (v: unknown) => v && typeof v === 'object' ? v as Record<string, unknown> : {}, l = (v: unknown) => Array.isArray(v) ? v : [], t = (v: unknown) => typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
export function drafturiVechi(brut: string): DraftVechi[] {
  let v: unknown; try { v = JSON.parse(brut || '[]'); } catch { return []; }
  return l(v).map(o).filter(x => t(x.name)).map(x => { const s = o(x.snapshot), d = o(s.draft); return { nume: t(x.name), data: t(x.updatedAt).slice(0, 10), descriere: t(d.description), articole: l(d.items).map(o).map(a => ({ nume: t(a.name), cantitate: `${t(a.quantity) || '?'} ${t(a.unit)}`.trim(), descriere: t(a.description), randuri: l(a.rows).map(o).map(r => `${t(r.name)}: ${t(r.quantity) || '?'} ${t(r.unit)}${t(r.price) ? `, ${t(r.price)} ${t(r.currency)}` : ', fără preț'}`) })), discutie: l(s.history).map(o).map(m => `${m.role === 'user' ? 'Tu' : 'Asistent'}: ${t(m.text)}`) }; });
}
export const textDrafturi = (d: DraftVechi[]) => d.map(x => [`${x.nume} (${x.data})`, x.descriere, ...x.articole.flatMap(a => [`\n${a.nume}, ${a.cantitate}`, a.descriere, ...a.randuri.map(r => `  - ${r}`)]), x.discutie.length ? '\nDiscuție' : '', ...x.discutie].filter(Boolean).join('\n')).join('\n\n==========\n\n');
