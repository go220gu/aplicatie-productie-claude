export type Currency = 'EUR' | 'RON';
export type ConsumptionKind = 'materiale' | 'procese' | 'ambalare';
export type QuotePricing = { expression: string; multiplier: number; discount: number };
export const DIRECT_QUOTE_PRICING: QuotePricing = { expression: 'materiale + procese + ambalare', multiplier: 1, discount: 0 };
/** Arithmetic only: no evaluation of JavaScript, functions or property access. */
export function pricingExpression(expression: string, variables: Record<string, number | string>): string {
  if (!expression.trim() || expression.length > 500) throw new Error('Completează formula (maximum 500 caractere).');
  const tokens = expression.match(/materiale|procese|ambalare|multiplicator|\d+(?:[.,]\d+)?|[()+*/-]/g) || [];
  if (tokens.join('') !== expression.replace(/\s/g, '')) throw new Error('Formula acceptă materiale, procese, ambalare, multiplicator, numere și + − × / ( ).');
  let index = 0;
  const atom = (): string => {
    const token = tokens[index++];
    if (token === '+' || token === '-') return `(${token}${atom()})`;
    if (token === '(') { const result = sum(); if (tokens[index++] !== ')') throw new Error('Verifică parantezele formulei.'); return `(${result})`; }
    if (token && Object.hasOwn(variables, token)) return `(${variables[token]})`;
    if (token && /^\d+(?:[.,]\d+)?$/.test(token)) return token.replace(',', '.');
    throw new Error('Formula este incompletă.');
  };
  const product = (): string => { let result = atom(); while (tokens[index] === '*' || tokens[index] === '/') { const op = tokens[index++]; result = `(${result}${op}${atom()})`; } return result; };
  const sum = (): string => { let result = product(); while (tokens[index] === '+' || tokens[index] === '-') { const op = tokens[index++]; result = `(${result}${op}${product()})`; } return result; };
  const result = sum(); if (index !== tokens.length) throw new Error('Verifică operatorii formulei.'); return result;
}
export function restoreQuotePricing(value: unknown): QuotePricing {
  const p = value as QuotePricing;
  if (!p || typeof p.expression !== 'string' || !Number.isFinite(p.multiplier) || p.multiplier < 0 || p.multiplier > 10000 || !Number.isFinite(p.discount) || p.discount < 0 || p.discount > 100) throw new Error('Formula, multiplicatorul sau discountul sunt invalide.');
  pricingExpression(p.expression, { materiale: 1, procese: 1, ambalare: 1, multiplicator: 1 });
  return { expression: p.expression, multiplier: p.multiplier, discount: p.discount };
}
export function priceByFormula(pricing: QuotePricing, groups: Record<ConsumptionKind, number>): number {
  restoreQuotePricing(pricing);
  const expression = pricingExpression(pricing.expression, { ...groups, multiplicator: pricing.multiplier });
  // The expression above contains only validated numeric literals and arithmetic.
  const tokens = expression.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|[()+*/-]/gi) || [];
  let cursor = 0;
  const atom = (): number => { const t = tokens[cursor++]; if (t === '+') return atom(); if (t === '-') return -atom(); if (t === '(') { const n = sum(); if (tokens[cursor++] !== ')') throw new Error('Formulă invalidă.'); return n; } return Number(t); };
  const product = (): number => { let n = atom(); while (tokens[cursor] === '*' || tokens[cursor] === '/') { const op = tokens[cursor++], b = atom(); n = op === '*' ? n * b : n / b; } return n; };
  const sum = (): number => { let n = product(); while (tokens[cursor] === '+' || tokens[cursor] === '-') { const op = tokens[cursor++], b = product(); n = op === '+' ? n + b : n - b; } return n; };
  const result = sum() * (1 - pricing.discount / 100);
  if (!Number.isFinite(result) || result < 0 || cursor !== tokens.length) throw new Error('Formula produce un rezultat invalid (verifică împărțirea la zero).');
  return result;
}
export type ConsumptionRow = {
  id: string; kind: ConsumptionKind; name: string; format: string; unit: string;
  quantity: number; price: number; currency: Currency; fixed: boolean;
  /** De unde se cumpără. */
  links?: string[];
};
export type ProductData = {
  name: string; code: string; category: string; description: string; unit: string;
  baseQuantity: number; exchangeRate: number; markup: number; currency: Currency;
  consumption: ConsumptionRow[];
  pricing?: QuotePricing;
};
export type StandardProduct = ProductData & {
  id: string; archived: boolean; images: string[]; collectionId: string; collectionName: string;
};
export type QuoteLine = {
  id: string; productId: string; name: string; code: string; description: string; unit: string;
  quantity: number; unitPrice: number; discount: number; images: string[];
};
export type StandardQuote = {
  reference: string; date: string; validUntil: string; client: string; contact: string;
  issuer: string; issuerDetails: string; currency: Currency; exchangeRate: number;
  vat: number; delivery: string; payment: string; notes: string; logo: string; lines: QuoteLine[];
  pdfSettings?: QuotePdfSettings;
};
export type QuotePdfSettings = {
  claim: string; introLabel: string; documentLabel: string; specificationsLabel: string; conditionsLabel: string; footerText: string;
  showClaim: boolean; showIntroLabel: boolean; showLogo: boolean; showContact: boolean; showValidity: boolean; showProductCode: boolean;
  showQuantity: boolean; showPrices: boolean; showTotals: boolean; showVat: boolean; showConditions: boolean; showDelivery: boolean;
  showPayment: boolean; showCommercialDescription: boolean; showExchangeRate: boolean; showIssuerDetails: boolean; showPageNumbers: boolean;
  showProductPages: boolean; showSpecifications: boolean; showProductImages: boolean; showProductPrices: boolean;
  accentColor: string; imageFit: 'contain' | 'cover'; imageHeight: number; extraImages: { id: string; src: string; caption: string }[];
};
export const DEFAULT_QUOTE_PDF: QuotePdfSettings = {
  claim: 'O soluție pregătită pentru tine.', introLabel: 'PROPUNERE COMERCIALĂ', documentLabel: 'OFERTĂ COMERCIALĂ', specificationsLabel: 'DESCRIERE ȘI SPECIFICAȚII', conditionsLabel: 'CONDIȚII COMERCIALE', footerText: '',
  showClaim: true, showIntroLabel: true, showLogo: true, showContact: true, showValidity: true, showProductCode: true,
  showQuantity: true, showPrices: true, showTotals: true, showVat: true, showConditions: true, showDelivery: true,
  showPayment: true, showCommercialDescription: true, showExchangeRate: true, showIssuerDetails: true, showPageNumbers: true,
  showProductPages: true, showSpecifications: true, showProductImages: true, showProductPrices: true,
  accentColor: '#4f46e5', imageFit: 'contain', imageHeight: 235, extraImages: [],
};
export function restoreQuotePdfSettings(value: unknown): QuotePdfSettings {
  const data = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const result = { ...DEFAULT_QUOTE_PDF, extraImages: [] } as QuotePdfSettings;
  for (const key of Object.keys(DEFAULT_QUOTE_PDF) as (keyof QuotePdfSettings)[]) {
    if (typeof DEFAULT_QUOTE_PDF[key] === 'boolean' && typeof data[key] === 'boolean') (result as unknown as Record<string, unknown>)[key] = data[key];
  }
  for (const key of ['claim', 'introLabel', 'documentLabel', 'specificationsLabel', 'conditionsLabel', 'footerText'] as const) if (typeof data[key] === 'string') result[key] = data[key].slice(0, key === 'footerText' ? 300 : 180);
  if (typeof data.accentColor === 'string' && /^#[a-f\d]{6}$/i.test(data.accentColor)) result.accentColor = data.accentColor;
  if (data.imageFit === 'cover') result.imageFit = 'cover';
  if (typeof data.imageHeight === 'number' && Number.isFinite(data.imageHeight)) result.imageHeight = Math.min(350, Math.max(100, data.imageHeight));
  if (Array.isArray(data.extraImages)) result.extraImages = data.extraImages.slice(0, 8).flatMap(raw => raw && typeof raw.id === 'string' && typeof raw.src === 'string' && /^(data:image\/(jpeg|png|webp);base64,|https?:\/\/|blob:)/i.test(raw.src) && raw.src.length < 2500000 ? [{ id: raw.id.slice(0, 80), src: raw.src, caption: typeof raw.caption === 'string' ? raw.caption.slice(0, 1000) : '' }] : []);
  return result;
}
export type MaterialOption = { id: string; nume: string; pret_unitar?: number; moneda?: Currency; unitate_masura?: string; formate_suportate?: string[] };
export type FormatOption = { id: string; nume: string; material_id?: string; factor_conversie?: number; pret_unitar?: number; moneda?: Currency };
export type ProcessOption = { id: string; nume: string; um?: string; pret_implicit?: number; moneda?: Currency };
export const CONSUMPTION_LABELS: Record<ConsumptionKind, string> = { materiale: 'Materiale', procese: 'Procese', ambalare: 'Ambalare' };
export const PRODUCT_COLLECTION = 'produse_standard';
export const QUOTE_COLLECTION = 'oferte_standard';
export function newProduct(): ProductData {
  return {name:'',code:'',category:'',description:'',unit:'buc',baseQuantity:1,exchangeRate:4.97,markup:30,currency:'EUR',consumption:[]};
}
export function newConsumption(kind: ConsumptionKind): ConsumptionRow {
  return {id:crypto.randomUUID(),kind,name:'',format:'',unit:kind==='procese'?'op':'buc',quantity:1,price:0,currency:'EUR',fixed:false};
}
export function money(value: number, currency: Currency) {
  return new Intl.NumberFormat('ro-RO',{style:'currency',currency}).format(value);
}
export function convertCurrency(value: number, from: Currency, to: Currency, rate: number) {
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('Cursul EUR/RON trebuie să fie mai mare decât zero.');
  return from === to ? value : from === 'EUR' ? value * rate : value / rate;
}
export const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
export function productErrors(product: ProductData): string[] {
  const errors: string[]=[];
  if (product.pricing) try { restoreQuotePricing(product.pricing); } catch { errors.push('Verifică formula de vânzare.'); }
  if (!product.name.trim()) errors.push('Completează denumirea produsului.');
  if (!product.unit.trim()) errors.push('Completează unitatea de măsură.');
  if (!Number.isFinite(product.baseQuantity) || product.baseQuantity <= 0) errors.push('Cantitatea de referință trebuie să fie pozitivă.');
  if (!Number.isFinite(product.exchangeRate) || product.exchangeRate <= 0) errors.push('Cursul EUR/RON trebuie să fie pozitiv.');
  if (!Number.isFinite(product.markup) || product.markup < 0 || product.markup > 10000) errors.push('Adaosul trebuie să fie între 0 și 10000%.');
  if (!['EUR','RON'].includes(product.currency)) errors.push('Monedă invalidă.');
  if (!product.consumption.length) errors.push('Adaugă cel puțin un material, proces sau ambalaj.');
  for (const [index,row] of product.consumption.entries()) {
    if (!row.name.trim() || !row.unit.trim() || !Object.hasOwn(CONSUMPTION_LABELS,row.kind) || !['EUR','RON'].includes(row.currency)
      || !Number.isFinite(row.quantity) || row.quantity <= 0 || !Number.isFinite(row.price) || row.price < 0) errors.push(`Verifică denumirea, UM, cantitatea și prețul pe rândul ${index+1} din consum.`);
  }
  return errors;
}
/** Quantities describe a reference batch. Fixed operations apply once per quoted batch. */
export function calculateProduct(product: ProductData, quantity = product.baseQuantity, currency = product.currency, rate = product.exchangeRate) {
  if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(product.baseQuantity) || product.baseQuantity <= 0) throw new Error('Cantitate invalidă.');
  const groups: Record<ConsumptionKind,number>={materiale:0,procese:0,ambalare:0};
  for (const row of product.consumption) {
    const cost = row.quantity * row.price * (row.fixed ? 1 : quantity / product.baseQuantity);
    groups[row.kind] += convertCurrency(cost,row.currency,currency,rate);
  }
  const cost=Object.values(groups).reduce((a,b)=>a+b,0);
  return { groups, cost, costPerUnit:cost/quantity, unitPrice:roundMoney((product.pricing ? priceByFormula(product.pricing, groups) : cost*(1+product.markup/100))/quantity) };
}
export function materialFormatPrice(material: MaterialOption, format?: FormatOption): {price:number;currency:Currency} {
  if (format?.pret_unitar != null && format.pret_unitar > 0) return {price:format.pret_unitar,currency:format.moneda || material.moneda || 'EUR'};
  return {price:(material.pret_unitar || 0)*(format?.factor_conversie || 1),currency:material.moneda || 'EUR'};
}
export function quoteLine(product: StandardProduct, quantity: number, currency: Currency, rate: number, images: string[]): QuoteLine {
  return {id:crypto.randomUUID(),productId:product.id,name:product.name,code:product.code,description:product.description,unit:product.unit,quantity,
    unitPrice:calculateProduct(product,quantity,currency,rate).unitPrice,discount:0,images:images.slice(0,3)};
}
export function quoteTotals(quote: Pick<StandardQuote,'lines'|'vat'>) {
  const lines=quote.lines.map(row=>roundMoney(row.quantity*row.unitPrice*(1-row.discount/100)));
  const net=roundMoney(lines.reduce((a,b)=>a+b,0));
  const vat=roundMoney(net*quote.vat/100);
  return {lines,net,vat,total:roundMoney(net+vat)};
}
export function quoteErrors(quote: StandardQuote) {
  const errors:string[]=[];
  if (!quote.reference.trim() || !quote.client.trim() || !quote.issuer.trim()) errors.push('Completează numărul ofertei, clientul și emitentul.');
  const validDate=(value:string)=>{const date=new Date(value+'T12:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;};
  if (!validDate(quote.date) || !validDate(quote.validUntil) || quote.validUntil<quote.date) errors.push('Verifică data și valabilitatea ofertei.');
  if (!['EUR','RON'].includes(quote.currency) || !Number.isFinite(quote.exchangeRate) || quote.exchangeRate<=0) errors.push('Verifică moneda și cursul valutar.');
  if (!Number.isFinite(quote.vat) || quote.vat<0 || quote.vat>100) errors.push('TVA trebuie să fie între 0 și 100%.');
  if (!quote.lines.length || quote.lines.length>30) errors.push('Oferta trebuie să conțină între 1 și 30 de produse.');
  for (const row of quote.lines) if (!row.name.trim() || !row.unit.trim() || !Number.isFinite(row.quantity) || row.quantity<=0 || !Number.isFinite(row.unitPrice) || row.unitPrice<0 || !Number.isFinite(row.discount) || row.discount<0 || row.discount>100) errors.push(`Verifică datele comerciale pentru ${row.name || 'produs'}.`);
  return errors;
}
/** Only explicit commercial fields may reach the PDF or saved quote snapshot. */
export function commercialQuote(quote: StandardQuote): StandardQuote {
  return {reference:quote.reference,date:quote.date,validUntil:quote.validUntil,client:quote.client,contact:quote.contact,issuer:quote.issuer,issuerDetails:quote.issuerDetails,
    currency:quote.currency,exchangeRate:quote.exchangeRate,vat:quote.vat,delivery:quote.delivery,payment:quote.payment,notes:quote.notes,logo:quote.logo,
    ...(quote.pdfSettings ? { pdfSettings: restoreQuotePdfSettings(quote.pdfSettings) } : {}),
    lines:quote.lines.map(row=>({id:row.id,productId:row.productId,name:row.name,code:row.code,description:row.description,unit:row.unit,quantity:row.quantity,unitPrice:row.unitPrice,discount:row.discount,images:row.images.slice(0,8)}))};
}
