"use client";

import { Camera, Trash2, Settings } from 'lucide-react';
import Image from "next/image";
import React, { useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import WarehouseMaterialNavigation, { type WarehouseMaterialSection } from "@/components/WarehouseMaterialNavigation";
import { MATERIAL_UNITS } from '@/lib/materialCreation';
import WarehouseReservationSummary from '@/components/WarehouseReservationSummary';
import WarehouseStockEditor from '@/components/WarehouseStockEditor';
import useWarehouseInlineSave, { type WarehouseDraftRegistry } from '@/hooks/useWarehouseInlineSave';
import Link from "next/link";
import pb from "@/lib/pocketbase";
import {
  computeMaterialStock,
  describeFormatFactor,
  describeFormatPriceUnit,
  describeFormatStockLine,
  getFormatStockUnitLabel,
  getMaterialPriceLabel,
  mergeFormateForMaterial,
  normalizeUnitLabel,
  type FormatLike,
} from "@/lib/magazieFormate";

import { alertMaterialId, type StockAlert, type StockUser, type StockLog } from '@/lib/warehouseRecords';

export type MagazieMaterial = {
  cod_produs?: string;
  id: string;
  nume: string;
  categorie_id: string;
  pret_unitar: number;
  moneda: string;
  unitate_masura: string;
  stoc_curent: number;
  imagine?: string;
  expand?: {
    formate_via_material_id?: FormatLike[];
    formate_suportate?: FormatLike[];
  };
};

export type MagazieCategorie = { id: string; nume: string };


type Props = {
  initialSection?: WarehouseMaterialSection;
  registerInlineDraft: WarehouseDraftRegistry;
  savingMaterial: boolean;
  onInlineChange: (key: string) => void;
  material: MagazieMaterial;
  categorii: MagazieCategorie[];
  categorieNume?: string;
  variant?: "card" | "embedded";
  alternate?: boolean;
  selected?: boolean;
  selectionDisabled?: boolean;
  onSelect?: () => void;
  editProductCode?: string;
  onEditProductCode?: (value: string) => void;
  isOpen: boolean;
  isEditing: boolean;
  isReadOnly: boolean;
  editPret: string;
  editStocVrac: string;
  editCategorieId: string;
  editUnitate: string;
  numeFormat: string;
  factorFormat: string;
  stocFormatNou: string;
  generatingPdf: boolean;
  uploadingThumbnail: boolean;
  savingFormatPriceId: string | null;
  logMiscari?: StockLog;
  onReloadHistory?: () => void;
  alarmState: 'loading' | 'ready' | 'error';
  onRetryAlarms: () => void;
  stockAlerts: StockAlert[];
  usersList: StockUser[];
  alarmPrag: string;
  alarmUserIds: string[];
  savingAlarm: boolean;
  t: (key: string) => string;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSaveMaterial: () => void;
  onEditPret: (v: string) => void;
  onEditStocVrac: (v: string) => void;
  onEditCategorieId: (v: string) => void;
  onEditUnitate: (v: string) => void;
  onNumeFormat: (v: string) => void;
  onFactorFormat: (v: string) => void;
  onStocFormatNou: (v: string) => void;
  onAddFormat: () => void;
  onUpdateStocFormat: (formatId: string, stoc: string, expected: number) => Promise<boolean>;
  onUpdateStocVrac: (stoc: string, expected: number) => Promise<boolean>;
  onUpdateFormatPrice: (formatId: string, pret: string, moneda: string) => Promise<boolean>;
  onDeleteFormat: (formatId: string) => void;
  onActivateFormat: (template: FormatLike) => void;
  onGeneratePdf: () => void;
  onThumbnailPaste: (e: React.ClipboardEvent) => void;
  onSaveAlarm: () => void;
  onDeactivateAlarm: () => void;
  onAlarmPrag: (v: string) => void;
  onAlarmUserIds: (ids: string[]) => void;
};

function FormatPriceEditor({
  formatId,
  initialPret,
  initialMoneda,
  priceUnit,
  disabled,
  saving,
  onSave,
  register,
  onChangeAction,
}: {
  formatId: string;
  initialPret?: number;
  initialMoneda?: string;
  priceUnit: string;
  disabled: boolean;
  saving: boolean;
  onSave: (formatId: string, pret: string, moneda: string) => Promise<boolean>;
  register: WarehouseDraftRegistry;
  onChangeAction: Props['onInlineChange'];
}) {
  const editor = useWarehouseInlineSave(`price:${formatId}`, { pret: initialPret != null && initialPret > 0 ? String(initialPret) : '', moneda: initialMoneda === 'RON' ? 'RON' : 'EUR' }, value => onSave(formatId, value.pret, value.moneda), register, value => ({ pret: numericSignature(value.pret), moneda: value.moneda }));
  const { pret, moneda } = editor.value;
  const commit = () => { if (!disabled) void editor.commit(); };

  return (
    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
      <input
        type="number"
        min="0"
        step="0.01"
        value={pret}
        aria-label={`Preț format ${formatId}`}
        onChange={(e) => { onChangeAction(`price:${formatId}`); editor.change({ ...editor.value, pret: e.target.value }); }}
        onBlur={commit}
        disabled={disabled || saving || editor.saving}
        placeholder="—"
        className="w-14 border border-violet-200 rounded px-1 py-0.5 text-xs font-bold text-violet-800 text-center focus:border-violet-400 outline-none disabled:opacity-50"
        title={disabled ? undefined : `Preț per ${priceUnit}`}
      />
      <select
        value={moneda}
        aria-label={`Monedă format ${formatId}`}
        onChange={(e) => { onChangeAction(`price:${formatId}`); editor.change({ ...editor.value, moneda: e.target.value }); }}
        onBlur={commit}
        disabled={disabled || saving || editor.saving}
        className="border border-violet-200 rounded px-0.5 py-0.5 text-[10px] font-bold text-violet-700 bg-violet-50 disabled:opacity-50"
      >
        <option value="EUR">€</option>
        <option value="RON">RON</option>
      </select>
      <span className="text-[10px] text-slate-400 whitespace-nowrap">/{priceUnit}</span>
      {saving && <span className="text-[10px] text-slate-400">…</span>}
      {editor.dirty && <span className="text-[10px] text-amber-700" title="Modificare nesalvată">●</span>}
      {editor.error && <button type="button" onClick={commit} className="text-[10px] text-rose-700" title="Reîncearcă salvarea prețului">↻</button>}
    </div>
  );
}

const numericSignature = (value: string) => value.trim() && Number.isFinite(Number(value)) ? Number(value) : value.trim() ? `invalid:${value}` : null;
function FormatStockEditor({ formatId, materialId, stock, onSave, register, onChangeAction }: { formatId: string; materialId: string; stock: number; onSave: Props['onUpdateStocFormat']; register: WarehouseDraftRegistry; onChangeAction: Props['onInlineChange'] }) {
  return <WarehouseStockEditor stock={stock} label={`Stoc format ${formatId}`} editorKey={`stock-details:${materialId}:${formatId}`} readOnly={false} onSave={(value, expected) => onSave(formatId, value, expected)} register={register} onChangeAction={() => onChangeAction(`stock:${materialId}:${formatId}`)} />;
}

export default function MagazieMaterialCard({
  initialSection,
  registerInlineDraft,
  savingMaterial,
  onInlineChange,
  material: m,
  categorii,
  categorieNume,
  variant = "embedded",
  alternate = false,
  isOpen,
  isEditing,
  isReadOnly,
  editPret,
  editStocVrac,
  editCategorieId,
  editUnitate,
  selected, selectionDisabled, onSelect, editProductCode, onEditProductCode,
  numeFormat,
  factorFormat,
  stocFormatNou,
  generatingPdf,
  uploadingThumbnail,
  savingFormatPriceId,
  logMiscari,
  onReloadHistory,
  alarmState,
  onRetryAlarms,
  stockAlerts,
  usersList,
  alarmPrag,
  alarmUserIds,
  savingAlarm,
  t,
  onToggle,
  onEdit,
  onDelete,
  onSaveMaterial,
  onEditPret,
  onEditStocVrac,
  onEditCategorieId,
  onEditUnitate,
  onNumeFormat,
  onFactorFormat,
  onStocFormatNou,
  onAddFormat,
  onUpdateStocFormat,
  onUpdateStocVrac,
  onUpdateFormatPrice,
  onDeleteFormat,
  onActivateFormat,
  onGeneratePdf,
  onThumbnailPaste,
  onSaveAlarm,
  onDeactivateAlarm,
  onAlarmPrag,
  onAlarmUserIds,
}: Props) {
  const { locale } = useLanguage();
  const [section, setSection] = useState<WarehouseMaterialSection>(initialSection || (isEditing ? 'data' : 'formats'));
  const sectionProps = (id: WarehouseMaterialSection) => ({ hidden: section !== id, style: { display: section === id ? undefined : 'none' }, 'data-material-panel': id });
  const um = normalizeUnitLabel(m.unitate_masura);
  const stock = computeMaterialStock(m);
  const formateAfisate = mergeFormateForMaterial(
    m.expand?.formate_via_material_id,
    m.expand?.formate_suportate
  );
  const stockFormatIds = new Set((m.expand?.formate_via_material_id || []).map((x) => x.id));
  const alertForMat = stockAlerts.find(
    (a) => alertMaterialId(a) === m.id
  );

  const outerClass =
    variant === "card"
      ? `${alternate ? 'bg-slate-100' : 'bg-white'} rounded-lg shadow-sm border border-slate-200/90 overflow-hidden hover:border-slate-300 transition-colors`
      : `${alternate ? 'bg-slate-100' : 'bg-white'} border-b last:border-0 hover:bg-slate-50/80 transition-colors`;

  return (
    <div className={outerClass} data-material-id={m.id}>
      <div className={variant === "card" ? "" : ""}>
        {/* Header compact */}
        <div data-tour="warehouse-material-header" className="px-2.5 py-2 flex items-center gap-2">
          {!isReadOnly && onSelect && <input type="checkbox" checked={!!selected} disabled={selectionDisabled} onChange={onSelect} aria-label={`Selectează material ${m.nume}`} className="h-4 w-4 shrink-0 accent-indigo-600" />}
          <button
            type="button"
            onClick={onToggle}
            className="text-blue-500 font-bold w-4 shrink-0 text-xs leading-none"
          >
            {isOpen ? "▼" : "▶"}
          </button>

          <div className="flex-1 min-w-0 cursor-pointer" onClick={onToggle}>
            <div className="flex flex-wrap items-center gap-1.5">
              <p data-ui-type="warehouseName" className="font-semibold text-slate-800 text-sm truncate max-w-full">{m.nume}</p>
              {m.cod_produs && <span data-ui-type="warehouseCode" title="Cod produs" className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">{m.cod_produs}</span>}
              {categorieNume && (
                <span data-ui-type="warehouseCategory" className="text-[9px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-medium">
                  {categorieNume}
                </span>
              )}
              <span className="text-[9px] text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-bold">
                {um}
              </span>
              <span data-ui-type="warehousePrice" className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-bold">
                {getMaterialPriceLabel(m)}
              </span>
            </div>
            <div data-ui-type-group="warehouseStock"><WarehouseReservationSummary materialId={m.id} physical={stock.total} unit={um}/></div>
          </div>

          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
            {(!isReadOnly || isEditing) && (
              <button
                onClick={onEdit}
                title={isEditing ? t("close_edit") : t("edit_btn")}
                className="px-1.5 py-1 text-[10px] border border-slate-200 text-slate-600 rounded hover:bg-blue-50 hover:text-blue-700"
              >
                {isEditing ? "✕" : <Settings size={15} aria-hidden="true"/>}
              </button>
            )}
            <div
              className="w-10 h-10 rounded border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0"
              tabIndex={0}
              onPaste={onThumbnailPaste}
              title="Ctrl+V poză"
            >
              {uploadingThumbnail ? (
                <span className="text-[9px] text-slate-400">…</span>
              ) : m.imagine ? (
                <Image unoptimized width={96} height={96} src={pb.files.getUrl(m, m.imagine)} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-[8px] text-slate-300"><Camera size={16} aria-hidden="true"/></span>
              )}
            </div>
          </div>
        </div>

        <div data-tour="warehouse-stock" aria-label={`Stocuri ${m.nume}`} className="mx-2.5 mb-2 space-y-1.5" onClick={event => event.stopPropagation()}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded border border-slate-200 bg-white/80 px-2 py-1 text-[11px]">
            <span className="font-semibold text-slate-600">{formateAfisate.length ? 'Vrac' : 'Stoc'}</span>
            <WarehouseStockEditor stock={Number(m.stoc_curent) || 0} label={`Stoc vrac ${m.id}`} editorKey={`stock-compact:${m.id}:vrac`} readOnly={isReadOnly} onSave={onUpdateStocVrac} register={registerInlineDraft} onChangeAction={() => onInlineChange(`stock:${m.id}:vrac`)} />
            <span data-ui-type="warehouseStock" className="text-slate-500">{um}</span>
            {formateAfisate.length > 0 && <span data-ui-type="warehouseStock" className="ml-auto font-semibold text-slate-700">Stoc total: {stock.total.toLocaleString('ro-RO', { maximumFractionDigits: 6 })} {um}</span>}
          </div>
          {formateAfisate.length > 0 && <div aria-label={`Stocuri pe formate ${m.nume}`} className="flex flex-wrap gap-1.5">{formateAfisate.map(format => <div key={format.id} className="flex min-w-0 flex-wrap items-center gap-1 rounded border border-slate-200 bg-white/80 px-2 py-1 text-[11px]" title={stockFormatIds.has(format.id) ? 'Stoc pe acest format' : 'Format din catalog, f?r? stoc propriu pe material'}>
            <span data-ui-type="warehouseFormat" className="min-w-0 break-words text-slate-600">{format.nume || 'Format'}</span>
            {stockFormatIds.has(format.id) ? <WarehouseStockEditor stock={Number(format.stoc) || 0} label={`Stoc format ${format.id}`} editorKey={`stock-compact:${m.id}:${format.id}`} readOnly={isReadOnly} onSave={(value, expected) => onUpdateStocFormat(format.id, value, expected)} register={registerInlineDraft} onChangeAction={() => onInlineChange(`stock:${m.id}:${format.id}`)} /> : <><span data-ui-type="warehouseStock" className="font-semibold text-slate-700">Stoc 0</span>{!isReadOnly && <button type="button" onClick={() => onActivateFormat(format)} className="text-[10px] font-semibold text-indigo-600 underline">Activeaz?</button>}</>}
            <span data-ui-type="warehouseStock" className="text-slate-500">{getFormatStockUnitLabel(format.nume || '')}</span>
          </div>)}</div>}
        </div>
        <details data-tour="warehouse-actions" data-ui-type-group="warehouseControls" className="mx-2.5 mb-2 rounded border border-slate-200 bg-white text-xs">
          <summary className="cursor-pointer px-2 py-1.5 font-semibold text-slate-500">{locale === 'en' ? 'Actions' : 'Acțiuni'}</summary>
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 p-2">
            <button
              type="button"
              onClick={onGeneratePdf}
              disabled={generatingPdf}
              title="QR PDF"
              className="px-1.5 py-1 text-[10px] border border-emerald-200 bg-emerald-50 text-emerald-700 rounded hover:bg-emerald-100 disabled:opacity-50"
            >
              {generatingPdf ? "…" : "QR"}
            </button>
            {!isReadOnly && (
              <button
                type="button"
                onClick={onDelete}
                title={t("delete_title")}
                className="px-1.5 py-1 text-[10px] border border-red-100 text-red-600 rounded hover:bg-red-50"
              >
                <Trash2 size={16} aria-hidden="true"/>
              </button>
            )}
          </div>
        </details>
        {(isOpen || isEditing) && (
          <div className="px-2.5 pb-2.5 pl-7 border-t border-slate-100 bg-slate-50/50">
            <WarehouseMaterialNavigation active={section} onChange={setSection} english={locale === 'en'} />
            {isEditing && !isReadOnly && <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-white p-2"><p className="text-xs text-slate-500">Categoria, unitatea de bază, prețul și stocul vrac se salvează cu Actualizează.</p>                    <div className="flex items-end">
                      <button
                        data-tour="warehouse-update" disabled={savingMaterial}
                        onClick={onSaveMaterial}
                        className="w-full bg-blue-600 text-white px-2 py-1 rounded text-xs hover:bg-blue-700 font-bold"
                      >
                        {savingMaterial ? 'Se salvează…' : t("update_btn")}
                      </button>
                    </div>
</div>}
            <section {...sectionProps('data')}>
              {isEditing && !isReadOnly && onEditProductCode ? <label className="mb-3 block text-xs font-semibold text-slate-600">Cod produs (opțional)<input data-ui-type="warehouseCode" aria-label={`Cod produs material ${m.id}`} maxLength={200} value={editProductCode || ''} onChange={event => onEditProductCode(event.target.value)} className="mt-1 w-full rounded border border-slate-300 bg-white p-1.5 text-xs" /></label> : m.cod_produs ? <p className="mb-2 text-xs text-slate-600">Cod produs: <span className="font-semibold">{m.cod_produs}</span></p> : null}
              <dl className="mb-3 grid grid-cols-2 gap-2 text-xs"><div><dt className="text-slate-400">Material</dt><dd className="font-semibold text-slate-700">{m.nume}</dd></div><div><dt className="text-slate-400">UM</dt><dd className="font-semibold text-slate-700">{um}</dd></div></dl>
              {isEditing && !isReadOnly ?                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                    <div>
                      <label htmlFor={`material-unit-${m.id}`} className="text-[9px] font-bold text-slate-500 uppercase">{locale === 'en' ? 'Base unit of measure' : 'Unitate de măsură de bază'}</label>
                      <select id={`material-unit-${m.id}`} aria-label={`Unitate de bază ${m.id}`} value={editUnitate} onChange={event => onEditUnitate(event.target.value)} className="mt-0.5 w-full rounded border border-slate-300 bg-white p-1 text-xs">
                        {!MATERIAL_UNITS.includes(m.unitate_masura) && m.unitate_masura && <option value={m.unitate_masura}>{m.unitate_masura}</option>}
                        {MATERIAL_UNITS.map(unit => <option key={unit} value={unit}>{unit}</option>)}
                      </select>
                      {editUnitate !== m.unitate_masura && <p className="mt-1 text-[11px] text-amber-700">Se corectează unitatea. Prețul, stocurile și factorii formatelor nu se convertesc automat.</p>}
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-slate-500 uppercase">{t("move_category")}</label>
                      <select
                        value={editCategorieId}
                        aria-label={`Categorie material ${m.id}`}
                        onChange={(e) => onEditCategorieId(e.target.value)}
                        className="w-full border border-slate-300 p-1 rounded text-xs bg-white mt-0.5"
                      >
                        {categorii.map((c) => (
                          <option key={c.id} value={c.id}>{c.nume}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[9px] font-bold text-slate-500 uppercase">{t("unit_price")} ({um})</label>
                      <input
                        type="number"
                        value={editPret}
                        aria-label={`Preț material ${m.id}`}
                        onChange={(e) => onEditPret(e.target.value)}
                        className="w-full border border-slate-300 p-1 rounded text-xs mt-0.5"
                      />
                    </div>
                  </div>
 : <p className="text-sm text-slate-600">{categorieNume} · {getMaterialPriceLabel(m)}</p>}
            </section>
            <section hidden={section !== 'formats' && section !== 'stock'} style={{ display: section === 'formats' || section === 'stock' ? undefined : 'none' }} data-material-panel="formats-stock">
            <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wide mt-2 mb-1">
              {section === 'stock' ? t("stock_by_format") : locale === 'en' ? 'Formats and prices' : 'Formate și prețuri'}
            </p>
            {!isReadOnly && <p className="mb-1 text-[10px] text-slate-500">Prețurile și stocurile formatelor se salvează la ieșirea din câmp.</p>}

            {formateAfisate.length > 0 ? (
              <div className="bg-white border border-slate-200 rounded-md overflow-hidden text-[11px]">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-1 px-2 py-1 bg-slate-100 text-[9px] font-bold text-slate-500 uppercase">
                  <span>Format</span>
                  <span hidden={section !== 'stock'}>Stoc</span>
                  <span hidden={section !== 'formats'} className="text-right pr-1">{t("format_price_col")}</span>
                </div>
                {formateAfisate.map((f) => {
                  const isStockFormat = stockFormatIds.has(f.id);
                  const factor = Number(f.factor_conversie) || 1;
                  const stocFmt = Number(f.stoc) || 0;
                  const fmtNume = f.nume || "format";
                  const priceUnit = describeFormatPriceUnit(fmtNume);

                  return (
                    <div
                      key={f.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-1 px-2 py-1.5 border-t border-slate-100 items-center hover:bg-slate-50/80"
                    >
                      <div className="min-w-0">
                        <div className="flex items-start justify-between gap-2"><span className="break-words font-semibold text-slate-800">{fmtNume}</span>{isEditing && !isReadOnly && isStockFormat && (                              <button
                                type="button"
                                aria-label={`Șterge formatul ${fmtNume}`} onClick={() => onDeleteFormat(f.id)}
                                className="text-red-400 hover:text-red-600 text-xs"
                              >
                                <Trash2 size={16} aria-hidden="true"/>
                              </button>)}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {describeFormatFactor(fmtNume, factor, um)}
                          {!isStockFormat && (
                            <span className="ml-1 text-amber-600">· {t("format_catalog")}</span>
                          )}
                        </div>
                      </div>

                      <div hidden={section !== 'stock'} className="min-w-0">
                        {isStockFormat ? (
                          isEditing && !isReadOnly ? (
                            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <FormatStockEditor materialId={m.id} formatId={f.id} stock={stocFmt} onSave={onUpdateStocFormat} register={registerInlineDraft} onChangeAction={onInlineChange} />

                            </div>
                          ) : (
                            <span className="text-slate-700 font-medium">
                              {describeFormatStockLine(stocFmt, fmtNume, factor, um)}
                            </span>
                          )
                        ) : (
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="text-slate-400 italic text-[10px]">—</span>
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => onActivateFormat(f)}
                                className="text-[10px] bg-green-600 hover:bg-green-700 text-white px-1.5 py-0.5 rounded font-bold"
                              >
                                + stoc
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div hidden={section !== 'formats'}><FormatPriceEditor
                        formatId={f.id}
                        initialPret={f.pret_unitar}
                        initialMoneda={f.moneda || m.moneda}
                        priceUnit={priceUnit}
                        disabled={isReadOnly}
                        saving={savingFormatPriceId === f.id}
                        onSave={onUpdateFormatPrice}
                        register={registerInlineDraft}
                        onChangeAction={onInlineChange}
                      /></div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[10px] text-slate-400 italic py-2">
                {t("no_format_defined")}{" "}
                <Link href="/setari/materiale" className="text-blue-600 hover:underline">
                  {t("config_btn")}
                </Link>
              </p>
            )}
            </section>
            <section {...sectionProps('formats')}>
              <Link href={`/setari/materiale?material=${encodeURIComponent(m.id)}`} className="my-2 inline-block text-xs font-semibold text-indigo-700 hover:underline">Asocieri cu catalogul de formate</Link>
              {isEditing && !isReadOnly && <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50 p-2"><p className="mb-2 text-xs font-semibold text-blue-700">Format nou</p>                  <div className="flex flex-wrap gap-1.5 items-end">
                    <input
                      value={numeFormat}
                      onChange={(e) => onNumeFormat(e.target.value)}
                      className="flex-1 min-w-[100px] border p-1 rounded text-xs"
                      placeholder="2050x3050"
                    />
                    <input
                      type="number"
                      step="any"
                      value={factorFormat}
                      onChange={(e) => onFactorFormat(e.target.value)}
                      className="w-16 border p-1 rounded text-xs"
                      placeholder="mp"
                    />
                    <input
                      type="number"
                      value={stocFormatNou}
                      onChange={(e) => onStocFormatNou(e.target.value)}
                      className="w-14 border p-1 rounded text-xs"
                      placeholder="stoc"
                    />
                    <button
                      onClick={onAddFormat}
                      className="bg-green-600 text-white px-2 py-1 rounded text-xs font-bold"
                    >
                      + format
                    </button>
                    {(numeFormat || factorFormat || stocFormatNou) && <span className="text-[10px] text-amber-700">Format nesalvat</span>}
                  </div></div>}
            </section>
            <section {...sectionProps('stock')}>
              <div className="my-3 rounded-lg border border-slate-200 bg-white p-3 text-xs"><p className="mb-2 font-semibold text-slate-700">{stock.total.toFixed(1)} {um} total · {stock.vrac.toFixed(1)} vrac · {stock.fromFormats.toFixed(1)} din formate</p>
                {isEditing && !isReadOnly &&                     <div>
                      <label className="text-[9px] font-bold text-slate-500 uppercase">{t("bulk_stock")} ({um})</label>
                      <input
                        type="number"
                        value={editStocVrac}
                        data-ui-type="warehouseStock" aria-label={`Stoc vrac ${m.id}`}
                        onChange={(e) => onEditStocVrac(e.target.value)}
                        className="w-full border border-slate-300 p-1 rounded text-xs mt-0.5"
                      />
                    </div>
}
                {!isReadOnly && <Link href={`/magazie/adauga?id=${encodeURIComponent(m.id)}`} className="mt-2 inline-block rounded border border-emerald-200 bg-emerald-50 px-3 py-2 font-semibold text-emerald-700">Adaugă stoc / recepție</Link>}
              </div>
              {isEditing && !isReadOnly && (alarmState === "loading" ? (
                <p role="status">{t("loading")}</p>
              ) : alarmState === "error" ? (
                <p role="alert" className="text-xs text-red-700">Alertele de stoc nu au putut fi citite. <button type="button" className="underline" onClick={onRetryAlarms}>Reîncearcă</button></p>
              ) : (
                <div className="mt-2 pt-2 border-t border-slate-200">
                  <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">{t("stock_alarm_title")}</p>
                  <details className="mb-2 text-xs">
                    <summary className="cursor-pointer">Destinatari ({alarmUserIds.length})</summary>
                    <div className="mt-1 max-h-36 overflow-y-auto">
                      {!usersList.length && <p>Lista utilizatorilor nu este disponibilă.</p>}
                      {usersList.map(user => (
                        <label key={user.id} className="flex items-center gap-2 py-1">
                          <input type="checkbox" checked={alarmUserIds.includes(user.id)} disabled={savingAlarm}
                            onChange={event => onAlarmUserIds(event.target.checked
                              ? [...alarmUserIds, user.id]
                              : alarmUserIds.filter(id => id !== user.id))} />
                          {user.nume_complet || user.id}
                        </label>
                      ))}
                    </div>
                  </details>
                  <div className="flex flex-wrap gap-2 items-end text-[10px]">
                    <input
                      type="number"
                      value={alarmPrag}
                      onChange={(e) => onAlarmPrag(e.target.value)}
                      className="w-20 border rounded px-1 py-0.5"
                      placeholder={`prag ${um}`}
                    />
                    <button
                      type="button"
                      onClick={onSaveAlarm}
                      disabled={savingAlarm || !alarmPrag.trim()}
                      className="px-2 py-0.5 bg-amber-600 text-white rounded font-bold disabled:opacity-50"
                    >
                      {savingAlarm ? "…" : t("save")}
                    </button>
                    {alertForMat && (
                      <button type="button" onClick={onDeactivateAlarm} className="text-red-600 underline">
                        {t("stock_alarm_deactivate")}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </section>
            <section {...sectionProps('history')}>
                {logMiscari && !logMiscari.error && (
                  <div className="mt-2 pt-2 border-t border-slate-200">
                    <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">Log mișcări</p>
                    <div className="grid grid-cols-2 gap-2 text-[10px] max-h-24 overflow-y-auto">
                      <div>
                        {logMiscari.intrari.slice(0, 8).map((x) => (
                          <div key={x.id} className="mb-1 text-green-700"><span className="font-semibold">+{x.cantitate} {x.format_id ? getFormatStockUnitLabel(x.expand?.format_id?.nume || '') : um}</span><span className="block text-[9px] text-slate-500">{x.format_id ? x.expand?.format_id?.nume || 'Format' : 'Vrac'} · {new Date(x.created).toLocaleString('ro-RO')} {x.expand?.user_id?.nume_complet || x.expand?.user_id?.name || ''}</span>{x.expand?.comanda_id && <span className="block break-words text-[10px]">#{x.expand.comanda_id.ibee_id || x.expand.comanda_id.numar || '—'} · {x.expand.comanda_id.client} · {x.expand.comanda_id.titlu}</span>}{x.lucrare && <span className="block whitespace-pre-wrap break-words text-[10px] text-slate-600">{x.lucrare}</span>}</div>
                        ))}
                      </div>
                      <div>
                        {logMiscari.iesiri.slice(0, 8).map((x) => (
                          <div key={x.id} className="mb-1 text-orange-700"><span className="font-semibold">-{x.cantitate} {x.format_id ? getFormatStockUnitLabel(x.expand?.format_id?.nume || '') : um}</span><span className="block text-[9px] text-slate-500">{x.format_id ? x.expand?.format_id?.nume || 'Format' : 'Vrac'} · {new Date(x.created).toLocaleString('ro-RO')} {x.expand?.user_id?.nume_complet || x.expand?.user_id?.name || ''}</span>{x.expand?.comanda_id && <span className="block break-words text-[10px]">#{x.expand.comanda_id.ibee_id || x.expand.comanda_id.numar || '—'} · {x.expand.comanda_id.client} · {x.expand.comanda_id.titlu}</span>}{x.lucrare && <span className="block whitespace-pre-wrap break-words text-[10px] text-slate-600">{x.lucrare}</span>}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

              {logMiscari?.error && <p role="alert" className="py-2 text-xs text-red-700">Istoricul nu a putut fi încărcat. <button type="button" onClick={onReloadHistory} className="underline">Reîncearcă</button></p>}
              {logMiscari && !logMiscari.error && !logMiscari.intrari.length && !logMiscari.iesiri.length && <p className="py-3 text-xs text-slate-400">Nu sunt mișcări de stoc disponibile.</p>}
              {!logMiscari && <p className="py-3 text-xs text-slate-400">Se încarcă istoricul...</p>}
            </section>

          </div>
        )}
      </div>
    </div>
  );
}
