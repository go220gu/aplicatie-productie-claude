import type PocketBase from 'pocketbase';
import { categoryPath, type WarehouseCategory } from './warehouseOrganization';
import { createWarehouseRecord, type WarehouseCreationProgress } from './warehouseSaving';
import { MATERIAL_UNITS, validateMaterialCreation } from './materialCreation';

export const BATCH_COLUMNS = ['Categorie', 'Subcategorie', 'Nume', 'Cod produs', 'Unitate de bază', 'Preț unitate de bază', 'Monedă', 'Format', 'Multiplicator format'];
export type BatchMaterial = { key: string; rows: number[]; path: string[]; name: string; code: string; unit: string; price: number | null; currency: 'EUR' | 'RON'; formats: { name: string; factor: number }[]; existing?: string };
export type BatchCatalog = { categories: WarehouseCategory[]; materials: { id: string; nume: string; cod_produs?: string }[] };
export type BatchPlan = { materials: BatchMaterial[]; missing: string[]; errors: string[] };
const norm = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
const pathKey = (parts: string[]) => parts.map(norm).join(' / ');
const number = (value: string, label: string, optional = false) => { if (!value.trim() && optional) return null; const result = Number(value.replace(/\s/g, '').replace(',', '.')); if (!value.trim() || !Number.isFinite(result) || result < 0 || result > 1e9) throw Error(`${label}: număr invalid.`); return result; };
export function planWarehouseBatch(rows: string[][], catalog: BatchCatalog): BatchPlan {
  const materials: BatchMaterial[] = [], errors: string[] = [], groups = new Map<string, BatchMaterial>();
  if (rows.length > 5000) return { materials, missing: [], errors: ['Fișierul poate conține cel mult 5000 de rânduri.'] };
  rows.forEach((cells, index) => {
    if (!cells.some(cell => cell.trim())) return;
    try {
      const [category = '', subcategory = '', rawName = '', rawCode = '', rawUnit = '', rawPrice = '', rawCurrency = '', rawFormat = '', rawFactor = ''] = cells;
      const path = [category.trim(), ...subcategory.split('/').map(value => value.trim()).filter(Boolean)], name = rawName.trim(), code = rawCode.trim(), unit = rawUnit.trim(), currency = (rawCurrency.trim().toUpperCase() || 'EUR') as 'EUR' | 'RON', price = number(rawPrice, 'Preț', true);
      if (!path[0] || path.some(part => part.length > 150)) throw Error('Completează categoria (maximum 150 caractere pe nivel).');
      if (!MATERIAL_UNITS.includes(unit)) throw Error(`Unitate necunoscută. Folosește: ${MATERIAL_UNITS.join(', ')}.`);
      const format = rawFormat.trim(), factor = format ? number(rawFactor, 'Multiplicator format') : null;
      if (!format && rawFactor.trim()) throw Error('Multiplicatorul necesită o denumire de format.');
      validateMaterialCreation({ name, categoryId: '', unit, price, currency, productCode: code, formats: format ? [{ key: 'row', name: format, factor }] : [] });
      const identity = code ? `code:${norm(code)}` : `name:${norm(name)}`;
      const prior = groups.get(identity);
      if (prior && JSON.stringify([pathKey(prior.path),prior.name,prior.unit,prior.price,prior.currency,prior.code]) !== JSON.stringify([pathKey(path),name,unit,price,currency,code])) throw Error('Același material are date de bază diferite pe mai multe rânduri.');
      const existing = catalog.materials.find(item => code && norm(item.cod_produs || '') === norm(code) || norm(item.nume) === norm(name));
      const item = prior || { key: `row:${index + 2}`, rows: [], path, name, code, unit, price, currency, formats: [], existing: existing?.id };
      if (!prior) { groups.set(identity, item); materials.push(item); }
      item.rows.push(index + 2);
      if (format) { const previous = item.formats.find(row => norm(row.name) === norm(format)); if (previous && previous.factor !== factor) throw Error('Același format are multiplicatori diferiți.'); if (!previous) item.formats.push({ name: format, factor: factor! }); }
      validateMaterialCreation({ name, categoryId: '', unit, price, currency, formats: item.formats.map((row,i) => ({ key: String(i), name: row.name, factor: row.factor })) });
    } catch (error) { errors.push(`Rândul ${index + 2}: ${(error as Error).message}`); }
  });
  if (!materials.length && !errors.length) errors.push('Fișierul nu conține materiale.');
  const known = new Set(catalog.categories.map(category => norm(categoryPath(catalog.categories, category.id))));
  const missing = new Set<string>();
  for (const material of materials.filter(row => !row.existing)) for (let n = 1; n <= material.path.length; n++) { const parts = material.path.slice(0,n); if (!known.has(pathKey(parts))) missing.add(parts.join(' / ')); }
  return { materials, missing: [...missing], errors };
}
export async function readWarehouseBatch(file: File) {
  if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 5e6) throw Error('Încarcă un fișier .xlsx de cel mult 5 MB.');
  const Excel = (await import('exceljs')).default, workbook = new Excel.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = workbook.getWorksheet('Materiale'); if (!sheet) throw Error('Lipsește foaia „Materiale”. Folosește template-ul descărcat.');
  if (sheet.rowCount > 5001) throw Error('Fișierul poate conține cel mult 5000 de rânduri.');
  const text = (value: unknown): string => { if (value === null || value === undefined) return ''; if (typeof value !== 'object') return String(value); const rich = value as { result?: unknown; formula?: unknown; richText?: { text: string }[]; text?: string }; if (rich.formula) { if (rich.result === undefined) throw Error('Recalculează formulele în Excel și salvează fișierul înainte de import.'); return text(rich.result); } return rich.richText?.map(part => part.text).join('') || rich.text || ''; };
  if (BATCH_COLUMNS.some((label,i) => norm(text(sheet.getRow(1).getCell(i + 1).value)) !== norm(label))) throw Error('Coloanele nu corespund template-ului. Nu redenumi și nu muta headerele.');
  return Array.from({ length: Math.max(0,sheet.rowCount - 1) },(_,i) => BATCH_COLUMNS.map((_,col) => text(sheet.getRow(i + 2).getCell(col + 1).value)));
}
export async function warehouseBatchTemplate() {
  const Excel = (await import('exceljs')).default, workbook = new Excel.Workbook(), sheet = workbook.addWorksheet('Materiale');
  sheet.columns = BATCH_COLUMNS.map((header,i) => ({ header, width: [24,28,45,20,19,22,12,28,24][i] }));
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; sheet.getRow(1).height = 28;
  sheet.getRow(1).eachCell(cell => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF3659E3' } }; });
  sheet.views = [{ state: 'frozen', ySplit: 1 }]; sheet.autoFilter = 'A1:I1';
  for (let row = 2; row <= 501; row++) { sheet.getCell(row,5).dataValidation = { type: 'list', allowBlank: false, formulae: [`"${MATERIAL_UNITS.join(',')}"`] }; sheet.getCell(row,7).dataValidation = { type: 'list', allowBlank: true, formulae: ['"EUR,RON"'] }; }
  const help = workbook.addWorksheet('Instrucțiuni'); help.getColumn(1).width = 110;
  ['Completează foaia Materiale. Nu modifica headerele.', 'Un material cu mai multe formate: câte un rând pentru fiecare format, cu aceleași date de bază.', 'Categorie, Nume și Unitate de bază sunt obligatorii. Subcategoria poate conține niveluri separate prin /.', 'Prețul poate fi gol. Moneda implicită este EUR; poți folosi și RON.', 'Formatul este opțional. Dacă îl completezi, multiplicatorul trebuie să fie pozitiv și corect pentru unitatea de bază.', 'Exemplu: format 2050 x 3050 mm, unitate mp, multiplicator 6,2525.', 'Stocurile inițiale sunt zero. Materialele existente după nume sau cod sunt omise, fără a fi modificate.', 'La încărcare verifici previzualizarea și aprobi crearea categoriilor care lipsesc. Importul începe numai după confirmare.', 'Maximum 5000 de rânduri și fișier de 5 MB. Formulele trebuie recalculate și salvate în Excel.'].forEach(value => help.addRow([value]));
  return new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export type BatchProgress = { records: WarehouseCreationProgress; done: string[]; skipped: string[] };
export async function loadBatchCatalog(pb: PocketBase): Promise<BatchCatalog> {
  const [categories,materials] = await Promise.all([pb.collection('categorii_materiale').getFullList({ fields: 'id,nume,parent_id', requestKey: null }),pb.collection('materiale').getFullList({ fields: 'id,nume,cod_produs', requestKey: null })]);
  return { categories: categories as unknown as WarehouseCategory[], materials: materials.map(item => ({ id: item.id, nume: String(item.nume || ''), cod_produs: String(item.cod_produs || '') })) };
}
export async function commitWarehouseBatch(pb: PocketBase, plan: BatchPlan, approved: Set<string>, progress: BatchProgress, onProgress: () => void) {
  if (plan.errors.length) throw Error('Corectează erorile din Excel înainte de import.');
  if (plan.missing.some(path => !approved.has(path))) throw Error('Confirmă crearea fiecărei categorii/subcategorii lipsă.');
  const catalog = await loadBatchCatalog(pb), paths = new Map(catalog.categories.map(category => [norm(categoryPath(catalog.categories,category.id)),category.id]));
  for (const material of plan.materials) {
    if (progress.done.includes(material.key) || progress.skipped.includes(material.key)) continue;
    const own = progress.records[`material:${material.key}`];
    if (!own && catalog.materials.some(item => material.code && norm(item.cod_produs || '') === norm(material.code) || norm(item.nume) === norm(material.name))) { progress.skipped.push(material.key); onProgress(); continue; }
    let categoryId = '';
    for (let n = 1; n <= material.path.length; n++) {
      const parts = material.path.slice(0,n), key = pathKey(parts); let id = paths.get(key);
      if (!id) {
        if (!approved.has(parts.join(' / ')) && !progress.records[`category:${key}`]) throw Error(`Categoria „${parts.join(' / ')}” nu mai există. Reîncarcă previzualizarea și confirmă crearea ei.`);
        id = await createWarehouseRecord(pb,'categorii_materiale',`category:${key}`,{ nume: parts[parts.length - 1], ...(categoryId ? { parent_id: categoryId } : {}) },progress.records);
        const saved = categoryId ? await pb.collection('categorii_materiale').update(id,{parent_id:categoryId},{requestKey:null}) : await pb.collection('categorii_materiale').getOne(id,{requestKey:null});
        if (categoryId && saved.parent_id !== categoryId) throw Error('Subcategoria nu poate fi legată. Verifică existența câmpului parent_id în categorii_materiale.');
        paths.set(key,id);
      }
      categoryId = id;
    }
    const id = await createWarehouseRecord(pb,'materiale',`material:${material.key}`,{ nume: material.name,categorie_id: categoryId,unitate_masura: material.unit,pret_unitar: material.price ?? 0,moneda: material.currency,stoc_curent: 0,...(material.code ? { cod_produs: material.code } : {}) },progress.records);
    if (material.code) { const saved = await pb.collection('materiale').update(id,{cod_produs:material.code},{requestKey:null}); if (saved.cod_produs !== material.code) throw Error('Codul produsului nu a fost reținut. Verifică existența câmpului cod_produs în materiale.'); }
    for (const [index,format] of material.formats.entries()) await createWarehouseRecord(pb,'formate',`format:${material.key}:${index}`,{ nume: format.name,material_id: id,factor_conversie: format.factor,stoc: 0 },progress.records);
    progress.done.push(material.key); catalog.materials.push({ id,nume: material.name,cod_produs: material.code }); onProgress();
  }
}
