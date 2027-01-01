/** Regulile firmei pentru cotațiile AI. Formatul fișierelor exportate rămâne cel din versiunile vechi, ca să poată fi preluate. */
export type QuoteRuleCategory = { id: string; name: string; mode: 'multiple' | 'single'; collapsed: boolean };
export const BUILTIN_QUOTE_RULES = ['marginEnabled', 'ignoreWarehouse', 'webPrices', 'completeQuantities', 'laborEnabled', 'noMaterialPrices'] as const;
export type BuiltinQuoteRule = typeof BUILTIN_QUOTE_RULES[number];
export type QuickQuoteRules = {
  marginEnabled: boolean; marginPercent: number; ignoreWarehouse: boolean; completeQuantities: boolean; webPrices: boolean;
  laborEnabled: boolean; laborPeople: number;
  noMaterialPrices?: boolean;
  categories?: QuoteRuleCategory[];
  builtinCategories?: Partial<Record<BuiltinQuoteRule, string>>;
  custom: { id: string; text: string; enabled: boolean; categoryId?: string | null }[];
};
export const DEFAULT_QUOTE_RULES: QuickQuoteRules = { marginEnabled: false, marginPercent: 10, ignoreWarehouse: false, completeQuantities: false, webPrices: false, laborEnabled: false, laborPeople: 2, noMaterialPrices: false, categories: [], custom: [] };
export function exportQuoteRules(rules: QuickQuoteRules): string {
  return JSON.stringify({ format: 'vertex-quote-rules', version: 1, rules: restoreQuoteRules(rules) }, null, 2);
}
export function importQuoteRules(json: string): QuickQuoteRules {
  if (json.length > 100000) throw new Error('Fișierul de reguli este prea mare (maximum 100 KB).');
  let value; try { value = JSON.parse(json); } catch { throw new Error('Fișierul nu poate fi citit.'); }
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
  return enforceSingleQuoteChoices({ marginEnabled: data.marginEnabled === true, marginPercent, ignoreWarehouse: data.ignoreWarehouse === true, completeQuantities: data.completeQuantities === true, webPrices: data.webPrices === true, laborEnabled: data.laborEnabled === true, noMaterialPrices: data.noMaterialPrices === true, laborPeople, categories, builtinCategories, custom });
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

export const NUME_REGULI: Record<BuiltinQuoteRule, { nume: string; ajutor: string }> = {
  marginEnabled: { nume: 'Rezervă de consum la materiale', ajutor: 'O adaugă aplicația, o singură dată, înainte de rotunjirea la coli întregi. Procesele nu se schimbă.' },
  noMaterialPrices: { nume: 'Fără prețuri la materiale și ambalaje', ajutor: 'Calculează consumurile și lasă prețurile goale, ca să le ceri sau să le completezi tu.' },
  ignoreWarehouse: { nume: 'Nu căuta în Magazie', ajutor: 'Propune materialele după denumirea tehnică, fără legătură cu Magazia. Tarifele proceselor rămân cele ale firmei.' },
  webPrices: { nume: 'Caută prețuri pe internet', ajutor: 'Numai pentru ce nu are preț în Magazie. Fiecare preț vine cu legătura către sursă. Mărește costul analizei. AI-ul local nu are acces la internet și nu o aplică.' },
  completeQuantities: { nume: 'Completează toate cantitățile', ajutor: 'Când lipsesc date, estimează și spune ce a presupus, în loc să lase cantitatea goală.' },
  laborEnabled: { nume: 'Oameni în echipa de manoperă', ajutor: 'Ține cont de câți oameni lucrează când calculează timpii.' },
};
/** Regulile pornite, cu un cod scurt fiecare. Asistentul trebuie să răspundă pentru fiecare cod cum a aplicat-o. */
export function reguliActive(r: QuickQuoteRules): { cod: string; regula?: BuiltinQuoteRule; text: string; instructiune: string }[] {
  const g: Record<BuiltinQuoteRule, string> = {
    marginEnabled: `Rezerva de ${r.marginPercent}% la materiale și ambalare o adaugă aplicația. Dă cantitățile și piesele NETE, fără rezervă, și nu o adăuga tu.`,
    noMaterialPrices: 'Nu propune și nu discuta prețuri pentru materiale și ambalaje; aplicația le lasă necompletate.',
    ignoreWarehouse: 'Nu folosi lista de materiale a firmei: lasă „ref” gol la materiale și ambalaje și scrie denumirea tehnică exactă. Procesele se aleg în continuare din listă.',
    webPrices: 'Pentru materialele fără preț în listă folosește prețurile din cercetarea de pe internet atașată, cu adresa exactă a sursei. Fără sursă, lasă prețul zero.',
    completeQuantities: 'Dă o cantitate pozitivă la fiecare rând. Când lipsesc date, folosește o ipoteză rezonabilă și scrie-o la ipoteze.',
    laborEnabled: `Echipa de manoperă are ${r.laborPeople} ${r.laborPeople === 1 ? 'om' : 'oameni'}. La tarifele pe oră și om, consumul este durata × oameni; la cele pe echipă, numai durata.`,
  };
  return [...BUILTIN_QUOTE_RULES.filter(k => r[k]).map(k => ({ regula: k, text: k === 'marginEnabled' ? `${NUME_REGULI[k].nume}: ${r.marginPercent}%` : k === 'laborEnabled' ? `${NUME_REGULI[k].nume}: ${r.laborPeople}` : NUME_REGULI[k].nume, instructiune: g[k] })),
    ...r.custom.filter(x => x.enabled && x.text.trim()).map(x => { const c = r.categories?.find(c => c.id === x.categoryId); return { text: x.text.trim(), instructiune: c ? `[${c.name}] ${x.text.trim()}` : x.text.trim() }; })].map((x, i) => ({ cod: `R${i + 1}`, ...x }));
}
export const cereWeb = (intrebare: string, r: QuickQuoteRules) => !r.noMaterialPrices && (r.webPrices || /\b(internet|online|web)\b/i.test(intrebare) && !/\b(nu|fara|fără)\b[^.!?]{0,30}\b(internet|online|web)\b/i.test(intrebare));
