"use client";

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import pb from '@/lib/pocketbase';
import { categoryTree, type WarehouseCategory } from '@/lib/warehouseOrganization';
import { Plus, Trash2, Save, X } from 'lucide-react';
import { createWarehouseMaterial, inferMaterialFormatFactor, MATERIAL_UNITS, MaterialDuplicateError, type MaterialCreationProgress, type MaterialCreationResult } from '@/lib/materialCreation';
import type { CatalogMaterial } from '@/lib/catalogMateriale';

type FormatRow = { id: string; nume: string; factor: string; manual: boolean };
type Props = {
  open: boolean; initialNume: string; initialUnit?: string; initialPrice?: number | null; initialCurrency?: 'EUR' | 'RON';
  initialFormat?: { name: string; factor: number | null };
  initialProductCode?: string;
  onClose: () => void; onSaved: (result: MaterialCreationResult) => void | Promise<void>;
};
const numberValue = (value: string) => value.trim() ? Number(value.replace(',', '.')) : null;
const input = 'w-full min-w-0 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20';

export default function AddMaterialToMagazieModal({ open, initialNume, initialUnit = 'buc', initialPrice = null, initialCurrency = 'EUR', initialFormat, initialProductCode = '', onClose, onSaved }: Props) {
  const [productCode, setProductCode] = useState('');
  const [nume, setNume] = useState(''), [unit, setUnit] = useState('buc'), [price, setPrice] = useState(''), [currency, setCurrency] = useState<'EUR' | 'RON'>('EUR');
  const [formats, setFormats] = useState<FormatRow[]>([]), [categories, setCategories] = useState<WarehouseCategory[]>([]), [categoryId, setCategoryId] = useState('');
  const [newCategory, setNewCategory] = useState(''), [creatingCategory, setCreatingCategory] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const [categoryError, setCategoryError] = useState(''), [similar, setSimilar] = useState<CatalogMaterial[]>([]), [allowSimilar, setAllowSimilar] = useState(false), [exactDuplicate, setExactDuplicate] = useState(false);
  const progress = useRef<MaterialCreationProgress>({ formats: {} });
  const formatName = initialFormat?.name || '', formatFactor = initialFormat?.factor;
  useEffect(() => {
    if (!open) return;
    const baseUnit = MATERIAL_UNITS.includes(initialUnit) ? initialUnit : 'buc';
    setNume(initialNume.trim()); setUnit(baseUnit); setPrice(initialPrice === null ? '' : String(initialPrice)); setCurrency(initialCurrency);
    setProductCode(initialProductCode);
    setFormats(formatName ? [{ id: crypto.randomUUID(), nume: formatName, factor: String(inferMaterialFormatFactor(formatName, baseUnit) ?? formatFactor ?? ''), manual: false }] : []);
    setCategoryId(''); setNewCategory(''); setError(''); setSimilar([]); setAllowSimilar(false); setExactDuplicate(false); progress.current = { formats: {} };
  }, [open, initialNume, initialUnit, initialPrice, initialCurrency, formatName, formatFactor, initialProductCode]);
  useEffect(() => {
    if (!open) return;
    let live = true; setCategoryError(''); setCategories([]);
    pb.collection('categorii_materiale').getFullList({ sort: 'nume', requestKey: null }).then(list => {
      if (live) setCategories(list.map(record => ({ id: record.id, nume: String(record.nume), parent_id: String(record.parent_id || '') })));
    }).catch(() => { if (live) setCategoryError('Nu am putut încărca categoriile. Poți redeschide fereastra pentru reîncercare.'); });
    return () => { live = false; };
  }, [open]);
  const close = () => {
    if (saving || creatingCategory) return;
    if (progress.current.material && !progress.current.complete && !confirm('Materialul a fost creat, dar unele formate nu au fost salvate. Închizi fără să reîncerci salvarea formatelor?')) return;
    onClose();
  };
  const updateFormat = (id: string, field: 'nume' | 'factor', value: string) => setFormats(rows => rows.map(row => row.id !== id ? row : field === 'factor' ? { ...row, factor: value, manual: true } : { ...row, nume: value, factor: row.manual ? row.factor : String(inferMaterialFormatFactor(value, unit) ?? '') }));
  const createCategory = async () => {
    const name = newCategory.trim(); if (!name) return;
    setCreatingCategory(true); setError('');
    try {
      const record = await pb.collection('categorii_materiale').create({ nume: name });
      setCategories(current => [...current, { id: record.id, nume: name }].sort((a, b) => a.nume.localeCompare(b.nume, 'ro'))); setCategoryId(record.id); setNewCategory('');
    } catch (error) { setError(error instanceof Error ? error.message : 'Categoria nu a putut fi creată.'); }
    finally { setCreatingCategory(false); }
  };
  const save = async () => {
    setSaving(true); setError('');
    try {
      const result = await createWarehouseMaterial(pb, { name: nume, categoryId, unit, productCode, price: numberValue(price), currency, formats: formats.map(row => ({ key: row.id, name: row.nume, factor: numberValue(row.factor) })) }, progress.current, allowSimilar);
      await onSaved(result); onClose();
    } catch (error) {
      if (error instanceof MaterialDuplicateError) { setSimilar(error.candidates); setExactDuplicate(error.exact); setAllowSimilar(false); }
      setError((progress.current.material ? 'Materialul este deja creat. Reîncearcă pentru a continua fără duplicate. ' : '') + (error instanceof Error ? error.message : 'Salvarea nu a reușit.'));
    } finally { setSaving(false); }
  };
  if (!open) return null;
  const locked = saving || creatingCategory || !!progress.current.material;
  return createPortal(<div className="fixed inset-0 z-[240] flex h-dvh w-dvw items-center justify-center bg-black/50 p-3 backdrop-blur-sm" onClick={close}>
    <form role="dialog" aria-modal="true" aria-labelledby="add-warehouse-title" className="flex max-h-[92dvh] w-[calc(100dvw-1.5rem)] min-w-0 max-w-xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl" onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } }} onSubmit={event => { event.preventDefault(); if (!saving && !creatingCategory) void save(); }}>
      <header className="flex items-center justify-between border-b bg-slate-50 p-4"><h2 id="add-warehouse-title" className="text-lg font-bold text-slate-800">Adaugă material în magazie</h2><button type="button" aria-label="Închide adăugare material" disabled={saving || creatingCategory} onClick={close} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"><X size={20} /></button></header>
      <div className="space-y-4 overflow-y-auto p-4">
        <fieldset disabled={locked} className="min-w-0 space-y-4 disabled:opacity-70">
          <label className="block text-xs font-bold text-slate-600">Denumire<input autoFocus required maxLength={200} aria-label="Denumire material nou" className={`${input} mt-1`} value={nume} onChange={event => { setNume(event.target.value); setSimilar([]); setAllowSimilar(false); setExactDuplicate(false); }} /></label>
          <label className="block text-xs font-bold text-slate-600">Cod produs (opțional)<input aria-label="Cod produs material nou" maxLength={200} className={`${input} mt-1`} value={productCode} onChange={event => setProductCode(event.target.value)} /></label>
          <div><label className="block text-xs font-bold text-slate-600">Categorie<select aria-label="Categorie material nou" className={`${input} mt-1`} value={categoryId} onChange={event => setCategoryId(event.target.value)}><option value="">— Fără categorie —</option>{categoryTree(categories).map(category => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>
            {categoryError && <p className="mt-1 text-xs text-amber-700">{categoryError}</p>}
            <div className="mt-2 flex gap-2"><input aria-label="Categorie nouă" maxLength={200} className={input} placeholder="Creează categorie nouă…" value={newCategory} onChange={event => setNewCategory(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void createCategory(); } }} /><button type="button" disabled={!newCategory.trim()} onClick={() => void createCategory()} className="shrink-0 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-700">Creează</button></div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><label className="block text-xs font-bold text-slate-600">Unitate de măsură de bază<select aria-label="UM material nou" className={`${input} mt-1`} value={unit} onChange={event => { const next = event.target.value; setUnit(next); setFormats(rows => rows.map(row => ({ ...row, manual: false, factor: String(inferMaterialFormatFactor(row.nume, next) ?? '') }))); }}>{MATERIAL_UNITS.map(value => <option key={value}>{value}</option>)}</select></label>
            <div><label className="block text-xs font-bold text-slate-600">Preț / {unit} (opțional)<input aria-label="Preț material nou" type="number" min="0" step="any" className={`${input} mt-1`} value={price} onChange={event => setPrice(event.target.value)} /></label><select aria-label="Monedă material nou" className={`${input} mt-1`} value={currency} onChange={event => setCurrency(event.target.value as 'EUR' | 'RON')}><option>EUR</option><option>RON</option></select></div>
          </div>
          <section className="space-y-2 border-t pt-3"><div className="flex items-center justify-between"><h3 className="text-xs font-bold text-slate-600">Formate (opțional)</h3><button type="button" onClick={() => setFormats(rows => [...rows, { id: crypto.randomUUID(), nume: '', factor: unit === 'buc' ? '1' : '', manual: false }])} className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700"><Plus size={14} />Adaugă format</button></div>
            <p className="text-[12px] leading-relaxed text-slate-500">Factorul arată câte {unit} conține un format. Pentru mp se calculează din dimensiuni: 2050 × 3050 mm = 6,2525 mp. Prețul formatului va fi preț / {unit} × factor.</p>
            {formats.map((row, index) => <div key={row.id} className="flex items-end gap-2 rounded-lg border bg-slate-50 p-2"><label className="min-w-0 flex-1 text-[12px] text-slate-600">Denumire format<input required aria-label={`Denumire format ${index + 1}`} className={`${input} mt-1`} placeholder="2050 x 3050 mm" value={row.nume} onChange={event => updateFormat(row.id, 'nume', event.target.value)} /></label><label className="w-28 shrink-0 text-[12px] text-slate-600">{unit} / format<input required type="number" min="0.000001" step="any" aria-label={`Factor format ${index + 1}`} className={`${input} mt-1`} value={row.factor} onChange={event => updateFormat(row.id, 'factor', event.target.value)} /></label><button type="button" aria-label={`Șterge format ${index + 1}`} onClick={() => setFormats(rows => rows.filter(existing => existing.id !== row.id))} className="mb-1 p-2 text-red-500"><Trash2 size={16} /></button></div>)}
          </section>
        </fieldset>
        {!!similar.length && <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><p className="font-semibold">Verifică materialele existente:</p><ul className="list-disc pl-4">{similar.slice(0, 12).map(material => <li key={material.id}>{material.nume} · {material.unitate_masura}</li>)}</ul>{!exactDuplicate && <label className="flex items-start gap-2"><input type="checkbox" checked={allowSimilar} onChange={event => setAllowSimilar(event.target.checked)} />Am verificat: materialul nou este diferit de cele de mai sus.</label>}</div>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
      <footer className="flex justify-end gap-2 border-t bg-slate-50 p-4"><button type="button" disabled={saving || creatingCategory} onClick={close} className="rounded-lg border px-4 py-2 text-sm">Anulare</button><button type="submit" disabled={saving || creatingCategory || exactDuplicate} className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Save size={14} />{saving ? 'Se salvează…' : progress.current.material ? 'Reîncearcă salvarea' : 'Salvează'}</button></footer>
    </form>
  </div>, document.body);
}
