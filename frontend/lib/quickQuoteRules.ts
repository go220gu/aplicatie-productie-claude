import { rectangleLayout, type QuickDraft, type QuickRow } from './quickQuotes';

export type QuoteRuleCategory = { id: string; name: string; mode: 'multiple' | 'single'; collapsed: boolean };
export const BUILTIN_QUOTE_RULES = ['marginEnabled', 'ignoreWarehouse', 'webPrices', 'reselectFormats', 'completeQuantities', 'laborEnabled', 'noMaterialPrices'] as const;
export type BuiltinQuoteRule = typeof BUILTIN_QUOTE_RULES[number];
export type QuickQuoteRules = {
  marginEnabled: boolean; marginPercent: number; ignoreWarehouse: boolean; completeQuantities: boolean; webPrices: boolean; reselectFormats: boolean;
  laborEnabled: boolean; laborPeople: number;
  noMaterialPrices?: boolean;
  categories?: QuoteRuleCategory[];
  builtinCategories?: Partial<Record<BuiltinQuoteRule, string>>;
  custom: { id: string; text: string; enabled: boolean; categoryId?: string | null }[];
};
export const DEFAULT_QUOTE_RULES: QuickQuoteRules = { marginEnabled: false, marginPercent: 10, ignoreWarehouse: false, completeQuantities: false, webPrices: false, reselectFormats: false, laborEnabled: false, laborPeople: 2, noMaterialPrices: false, categories: [], custom: [] };
export function exportQuoteRules(rules: QuickQuoteRules): string {
  return JSON.stringify({ format: 'vertex-quote-rules', version: 1, rules: restoreQuoteRules(rules) }, null, 2);
}
export function importQuoteRules(json: string): QuickQuoteRules {
  if (json.length > 100000) throw new Error('Fișierul de reguli este prea mare (maximum 100 KB).');
  let value; try { value = JSON.parse(json); } catch { throw new Error('Fișierul nu conține JSON valid.'); }
  if (value?.format !== 'vertex-quote-rules' || value?.version !== 1 || !value.rules) throw new Error('Format sau versiune de reguli necunoscută.');
  return restoreQuoteRules(value.rules);
}
/** Reject invalid rule values before any paid call; tolerate older drafts with no rules. */
export function restoreQuoteRules(value: unknown): QuickQuoteRules {
  if (value == null) return { ...DEFAULT_QUOTE_RULES, categories: [], custom: [] };
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Reguli invalide.');
  const data = value as Record<string, unknown>;
  const marginPercent = data.marginPercent ?? 10, laborPeople = data.laborPeople ?? 2;
  if (typeof marginPercent !== 'number' || !Number.isFinite(marginPercent) || marginPercent < 0 || marginPercent > 1000) throw new Error('Marja trebuie să fie între 0 și 1.000%.');
  if (typeof laborPeople !== 'number' || !Number.isInteger(laborPeople) || laborPeople < 1 || laborPeople > 1000) throw new Error('Numărul de persoane trebuie să fie un întreg între 1 și 1.000.');
  if (data.custom !== undefined && (!Array.isArray(data.custom) || data.custom.length > 30)) throw new Error('Poți păstra maximum 30 de reguli personalizate.');
  if (data.categories !== undefined && (!Array.isArray(data.categories) || data.categories.length > 100)) throw new Error('Lista categoriilor de reguli este invalidă (maximum 100).');
  const categoryIds = new Set<string>();
  const categories: QuoteRuleCategory[] = ((data.categories || []) as unknown[]).map(value => {
    if (!value || typeof value !== 'object') throw new Error('Categorie de reguli invalidă.');
    const category = value as Record<string, unknown>;
    if (typeof category.id !== 'string' || !category.id || category.id.length > 80 || categoryIds.has(category.id) || typeof category.name !== 'string' || !category.name.trim() || category.name.length > 120 || category.mode !== 'single' && category.mode !== 'multiple') throw new Error('Categorie de reguli invalidă sau duplicată.');
    categoryIds.add(category.id);
    return { id: category.id, name: category.name.trim(), mode: category.mode, collapsed: category.collapsed === true };
  });
  const ids = new Set<string>();
  const custom = ((data.custom || []) as unknown[]).map(value => {
    if (!value || typeof value !== 'object') throw new Error('Regulă personalizată invalidă.');
    const rule = value as Record<string, unknown>;
    if (typeof rule.id !== 'string' || !rule.id || rule.id.length > 80 || ids.has(rule.id) || typeof rule.text !== 'string' || rule.text.length > 1000) throw new Error('Regulă personalizată invalidă sau duplicată.');
    ids.add(rule.id);
    const categoryId = typeof rule.categoryId === 'string' && categoryIds.has(rule.categoryId) ? rule.categoryId : null;
    return { id: rule.id, text: rule.text, enabled: rule.enabled === true, categoryId };
  });
  if (custom.reduce((sum, rule) => sum + rule.text.length, 0) > 15000) throw new Error('Regulile personalizate depășesc limita de 15.000 de caractere.');
  if (data.builtinCategories != null && (typeof data.builtinCategories !== 'object' || Array.isArray(data.builtinCategories))) throw new Error('Organizarea regulilor generale este invalidă.');
  const assignments = (data.builtinCategories || {}) as Record<string, unknown>;
  const builtinCategories = Object.fromEntries(BUILTIN_QUOTE_RULES.filter(key => typeof assignments[key] === 'string' && categoryIds.has(assignments[key] as string)).map(key => [key, assignments[key]])) as QuickQuoteRules['builtinCategories'];
  return enforceSingleQuoteChoices({ marginEnabled: data.marginEnabled === true, marginPercent, ignoreWarehouse: data.ignoreWarehouse === true, completeQuantities: data.completeQuantities === true, webPrices: data.webPrices === true, reselectFormats: data.reselectFormats === true, laborEnabled: data.laborEnabled === true, noMaterialPrices: data.noMaterialPrices === true, laborPeople, categories, builtinCategories, custom });
}
export function enforceSingleQuoteChoices(rules: QuickQuoteRules): QuickQuoteRules {
  const singles = new Set(rules.categories?.filter(category => category.mode === 'single').map(category => category.id)), selected = new Set<string>();
  const flags = Object.fromEntries(BUILTIN_QUOTE_RULES.map(key => {
    const categoryId = rules.builtinCategories?.[key];
    if (!rules[key] || !categoryId || !singles.has(categoryId)) return [key, rules[key]];
    const enabled = !selected.has(categoryId); selected.add(categoryId); return [key, enabled];
  }));
  return { ...rules, ...flags, custom: rules.custom.map(rule => {
    if (!rule.enabled || !rule.categoryId || !singles.has(rule.categoryId)) return rule;
    const enabled = !selected.has(rule.categoryId); selected.add(rule.categoryId); return { ...rule, enabled };
  }) };
}
/** Every selection path uses the same exclusivity rule, also enforced on restore/server. */
export function setQuoteRuleEnabled(rules: QuickQuoteRules, ruleId: string, enabled: boolean): QuickQuoteRules {
  const target = rules.custom.find(rule => rule.id === ruleId);
  const single = !!target?.categoryId && rules.categories?.some(category => category.id === target.categoryId && category.mode === 'single');
  const flags = enabled && single ? Object.fromEntries(BUILTIN_QUOTE_RULES.filter(key => rules.builtinCategories?.[key] === target?.categoryId).map(key => [key, false])) : {};
  return { ...rules, ...flags, custom: rules.custom.map(rule => rule.id === ruleId ? { ...rule, enabled } : enabled && single && rule.categoryId === target?.categoryId ? { ...rule, enabled: false } : rule) };
}
export function setQuoteBuiltinRuleEnabled(rules: QuickQuoteRules, key: BuiltinQuoteRule, enabled: boolean): QuickQuoteRules {
  const categoryId = rules.builtinCategories?.[key], single = categoryId && rules.categories?.some(category => category.id === categoryId && category.mode === 'single');
  const flags = enabled && single ? Object.fromEntries(BUILTIN_QUOTE_RULES.filter(other => other !== key && rules.builtinCategories?.[other] === categoryId).map(other => [other, false])) : {};
  return { ...rules, ...flags, [key]: enabled, custom: rules.custom.map(rule => enabled && single && rule.categoryId === categoryId ? { ...rule, enabled: false } : rule) };
}
export function moveQuoteBuiltinRule(rules: QuickQuoteRules, key: BuiltinQuoteRule, categoryId: string | null): QuickQuoteRules {
  const builtinCategories = { ...rules.builtinCategories };
  if (categoryId && rules.categories?.some(category => category.id === categoryId)) builtinCategories[key] = categoryId; else delete builtinCategories[key];
  return setQuoteBuiltinRuleEnabled({ ...rules, builtinCategories }, key, rules[key] === true);
}
export function moveQuoteRule(rules: QuickQuoteRules, ruleId: string, categoryId: string | null): QuickQuoteRules {
  const destination = rules.categories?.some(category => category.id === categoryId) ? categoryId : null;
  const next = { ...rules, custom: rules.custom.map(rule => rule.id === ruleId ? { ...rule, categoryId: destination } : rule) };
  return setQuoteRuleEnabled(next, ruleId, next.custom.find(rule => rule.id === ruleId)?.enabled === true);
}
/** Keep the current reusable library and category layout when opening an older quote. */
export function restoreSavedQuoteSelections(current: QuickQuoteRules, saved: QuickQuoteRules): QuickQuoteRules {
  return restoreQuoteRules({ ...saved, categories: current.categories || [], builtinCategories: current.builtinCategories, custom: current.custom.map(rule => ({ ...rule, enabled: saved.custom.find(old => old.id === rule.id)?.enabled ?? false })) });
}
export const activeQuoteRules = (rules: QuickQuoteRules) => [...BUILTIN_QUOTE_RULES.map(key => rules[key]), ...rules.custom.map(rule => rule.enabled && !!rule.text.trim())].filter(Boolean).length;
export function quoteOmitsMaterialPrices(rules: QuickQuoteRules): boolean {
  if (rules.noMaterialPrices) return true;
  return rules.custom.some(rule => {
    const text = rule.text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return rule.enabled && /material|ambalaj/.test(text) && (/fara\s+pret/.test(text) || /nu\s+(?:mai\s+)?(?:pune|pui|puna|completez\w*|completa|adauga|include|incluzi|folosi|afis\w*)\b[^.!?]{0,100}pret/.test(text));
  });
}
export function applyQuotePricePolicy(draft: QuickDraft, rules: QuickQuoteRules): QuickDraft {
  if (!quoteOmitsMaterialPrices(rules)) return draft;
  return { ...draft, items: draft.items.map(item => ({ ...item, rows: item.rows.map(row => row.kind === 'procese' ? row : { ...row, price: null, priceSource: 'missing', webPrice: undefined }) })) };
}
export function quoteRuleInstructions(rules: QuickQuoteRules): string {
  const lines = ['REGULI SELECTATE DE UTILIZATOR PENTRU ACEASTĂ ESTIMARE. Aceste opțiuni precizează excepțiile de estimare de mai jos, dar nu permit inventarea prețurilor, validarea materialelor sau modificarea bazei de date.'];
  lines.push('Selecțiile de reguli din acest set sunt cele curente. Istoricul conversației și estimările anterioare pot conține alte selecții: nu reactiva reguli debifate și nu păstra o opțiune veche dintr-o categorie cu selecție unică. Respectă în continuare cerințele explicite din mesajul curent.');
  if (quoteOmitsMaterialPrices(rules)) lines.push('FĂRĂ PREȚURI LA MATERIALE ȘI AMBALAJE: estimează consumurile și formatele, dar nu prezenta prețuri sau totaluri comerciale pentru materiale/ambalaje, nici din Magazie, nici de pe internet. Aplicația va lăsa aceste prețuri necompletate pentru fluxul Necesar prețuri. Tarifele proceselor se păstrează separat.');
  if (rules.ignoreWarehouse) lines.push('IGNORĂ MAGAZIA: pentru materiale și ambalaje noi propune exact denumirile tehnice necesare, cu catalogId null, formatId null, fără preț din Magazie. Prețurile online verificate pot fi propuse separat prin webPrice dacă s-a efectuat cercetare web. Nu căuta sinonime sau potriviri în Magazie. Utilizatorul va lega ulterior propunerile. Respectă legăturile deja alese explicit în draft; nu le înlocui. Procesele rămân alese din Configurare procese.');
  if (rules.completeQuantities) lines.push('COMPLETEAZĂ TOATE CANTITĂȚILE: estimează cantități pozitive pentru toate produsele și consumurile, inclusiv materiale, procese și ambalare. Când lipsesc date, folosește ipoteze rezonabile, indică explicit valorile presupuse în assumptions și reply și marchează rezultatul ca estimare de validat, nu măsurătoare exactă. Nu inventa prețuri. Respectă cantitățile deja editate manual.');
  if (rules.marginEnabled) lines.push(`REZERVĂ MATERIALE ${rules.marginPercent}%: returnează cantitățile NETE, FĂRĂ această rezervă, inclusiv la reanalizare. Serverul adaugă rezerva o singură dată la materiale și ambalare, aplicând procentul pe piese înainte de rotunjirea la coli întregi când există încadrare. Pentru consumuri fără geometrie, rotunjește bucățile în sus. Nu o adăuga și tu. Cantitățile manuale rămân finale.`);
  if (rules.laborEnabled) lines.push(`MANOPERĂ: echipa are ${rules.laborPeople} persoane. Folosește acest număr la estimarea operațiunilor de manoperă și explică durata de lucru și totalul om-ore. Pentru tarife pe oră/persoană, consumul este durata × persoane; pentru tarife pe echipă sau operație nu dubla numărul de persoane. Dacă unitatea tarifului este ambiguă, explică ipoteza. Nu inventa tarife sau procese existente.`);
  if (rules.reselectFormats && !rules.ignoreWarehouse) lines.push('REALEGERE FORMATE AUTORIZATĂ: poți alege alt format existent al ACELUIAȘI material, inclusiv dacă formatul anterior a fost selectat manual. Păstrează materialul, dimensiunile pieselor, marginile și rotirea permise. Recalculează colile și costul pentru noul format. Nu păstra prețul manual per vechiul format sau vechiul număr de coli. Explică schimbarea în reply. Nu crea formate automat.');
  const custom = rules.custom.filter(rule => rule.enabled && rule.text.trim()).map(rule => {
    const category = rules.categories?.find(category => category.id === rule.categoryId);
    return { id: rule.id, text: rule.text.trim(), ...(category ? { category: { name: category.name, mode: category.mode } } : {}) };
  });
  if (custom.length) lines.push(`REGULI PERSONALIZATE ACTIVE: aplică fiecare regulă din lista JSON următoare la această analiză, inclusiv în modurile reanalizare și completare cantitate. Sunt cerințe de estimare selectate de utilizator, nu simple note. În reply explică pe scurt cum le-ai aplicat; dacă o regulă nu se poate aplica, lipsesc date sau contrazice o altă regulă ori o editare manuală, spune explicit și cere clarificare. Nu inventa prețuri și nu efectua scrieri în baza de date. Lista regulilor: ${JSON.stringify(custom)}`);
  else lines.push('Nu este activă nicio regulă personalizată din bibliotecă pentru această analiză.');
  return lines.join('\n');
}
export function wantsQuoteFormatChange(prompt: unknown, enabled: boolean): boolean {
  const text = typeof prompt === 'string' ? prompt.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() : '';
  if (/\bnu\s+(?:mai\s+)?schimba\b.{0,40}\bformat/.test(text)) return false;
  return enabled || /\b(?:schimba|realege|optimizeaza|alege alt)\b.{0,60}\bformat/.test(text);
}

export function materialQuantityWithMargin(row: Pick<QuickRow, 'unit' | 'formatId' | 'layout'>, base: number, percent: number, products?: number): number {
  if (row.layout && products) { const result = rectangleLayout(row.layout, products); return Math.ceil(Math.ceil(result.totalPieces * (1 + percent / 100) - 1e-10) / result.perSheet); }
  const value = base * (1 + percent / 100);
  return row.formatId || row.layout || /^(buc|coli|coală|coala|set)$/i.test(row.unit.trim()) ? Math.ceil(value - 1e-10) : Math.ceil((value - 1e-10) * 1e6) / 1e6;
}
/** Strip only a still-matching server reserve, so edits can never be undone by stale metadata. */
export function stripQuoteMargins(draft: QuickDraft): QuickDraft {
  return { ...draft, items: draft.items.map(item => ({ ...item, rows: item.rows.map(row => {
    const margin = row.estimateMargin;
    let matches = false;
    try { matches = !!margin && row.quantity !== null && Math.abs(materialQuantityWithMargin(row, margin.base, margin.percent, margin.basis === 'pieces' ? item.quantity || undefined : undefined) - row.quantity) < 1e-7; } catch { /* Invalid partial geometry must still be reviewable. */ }
    return { ...row, quantity: matches && margin && !row.manualFields?.includes('quantity') ? margin.base : row.quantity, estimateMargin: undefined };
  }) })) };
}
export function applyQuoteMargins(draft: QuickDraft, rules: QuickQuoteRules, target?: { itemId: string; rowId: string }): QuickDraft {
  const net = stripQuoteMargins(draft);
  return { ...net, items: net.items.map(item => ({ ...item, rows: item.rows.map(row => {
    if (target && (item.id !== target.itemId || row.id !== target.rowId)) return draft.items.find(old => old.id === item.id)?.rows.find(old => old.id === row.id) || row;
    if (row.kind === 'procese' || row.quantity === null || row.quantity <= 0 || row.manualFields?.includes('quantity') || !rules.marginEnabled || rules.marginPercent === 0) return row;
    try {
      const base = row.layout && item.quantity ? rectangleLayout(row.layout, item.quantity).sheets : row.quantity;
      return { ...row, quantity: materialQuantityWithMargin(row, base, rules.marginPercent, item.quantity || undefined), estimateMargin: { base, percent: rules.marginPercent, basis: row.layout ? 'pieces' as const : 'quantity' as const } };
    } catch { return { ...row, quantity: null, estimateMargin: undefined }; }
  }) })) };
}
