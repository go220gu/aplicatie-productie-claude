type Group = 'Calendar' | 'Ferestre calendar' | 'Lista de comenzi' | 'Mod operator' | 'Aprovizionare' | 'Magazie' | 'Materiale comandate';
function role<const T extends string>(id: T, label: string, group: Group, size: number, weight = 400, max = 26) {
  return { id, label, group, size, weight, min: id === 'calendarClock' ? 6 : 8, max: id === 'calendarClock' ? 12 : max };
}
export const TYPOGRAPHY_ROLES = [
  role('orderedHeading', 'Titlul ferestrei și secțiunilor', 'Materiale comandate', 16, 700),
  role('orderedMaterial', 'Denumirea materialului', 'Materiale comandate', 14, 600),
  role('orderedFormat', 'Format și cod produs', 'Materiale comandate', 12),
  role('orderedOrder', 'Număr comandă, client și titlu', 'Materiale comandate', 12, 500),
  role('orderedQuantity', 'Cantități și furnizor', 'Materiale comandate', 14),
  role('orderedDate', 'Data recepției', 'Materiale comandate', 12),
  role('orderedControls', 'Filtre, căutare și butoane', 'Materiale comandate', 12, 500),
  role('procurementNumber', 'Numărul comenzii', 'Aprovizionare', 12, 700),
  role('procurementClient', 'Clientul din header', 'Aprovizionare', 13, 500), role('procurementTitle', 'Titlul comenzii', 'Aprovizionare', 13, 600),
  role('procurementDeadline', 'Deadline', 'Aprovizionare', 11), role('procurementMeta', 'Data modificării și autor', 'Aprovizionare', 10),
  role('procurementTableHead', 'Headerele coloanelor', 'Aprovizionare', 11, 600), role('procurementMaterial', 'Material, cod produs, format și furnizor', 'Aprovizionare', 12, 500),
  role('procurementQuantity', 'Cantități', 'Aprovizionare', 12, 600), role('procurementPrice', 'Prețuri și totaluri', 'Aprovizionare', 12, 600),
  role('procurementStatus', 'Statusul materialului', 'Aprovizionare', 10, 600), role('procurementControls', 'Filtre, căutare și butoane', 'Aprovizionare', 11, 500), role('procurementNotes', 'Observații', 'Aprovizionare', 13),
  role('warehouseName', 'Denumirea materialului', 'Magazie', 14, 600), role('warehouseCategory', 'Categorii și subcategorii', 'Magazie', 12, 500),
  role('warehouseCode', 'Codul produsului', 'Magazie', 10, 500), role('warehouseFormat', 'Denumirile formatelor', 'Magazie', 11, 500),
  role('warehouseStock', 'Stocuri și cantități', 'Magazie', 11, 600), role('warehousePrice', 'Prețuri', 'Magazie', 11, 600), role('warehouseControls', 'Filtre, căutare și butoane', 'Magazie', 12, 500),
  role('calendarDay', 'Numele zilelor', 'Calendar', 12, 700), role('calendarDate', 'Date calendaristice', 'Calendar', 11, 600),
  role('calendarNumber', 'Numărul comenzii', 'Calendar', 10, 700), role('calendarClient', 'Clientul pe cartonaș', 'Calendar', 12, 700),
  role('calendarTitle', 'Titlul lucrării pe cartonaș', 'Calendar', 11), role('calendarNotes', 'Observații și text liber', 'Calendar', 10),
  role('calendarStatus', 'Status și marcaj livrat', 'Calendar', 9, 700, 20), role('calendarClock', 'Inițialele ceasurilor', 'Calendar', 8, 800),
  role('calendarMachine', 'Denumirile departamentelor', 'Calendar', 11, 600),
  role('calendarWindowHeading', 'Headerele ferestrelor', 'Ferestre calendar', 14, 700),
  role('calendarWindowNumber', 'Numărul comenzii în fereastră', 'Ferestre calendar', 12, 700),
  role('calendarWindowClient', 'Clientul în fereastră', 'Ferestre calendar', 16, 700, 30),
  role('calendarWindowTitle', 'Titlul în fereastră', 'Ferestre calendar', 14),
  role('calendarJobTitle', 'Client / titlu în sertarul departamentului', 'Ferestre calendar', 12, 700),
  role('calendarJobDetails', 'Detalii și instrucțiuni în sertar', 'Ferestre calendar', 11),
  role('calendarProgress', 'Procente și pași de progres', 'Ferestre calendar', 10, 600, 22),
  role('ordersHead', 'Headerele coloanelor', 'Lista de comenzi', 11, 700), role('ordersNumber', 'Numărul comenzii', 'Lista de comenzi', 12, 600),
  role('ordersClient', 'Clientul', 'Lista de comenzi', 14, 700), role('ordersTitle', 'Titlul comenzii', 'Lista de comenzi', 14, 500),
  role('ordersDetails', 'Agent, departamente și logistică', 'Lista de comenzi', 10, 600), role('ordersDeadline', 'Deadline', 'Lista de comenzi', 10, 600),
  role('ordersStatus', 'Status și prioritate', 'Lista de comenzi', 10, 600, 22), role('ordersFilters', 'Filtre, căutare și controale', 'Lista de comenzi', 12, 500),
  role('operatorHeader', 'Departament și headere de secțiune', 'Mod operator', 18, 700), role('operatorNumber', 'Număr comandă, ordine și dată', 'Mod operator', 10, 600),
  role('operatorClient', 'Clientul', 'Mod operator', 16, 700, 30), role('operatorTitle', 'Titlul lucrării', 'Mod operator', 14, 600),
  role('operatorDescription', 'Descriere și mențiuni', 'Mod operator', 13), role('operatorInstructions', 'Instrucțiuni pentru operator', 'Mod operator', 12),
  role('operatorPaths', 'Adresele fișierelor', 'Mod operator', 11), role('operatorProgress', 'Procente și pași de progres', 'Mod operator', 10, 600, 22),
  role('operatorStatus', 'Rulează, pauză, problemă, gata', 'Mod operator', 11, 700, 22), role('operatorActions', 'Textele butoanelor de acțiune', 'Mod operator', 12, 700, 22),
] as const;
export type TypographyRole = typeof TYPOGRAPHY_ROLES[number]['id'];
export type TypographyValue = { size: number | null; color: string | null; weight: number | null };
export type TypographySettings = Record<TypographyRole, TypographyValue>;
export type TypographyScope = { scope: 'global' | 'user'; userId?: string };
export type TypographySnapshot = { settings: TypographySettings; revision: number; canManage: boolean; updatedAt?: string; scope?: 'global' | 'user'; userId?: string; personalEnabled?: boolean; inheritedSettings?: TypographySettings; users?: { id: string; name: string }[] };
export const TYPOGRAPHY_EVENT = 'ui-typography-updated';
/** Null properties inherit the firm's value; only explicit personal values win. */
export function mergeTypography(global: TypographySettings, personal: TypographySettings): TypographySettings {
  return Object.fromEntries(TYPOGRAPHY_ROLES.map(role => [role.id, {
    size: personal[role.id].size ?? global[role.id].size,
    color: personal[role.id].color ?? global[role.id].color,
    weight: personal[role.id].weight ?? global[role.id].weight,
  }])) as TypographySettings;
}
export function normalizeTypography(raw?: unknown): TypographySettings {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  return Object.fromEntries(TYPOGRAPHY_ROLES.map(role => {
    const item = input[role.id] && typeof input[role.id] === 'object' ? input[role.id] as Partial<TypographyValue> : {};
    return [role.id, {
      size: Number.isInteger(item.size) && Number(item.size) >= role.min && Number(item.size) <= role.max ? Number(item.size) : null,
      color: typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color.toLowerCase() : null,
      weight: [400, 500, 600, 700, 800].includes(Number(item.weight)) ? Number(item.weight) : null,
    }];
  })) as TypographySettings;
}
export function typographyPreset(name: 'compact' | 'balanced' | 'readable'): TypographySettings {
  const result = normalizeTypography();
  if (name !== 'balanced') for (const role of TYPOGRAPHY_ROLES) result[role.id].size = Math.max(role.min, Math.min(role.max, name === 'compact' ? Math.round(role.size * .9) : role.size + 2));
  return result;
}
export function typographyCss(settings: TypographySettings, preview = false) {
  const safe = normalizeTypography(settings);
  return TYPOGRAPHY_ROLES.map(role => {
    const value = safe[role.id], selectors = [`[data-ui-type="${role.id}"]`];
    if (role.id === 'ordersFilters') selectors.push('[data-ui-type-group="ordersFilters"] :is(input,button,a,label,summary,span)');
    if (role.id === 'operatorActions') selectors.push('[data-ui-type-group="operatorActions"] :is(button,a)');
    if (['procurementMaterial', 'procurementQuantity', 'procurementPrice', 'procurementControls', 'warehouseControls'].includes(role.id)) selectors.push(`[data-ui-type-group="${role.id}"] :is(input,button,a,label,summary,select,textarea)`);
    if (role.id === 'warehouseStock') selectors.push('[data-ui-type-group="warehouseStock"] :is(span,b,p,button)');
    if (role.id === 'orderedControls') selectors.push('[data-ordered-materials-view] :is(button,input,select,label)');
    const size = value.size ?? (preview ? role.size : null), weight = value.weight ?? (preview ? role.weight : null);
    const rules = [size !== null ? `font-size:${size}px!important;line-height:${role.id === 'calendarClock' ? 1 : 1.3}!important` : '', value.color ? `color:${value.color}!important` : preview ? 'color:var(--type-auto-color,inherit)!important' : '', weight !== null ? `font-weight:${weight}!important` : ''].filter(Boolean);
    return rules.length ? `${selectors.map(selector => (preview ? '[data-typography-preview] ' : '') + selector).join(',')}{${rules.join(';')}}` : '';
  }).filter(Boolean).join('\n');
}
