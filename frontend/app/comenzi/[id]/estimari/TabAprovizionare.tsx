"use client";
import { anunta } from '@/components/ui/Anulare';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import useSaveAction from '@/hooks/useSaveAction';
import useUnsavedChanges from '@/hooks/useUnsavedChanges';
import SaveFeedback from '@/components/ui/SaveFeedback';
import React, { useState, useEffect, useRef } from 'react';
import { useAprovizionareDraft } from '@/hooks/useAprovizionareDraft';
import AprovizionareDraftStatus from '@/components/AprovizionareDraftStatus';
import pb from '@/lib/pocketbase';
import { persistNecesarAprovizionare, fingerprintNecesar, formatNecesarModificat, formatNecesarModificatFull, parseNecesarAprovizionareMeta, type NecesarAprovizionareMeta } from '@/lib/aprovizionareChanges';
import { parseAprovizionareExtra, saveAprovizionareExtra, getAprovScreenshots } from '@/lib/aprovizionareExtras';
import AprovizionareScreenshotPaste from '@/components/AprovizionareScreenshotPaste';
import { Banknote } from 'lucide-react';
import { Package, Truck, CheckCircle, AlertCircle, Plus, Trash2, Download, Box, Save, ChevronDown, CheckSquare, Square, Link2, Database } from 'lucide-react';
import SearchableSelect from '@/components/ui/SearchableSelect';
import AddMaterialToMagazieModal from '@/components/AddMaterialToMagazieModal';
import LinkAchizitieModal from '@/components/LinkAchizitieModal';
import ProcurementNotesDialog from '@/components/ProcurementNotesDialog';
import ProcurementInvoiceBadge from '@/components/ProcurementInvoiceBadge';
import { useProcurementInvoices } from '@/hooks/useProcurementInvoices';
import { MessageSquareText } from 'lucide-react';
import { aprovGrandTotal, aprovRowPretTotal, formatAprovPret, transferPretToMagazie, type AprovMoneda } from '@/lib/aprovizionareExtras';
import {
    buildFormatOptionsForAprov,
    fillAprovPricesFromDb,
    resolveFormatPriceForAprov,
} from '@/lib/aprovizionareFormatPrice';
import AprovMonedaToggle from '@/components/AprovMonedaToggle';
import FurnizoriManageModal, { loadFurnizoriOptions } from '@/components/FurnizoriManageModal';
import ProcurementReceiptsDialog from '@/components/ProcurementReceiptsDialog';
import { useProcurementReceipts } from '@/hooks/useProcurementReceipts';
import { procurementSummary, formatProcurementQuantity } from '@/lib/procurementReceipts';
import { useStockReservations } from '@/hooks/useStockReservations';
import StockReservationDialog from '@/components/StockReservationDialog';
import ProcurementImportButton from '@/components/ProcurementImportButton';
import { appendProcurementImport, mergeEstimateMaterials } from '@/lib/procurementImport';
import { reservedForRow, displayStockQuantity } from '@/lib/stockReservations';

import type { EstimateRecord, MaterialEstimare, StockFormat } from '@/lib/estimateTypes';
import type { AprovMaterial, AprovFormatOption } from '@/lib/aprovizionareFormatPrice';

type VersionOption = { id: string; nume_articol: string; nume_varianta: string; tiraj_x: number };
type Direction = 'next' | 'prev' | 'key';
type TableProps = {
    title: string;
    rows: AprovRow[];
    optionsMain: AprovFormatOption[];
    optionsSecondary: (row: AprovRow) => AprovFormatOption[];
    optionsFurnizori?: AprovFormatOption[];
    onAddRow: () => void;
    onRemoveRow: (index: number) => void;
    onUpdateRow: <K extends keyof AprovRow>(index: number, field: K, value: AprovRow[K]) => void;
    onImportRows?: (rows: AprovRow[]) => void;
    importDisabled?: boolean;
    onToggleStatus: (index: number) => void;
    onNavigate: (index: number, col: string, direction: Direction, count: number, numeric?: boolean, event?: React.KeyboardEvent) => void;
    rowIdPrefix?: string;
    onMaterialAdded?: () => void;
    showPreturi?: boolean;
    monedaPreturi?: AprovMoneda;
    onMonedaPreturiChange?: (currency: AprovMoneda) => void;
    onPatchRow?: (index: number, patch: Partial<AprovRow>) => void;
    stocMateriale?: AprovMaterial[];
    stocFormate?: StockFormat[];
    headerAnchorId?: string;
    orderId?: string;
};

export type AprovRow = {
    id: string;
    nume: string;
    format: string;
    cantitate: number;
    status: 'necomandat' | 'comandat' | 'stoc';
    /** @deprecated păstrat pentru date vechi; UI folosește `furnizor` */
    eta?: string;
    furnizor?: string;
    sursa_articol?: string;
    link_achizitie?: string[];
    cod_produs?: string;
    observatii?: string;
    pret_unitate?: number;
};

export const normalizeNecesarAprovizionare = <T = AprovRow,>(val: unknown): T[] => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
        try {
            const parsed = JSON.parse(val);
            return Array.isArray(parsed) ? parsed : [];
        } catch { return []; }
    }
    return [];
};

// --- COMPONENTA TABEL (exportată pentru dashboard aprovizionare) ---
export const TableAprovizionare = ({
    title, rows, optionsMain, optionsSecondary,
    onAddRow, onRemoveRow, onUpdateRow, onImportRows, importDisabled = false,
    onToggleStatus, onNavigate,
    rowIdPrefix,
    onMaterialAdded,
    showPreturi = false,
    monedaPreturi = 'EUR' as AprovMoneda,
    onMonedaPreturiChange,
    onPatchRow,
    stocMateriale,
    stocFormate,
    optionsFurnizori = [],
    headerAnchorId,
    orderId,
}: TableProps) => {
    const prefix = rowIdPrefix ?? 'aprov-row';
    const [addToMagazieRow, setAddToMagazieRow] = useState<{ nume: string; cod_produs?: string } | null>(null);
    const [linkModalRowIndex, setLinkModalRowIndex] = useState<number | null>(null);
    const [notesRow, setNotesRow] = useState<{ id: string; title: string; text: string } | null>(null);
    const [transferringIdx, setTransferringIdx] = useState<number | null>(null);
    const [receiptRow,setReceiptRow]=useState<AprovRow|null>(null);
    const receipts=useProcurementReceipts(orderId);
    const invoiceFiles = useProcurementInvoices(orderId);
    const receiptsEnabled=useAppFeature('procurementReceipts'),reservationsEnabled=useAppFeature('stockReservations');
    const reservations=useStockReservations(orderId);
    const [reservationRow,setReservationRow]=useState<AprovRow|null>(null);

    const existsInMagazie = (rowNume: string) =>
        Array.isArray(optionsMain) && optionsMain.some((o) => (o.label || '').trim().toLowerCase() === (rowNume || '').trim().toLowerCase());

    const patchOrUpdate = (idx: number, patch: Partial<AprovRow>) => {
        if (onPatchRow) onPatchRow(idx, patch);
        else {
            Object.entries(patch).forEach(([k, v]) => onUpdateRow(idx, k as keyof AprovRow, v));
        }
    };

    const handleMaterialChange = (idx: number, val: string) => {
        const patch: Partial<AprovRow> = { nume: val };
        const material = stocMateriale?.find((item: { nume: string }) => item.nume.trim().toLowerCase() === val.trim().toLowerCase());
        if (material) patch.cod_produs = material.cod_produs || '';
        if (showPreturi && stocMateriale?.length && stocFormate?.length) {
            const row = rows[idx];
            const resolved = resolveFormatPriceForAprov(
                val,
                row.format || '',
                stocMateriale,
                stocFormate
            );
            if (resolved) patch.pret_unitate = resolved.pret;
        }
        patchOrUpdate(idx, patch);
    };

    const handleFormatChange = (idx: number, val: string, extra?: AprovFormatOption['extra']) => {
        const patch: Partial<AprovRow> = { format: val };
        if (showPreturi && stocMateriale?.length && stocFormate?.length) {
            const fromExtra =
                extra?.pret_unitar != null && Number(extra.pret_unitar) > 0
                    ? Number(extra.pret_unitar)
                    : null;
            const resolved =
                fromExtra ??
                resolveFormatPriceForAprov(
                    rows[idx].nume,
                    val,
                    stocMateriale,
                    stocFormate
                )?.pret;
            if (resolved != null && Number.isFinite(resolved)) patch.pret_unitate = resolved;
        }
        patchOrUpdate(idx, patch);
    };

    const handleTransferPret = async (idx: number, row: AprovRow) => {
        if (transferringIdx !== null) return;
        setTransferringIdx(idx);
        try {
            const res = await transferPretToMagazie(row.nume, row.format || '', Number(row.pret_unitate), monedaPreturi);
            if (res.ok) alert(`${res.message}`);
            else alert(res.message);
        } catch (e) {
            console.error(e);
            const msg = e instanceof Error ? e.message : '';
            alert(msg.includes('pret_unitar') ? msg : 'Eroare la salvarea prețului în magazie.');
        } finally {
            setTransferringIdx(null);
        }
    };

    const getStatusColor = (s: string) => {
        if (s === 'stoc') return 'bg-green-100 text-green-700 border-green-200';
        if (s === 'comandat') return 'bg-yellow-100 text-yellow-700 border-yellow-200';
        return 'bg-red-50 text-red-500 border-red-100';
    };
    const getStatusLabel = (s: string) => {
        if (s === 'stoc') return 'ÎN STOC';
        if (s === 'comandat') return 'COMANDAT';
        return 'NECOMANDAT';
    };
    const getStatusIcon = (s: string) => {
        if (s === 'stoc') return <CheckCircle size={12} />;
        if (s === 'comandat') return <Truck size={12} />;
        return <AlertCircle size={12} />;
    };

    return (
        <div className="border border-slate-200 rounded-xl bg-white shadow-sm mb-6 flex flex-col w-full min-w-0">
            <div
                data-tour="procurement-row-tools" id={headerAnchorId || undefined}
                className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex justify-between items-center gap-2 flex-wrap scroll-mt-24 md:scroll-mt-6"
            >
                <span className="text-sm font-bold flex items-center gap-2 text-slate-700"><Box size={14} /> {title}</span>
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {showPreturi && onMonedaPreturiChange && (
                        <AprovMonedaToggle value={monedaPreturi} onChange={onMonedaPreturiChange} />
                    )}
                    <button onClick={onAddRow} className="text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition text-indigo-600 font-semibold">+ Rând (Manual)</button>
                    {onImportRows && <ProcurementImportButton key={orderId || 'draft'} orderId={orderId} rows={rows} currency={monedaPreturi} disabled={importDisabled} onImport={onImportRows} />}
                </div>
            </div>
            {receipts.error&&<p role="alert" className="border-b border-amber-100 bg-amber-50 px-3 py-1.5 text-[12px] text-amber-800">{receipts.error} <button type="button" onClick={receipts.refresh} className="underline">Reîncearcă recepțiile</button></p>}
            {reservations.error&&<p role="alert" className="border-b border-amber-100 bg-amber-50 px-3 py-1.5 text-[12px] text-amber-800">{reservations.error} <button type="button" onClick={reservations.refresh} className="underline">Reîncearcă rezervările</button></p>}
            <div className="relative min-w-0 w-full overflow-x-auto overscroll-x-contain" style={{ WebkitOverflowScrolling: 'touch' }}>
                <table className="w-full text-xs min-w-[640px] lg:min-w-full lg:table-fixed">
                    <thead data-ui-type="procurementTableHead" className="bg-slate-50 text-slate-500 border-b">
                        <tr>
                            <th className="p-2 w-7 text-center" title="Adaugă în magazie dacă nu există"/>
                            <th className="p-2 w-8 text-center">Nr</th>
                            <th data-tour="procurement-material" className="p-2 text-left lg:w-[32%]">Material / Denumire</th>
                            <th className="p-2 w-28 text-left">Cod produs</th>
                            <th className="p-2 w-32 lg:w-[14%] text-left">Format</th>
                            <th className="p-2 w-24 lg:w-[8%] text-center">Necesar</th>
                            {showPreturi && (
                                <>
                                    <th className="p-2 w-28 text-center">Preț/u ({monedaPreturi})</th>
                                    <th className="p-2 w-24 text-center">Total ({monedaPreturi})</th>
                                </>
                            )}
                            <th className="p-2 w-40 text-center">Status</th>
                            <th className="p-2 w-36 lg:w-[14%] text-left">Furnizor</th>
                            <th className="p-2 w-9 text-center" title="Linkuri achiziție"/>
                            <th className="p-2 w-9 text-center" title="Observații"/>
                            <th className="p-2 w-8"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {rows.map((row: AprovRow, i: number) => {
                            const canAddToMagazie = !!row.nume?.trim() && !existsInMagazie(row.nume);
                            const receiptState=receipts.view?.states[row.id],receipt=procurementSummary(row,receiptState);
                            const receiptStatus=receiptState?(receipt.complete?'stoc':receipt.ordered>0?'comandat':'necomandat'):row.status;
                            const reservation=reservations.view?.states[row.id];
                            return (
                            <tr key={row.id} className="hover:bg-slate-50 group">
                                <td className="p-2 text-center align-middle">
                                    <button
                                        type="button"
                                        onClick={() => canAddToMagazie && setAddToMagazieRow({ nume: row.nume, cod_produs: row.cod_produs })}
                                        title={canAddToMagazie ? 'Materialul nu e în magazie – adaugă-l' : (!row.nume?.trim() ? 'Completează denumirea' : 'Deja în magazie')}
                                        className={`inline-flex items-center justify-center w-6 h-6 rounded transition ${canAddToMagazie ? 'text-amber-600 hover:bg-amber-50 hover:text-amber-700' : 'text-slate-300 cursor-default'}`}
                                    >
                                        <Plus size={14} />
                                    </button>
                                </td>
                                <td className="p-2 text-center text-slate-400">{i + 1}</td>

                                <td data-ui-type-group="procurementMaterial" className="p-2">
                                    <SearchableSelect
                                        commitOnType
                                        id={`${prefix}-${i}-nume`}
                                        options={optionsMain}
                                        value={row.nume}
                                        onChange={(val: string) => handleMaterialChange(i, val)}
                                        placeholder="Caută material..."
                                        onNavigate={(dir) => onNavigate(i, 'nume', dir, rows.length)}
                                    />
                                    <div className="mt-1 flex justify-end"><ProcurementInvoiceBadge invoices={invoiceFiles.invoices[row.id] || []} /></div>
                                    {row.sursa_articol && <div className="text-[11px] text-slate-400 mt-0.5 ml-1">Sursă: {row.sursa_articol}</div>}
                                    {orderId&&reservationsEnabled&&<div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]"><button type="button" onClick={()=>setReservationRow(row)} className="font-semibold text-indigo-700 underline decoration-indigo-200 underline-offset-2">Rezervă din stoc</button>{reservation&&reservation.quantity>0&&<span className={reservation.outdated?'text-amber-800':'text-indigo-700'}>{reservation.outdated?'Rezervare de verificat':`Rezervat ${displayStockQuantity(reservedForRow(reservation))} ${reservation.rowUnit} · neacoperit ${displayStockQuantity(Math.max(0,Number(row.cantitate)-reservedForRow(reservation)))}`}</span>}</div>}
                                </td>

                                <td data-ui-type-group="procurementMaterial" className="p-2"><input aria-label={`Cod produs rând ${i + 1}`} id={`${prefix}-${i}-cod_produs`} value={row.cod_produs || ''} maxLength={200} onChange={event => onUpdateRow(i, 'cod_produs', event.target.value)} placeholder="Opțional" className="w-full min-w-20 rounded border border-slate-200 bg-white p-1.5 text-xs" /></td>
                                <td data-ui-type-group="procurementMaterial" className="p-2">
                                    <SearchableSelect
                                        commitOnType
                                        id={`${prefix}-${i}-format`}
                                        options={optionsSecondary(row)}
                                        value={row.format || ''}
                                        onChange={(val: string, extra?: AprovFormatOption['extra']) => handleFormatChange(i, val, extra)}
                                        placeholder="-"
                                        highlightPricedOptions
                                        onNavigate={(dir) => onNavigate(i, 'format', dir, rows.length)}
                                    />
                                </td>

                                <td className="p-2">
                                    <input
                                        data-ui-type="procurementQuantity" id={`${prefix}-${i}-cantitate`}
                                        type="number"
                                        className="w-full text-center bg-transparent border-b border-transparent focus:border-indigo-400 outline-none font-bold"
                                        value={row.cantitate}
                                        onChange={e => onUpdateRow(i, 'cantitate', Number(e.target.value))}
                                        onKeyDown={(e) => onNavigate(i, 'cantitate', 'key', rows.length, true, e)}
                                    />
                                </td>

                                {showPreturi && (
                                    <>
                                        <td className="p-2">
                                            <div className="flex items-center gap-0.5">
                                                <input
                                                    data-ui-type="procurementPrice" id={`${prefix}-${i}-pret_unitate`}
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    className="w-full min-w-0 text-center bg-transparent border-b border-transparent focus:border-emerald-400 outline-none font-bold text-emerald-800"
                                                    value={row.pret_unitate ?? ''}
                                                    placeholder="0"
                                                    onChange={e => onUpdateRow(i, 'pret_unitate', e.target.value === '' ? undefined : Number(e.target.value))}
                                                    onKeyDown={(e) => onNavigate(i, 'pret_unitate', 'key', rows.length, true, e)}
                                                />
                                                <button
                                                    type="button"
                                                    disabled={
                                                        transferringIdx === i ||
                                                        !row.nume?.trim() ||
                                                        !row.pret_unitate ||
                                                        Number(row.pret_unitate) <= 0 ||
                                                        !existsInMagazie(row.nume)
                                                    }
                                                    onClick={() => handleTransferPret(i, row)}
                                                    title={
                                                        !row.nume?.trim()
                                                            ? 'Completează denumirea'
                                                            : !existsInMagazie(row.nume)
                                                              ? 'Materialul trebuie să existe în magazie'
                                                              : `Salvează prețul pe format „${row.format || 'UM de bază'}" în magazie`
                                                    }
                                                    className="shrink-0 w-6 h-6 flex items-center justify-center rounded text-violet-600 hover:bg-violet-50 disabled:opacity-30 disabled:cursor-not-allowed"
                                                >
                                                    <Database size={13} className={transferringIdx === i ? 'animate-pulse' : ''} />
                                                </button>
                                            </div>
                                        </td>
                                        <td data-ui-type="procurementPrice" className="p-2 text-center font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                            {formatAprovPret(aprovRowPretTotal(row), monedaPreturi)}
                                        </td>
                                    </>
                                )}

                                <td className="p-2 text-center">
                                    <button
                                        type="button"
                                        disabled={!!receiptState}
                                        data-tour="procurement-material-status" data-ui-type="procurementStatus" onClick={() => onToggleStatus(i)}
                                        title={receiptState?'Starea este calculată din recepții. Folosește butonul Recepții pentru actualizare.':undefined}
                                        className={`flex items-center justify-center gap-2 w-full px-2 py-1 rounded border transition select-none ${receiptState?.outdated?'bg-amber-50 text-amber-800 border-amber-300':getStatusColor(receiptStatus)}`}
                                    >
                                        {getStatusIcon(receiptStatus)}
                                        <span data-ui-type="procurementStatus" className="text-[11px] font-bold">{receiptState?.outdated?'DE VERIFICAT':receipt.partial?'PRIMIT PARȚIAL':getStatusLabel(receiptStatus)}</span>
                                    </button>
                                    {receiptState&&<p className="mt-1 text-[11px] tabular-nums text-slate-600">Com. {formatProcurementQuantity(receipt.ordered)} · Primit {formatProcurementQuantity(receipt.received)}<br/>Rest {formatProcurementQuantity(receipt.pending)} · Lipsă {formatProcurementQuantity(receipt.missing)}</p>}
                                    {orderId&&receiptsEnabled&&<button type="button" onClick={()=>setReceiptRow(row)} className="mt-1 text-[12px] font-semibold text-indigo-700 underline decoration-indigo-200 underline-offset-2">Recepții</button>}
                                </td>

                                <td data-ui-type-group="procurementMaterial" className="p-2">
                                    <SearchableSelect
                                        commitOnType
                                        id={`${prefix}-${i}-furnizor`}
                                        options={Array.isArray(optionsFurnizori) ? optionsFurnizori : []}
                                        value={row.furnizor || ''}
                                        onChange={(val: string) => onUpdateRow(i, 'furnizor', val)}
                                        placeholder="Furnizor..."
                                        onNavigate={(dir) => onNavigate(i, 'furnizor', dir, rows.length)}
                                    />
                                </td>

                                <td className="p-2 text-center align-middle">
                                    <button
                                        type="button"
                                        onClick={() => setLinkModalRowIndex(i)}
                                        title={row.link_achizitie?.length ? `${row.link_achizitie.length} link(uri)` : 'Linkuri unde se poate achiziționa'}
                                        className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition ${(row.link_achizitie?.length ?? 0) > 0 ? 'bg-indigo-100 text-indigo-600 hover:bg-indigo-200 hover:text-indigo-700' : 'bg-slate-200 text-slate-600 hover:bg-slate-300 hover:text-slate-800'}`}
                                    >
                                        <Link2 size={14} />
                                    </button>
                                </td>

                                <td className="p-2 text-center align-middle"><button data-tour="procurement-row-notes" type="button" aria-label={`Observații ${row.nume || `rând ${i + 1}`}`} title={row.observatii?.trim() ? row.observatii : 'Adaugă observații'} onClick={() => setNotesRow({ id: row.id, title: row.nume || `Rând ${i + 1}`, text: row.observatii || '' })} className={`inline-flex h-7 w-7 items-center justify-center rounded-lg transition ${row.observatii?.trim() ? 'bg-red-100 text-red-700 ring-1 ring-red-300 hover:bg-red-200' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}><MessageSquareText size={14} /></button></td>
                                <td className="p-2 text-center">
                                    <button onClick={() => onRemoveRow(i)} className="text-red-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition"><Trash2 size={14} /></button>
                                </td>
                            </tr>
                        ); })}
                        {showPreturi && rows.length > 0 && (
                            <tr className="bg-emerald-50/80 border-t-2 border-emerald-200 font-bold">
                                <td colSpan={6} className="p-2 text-right text-emerald-800 text-[11px]">
                                    Total
                                </td>
                                <td className="p-2" />
                                <td className="p-2 text-center text-emerald-800 tabular-nums whitespace-nowrap">
                                    {formatAprovPret(aprovGrandTotal(rows), monedaPreturi)}
                                </td>
                                <td colSpan={5} />
                            </tr>
                        )}
                        {rows.length === 0 && (
                            <tr><td colSpan={showPreturi ? 13 : 11} className="p-6 text-center text-slate-400 italic">Lista este goală. Importă din articole sau adaugă manual.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
            {receiptsEnabled&&receiptRow&&orderId&&<ProcurementReceiptsDialog orderId={orderId} row={receiptRow} onClose={()=>setReceiptRow(null)}/>}
            {notesRow && <ProcurementNotesDialog title={notesRow.title} initialValue={notesRow.text} onClose={() => setNotesRow(null)} onApply={value => { const index = rows.findIndex((row: AprovRow) => row.id === notesRow.id); if (index >= 0) onUpdateRow(index, 'observatii', value); setNotesRow(null); }} />}
            {reservationsEnabled&&reservationRow&&orderId&&<StockReservationDialog orderId={orderId} row={reservationRow} onClose={()=>setReservationRow(null)}/>}
            <AddMaterialToMagazieModal
                open={addToMagazieRow !== null}
                initialNume={addToMagazieRow?.nume ?? ''}
                initialProductCode={addToMagazieRow?.cod_produs || ''}
                onClose={() => setAddToMagazieRow(null)}
                onSaved={() => { onMaterialAdded?.(); setAddToMagazieRow(null); }}
            />
            {linkModalRowIndex !== null && (() => {
                const row = rows[linkModalRowIndex] as AprovRow;
                return (
                    <LinkAchizitieModal
                        open={true}
                        title={row?.nume ? `Linkuri achiziție – ${row.nume}` : 'Linkuri achiziție'}
                        links={row?.link_achizitie ?? []}
                        onClose={() => setLinkModalRowIndex(null)}
                        onSave={(links) => { onUpdateRow(linkModalRowIndex, 'link_achizitie', links); setLinkModalRowIndex(null); }}
                    />
                );
            })()}
        </div>
    );
};

// --- MULTI-SELECT DROPDOWN ---
const MultiSelectDropdown = ({ options, selectedIds, onChange, label }: { options: VersionOption[]; selectedIds: string[]; onChange: (ids: string[]) => void; label: string }) => {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const toggleSelection = (id: string) => {
        if (selectedIds.includes(id)) {
            onChange(selectedIds.filter((sid: string) => sid !== id));
        } else {
            onChange([...selectedIds, id]);
        }
    };

    return (
        <div className="relative" ref={wrapperRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="bg-white border border-slate-300 text-xs rounded px-3 py-1.5 outline-none font-bold text-slate-700 min-w-[250px] flex justify-between items-center"
            >
                <span className="truncate max-w-[230px]">
                    {selectedIds.length > 0 ? `${selectedIds.length} selectate` : label}
                </span>
                <ChevronDown size={14} className="text-slate-400" />
            </button>

            {isOpen && (
                <div className="absolute top-full left-0 mt-1 w-80 bg-white border border-slate-200 rounded-lg shadow-xl z-50 max-h-80 overflow-y-auto p-1">
                    {options.map((opt) => {
                        const isSelected = selectedIds.includes(opt.id);
                        return (
                            <div
                                key={opt.id}
                                onClick={() => toggleSelection(opt.id)}
                                className={`flex items-start gap-2 px-3 py-2 border-b border-slate-50 last:border-0 hover:bg-indigo-50 cursor-pointer text-xs ${isSelected ? 'bg-indigo-50/50' : ''}`}
                            >
                                <div className={`mt-1 ${isSelected ? 'text-indigo-600' : 'text-slate-300'}`}>
                                    {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                                </div>
                                <div className="flex-1">
                                    <div className={`font-bold text-sm ${isSelected ? 'text-indigo-800' : 'text-slate-800'}`}>{opt.nume_articol}</div>
                                    <div className="text-[11px] text-slate-500 font-mono flex justify-between mt-0.5">
                                        <span className="bg-slate-100 px-1.5 rounded text-slate-600">{opt.nume_varianta}</span>
                                        <span className="text-slate-400">Tiraj: <b>{opt.tiraj_x}</b></span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {options.length === 0 && <div className="p-3 text-xs text-slate-400 text-center">Nu am găsit articole valide.</div>}
                </div>
            )}
        </div>
    );
};

export default function TabAprovizionare({ comandaId }: { comandaId: string }) {
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [orderTitlu, setOrderTitlu] = useState<string>("");
    const [orderClient, setOrderClient] = useState<string>("");

    const [versiuniDisponibile, setVersiuniDisponibile] = useState<VersionOption[]>([]);
    const [selectedVersionIds, setSelectedVersionIds] = useState<string[]>([]);

    const draft = useAprovizionareDraft([], false);
    const { rows: necesar, setRows: setNecesar } = draft;
    const extrasSave = useSaveAction();
    const [importMessage, setImportMessage] = useState('');
    const [importError, setImportError] = useState('');
    const importing = useRef(false);
    useUnsavedChanges(() => draft.hasUnsaved() || extrasSave.hasUnsaved() || importing.current);
    const [necesarMeta, setNecesarMeta] = useState<NecesarAprovizionareMeta | null>(null);
    const [stocMateriale, setStocMateriale] = useState<AprovMaterial[]>([]);
    const [stocFormate, setStocFormate] = useState<StockFormat[]>([]);
    const [showPreturi, setShowPreturi] = useState(false);
    const [monedaPreturi, setMonedaPreturi] = useState<AprovMoneda>('EUR');
    const [screenshots, setScreenshots] = useState<string[]>([]);
    const [optionsFurnizori, setOptionsFurnizori] = useState<{ id: string; label: string }[]>([]);
    const [furnizoriModalOpen, setFurnizoriModalOpen] = useState(false);
    const loadOrderData = React.useEffectEvent((id: string) => loadInitialData(id));
    const lastPersistedFpRef = useRef<string>('');

    useEffect(() => {
        void loadOrderData(comandaId);
        loadFurnizoriOptions().then(setOptionsFurnizori);
    }, [comandaId]);

    const refetchMateriale = async () => {
        try {
            const [matRes, fmtRes] = await Promise.all([
                pb.collection('materiale').getFullList<AprovMaterial>({ sort: 'nume', expand: 'formate_suportate' }),
                pb.collection('formate').getFullList<StockFormat>({ sort: 'nume' }),
            ]);
            setStocMateriale(matRes);
            setStocFormate(fmtRes);
        } catch (e) { console.error(e); }
    };

    const loadInitialData = async (cid: string) => {
        setLoadError('');
        try {
            setLoading(true);
            const [matRes, fmtRes, estRes, cmdRes] = await Promise.all([
                pb.collection('materiale').getFullList<AprovMaterial>({ sort: 'nume', expand: 'formate_suportate' }),
                pb.collection('formate').getFullList<StockFormat>({ sort: 'nume' }),
                pb.collection('estimari').getFullList<EstimateRecord>({
                    filter: `comanda_id="${cid}"`,
                    sort: '-created',
                    expand: 'articol_id'
                }),
                pb.collection('comenzi').getOne(cid)
            ]);

            setOrderTitlu(cmdRes.titlu || '');
            setOrderClient(cmdRes.client || '');
            setStocMateriale(matRes);
            setStocFormate(fmtRes);

            const versiuni = estRes
                .flatMap((est) => {
                    const article = est.expand?.articol_id;
                    if (!article?.id || !article.nume) return [];
                    return [{ id: est.id, nume_varianta: est.nume_varianta || 'Standard',
                        nume_articol: article.nume, tiraj_x: article.tiraj || 1 }];
                })
                .sort((a, b) => a.nume_articol.localeCompare(b.nume_articol));

            setVersiuniDisponibile(versiuni);
            const savedNecesar = normalizeNecesarAprovizionare(cmdRes.necesar_aprovizionare);
            setNecesarMeta(parseNecesarAprovizionareMeta(cmdRes.necesar_aprovizionare_meta));
            const extra = parseAprovizionareExtra(cmdRes.aprovizionare_extra);
            const show = !!extra.show_preturi;
            setShowPreturi(show);
            setMonedaPreturi(extra.moneda_preturi ?? 'EUR');
            setScreenshots(getAprovScreenshots(extra));
            const rowsWithPrices = show
                ? fillAprovPricesFromDb(savedNecesar, matRes, fmtRes, true)
                : savedNecesar;
            if (draft.acceptRemote(rowsWithPrices, savedNecesar)) lastPersistedFpRef.current = fingerprintNecesar(rowsWithPrices);
        } catch (e) { console.error(e); setLoadError('Necesarul nu a putut fi încărcat. Reîncearcă înainte de editare.'); } finally { setLoading(false); }
    };

    const saveNecesar = async (newNecesar?: AprovRow[], sendNotification?: boolean) => {
        return draft.save(async (snapshot, baseRows) => {
            const user = pb.authStore.record;
            const { meta, fingerprint } = await persistNecesarAprovizionare({
                comandaId, payload: snapshot, baseRows, previousFingerprint: lastPersistedFpRef.current,
                orderTitlu, orderClient, notify: sendNotification ? true : 'if_changed', markSeenForUserId: user?.id,
            });
            lastPersistedFpRef.current = fingerprint;
            if (meta) setNecesarMeta(meta);
        }, newNecesar ?? draft.rowsRef.current);
    };

    const handleImport = async () => {
        if (importing.current || draft.saving) return;
        if (selectedVersionIds.length === 0) { setImportError('Selectează cel puțin o versiune!'); return; }
        importing.current = true;
        setImportError(''); setImportMessage('');

        const importStart = JSON.stringify(draft.rowsRef.current);
        const currentList = structuredClone(draft.rowsRef.current);
        let addedCount = 0;

        try {
            for (const vid of selectedVersionIds) {
                const est = await pb.collection('estimari').getOne<EstimateRecord>(vid, { expand: 'articol_id' });

                const tirajClientX = est.expand?.articol_id?.tiraj || 1;
                const tirajCalculY = est.setari_financiare?.tiraj || 1;
                const numeSursa = `${est.expand?.articol_id?.nume} (${est.nume_varianta})`;

                const matArray = normalizeNecesarAprovizionare<MaterialEstimare>(est.json_materiale);
                const ambArray = normalizeNecesarAprovizionare<MaterialEstimare>(est.json_ambalare);
                addedCount += mergeEstimateMaterials(currentList, [...matArray, ...ambArray], tirajCalculY, tirajClientX, numeSursa);
            }

            if (JSON.stringify(draft.rowsRef.current) !== importStart) throw new Error("Lista a fost editată în timpul importului. Modificările sunt păstrate; reîncearcă importul.");
            setNecesar(currentList);
            setSelectedVersionIds([]);
            if (!await saveNecesar(currentList)) throw new Error('Salvarea importului a esuat. Lista ramane in formular.');
            setImportMessage(`S-au importat și salvat ${addedCount} poziții.`);
            setSelectedVersionIds([]);
        } catch (e: unknown) { setImportError('Importul nu a fost finalizat. ' + (e instanceof Error ? e.message : String(e))); } finally { importing.current = false; }
    };

    const COLOANE = showPreturi ? ['nume', 'format', 'cantitate', 'pret_unitate'] : ['nume', 'format', 'cantitate'];
    const handleGridNavigation = (rowIdx: number, colName: string, directionOrKey: Direction, totalRows: number, ...navigation: [numeric?: boolean, event?: React.KeyboardEvent]) => {
    const [, e] = navigation;
        if (directionOrKey === 'key') {
            if (!e) return;
            if (e.key === 'ArrowRight' && (e.target as HTMLInputElement).selectionStart === (e.target as HTMLInputElement).value.length) { e.preventDefault(); focusCell(rowIdx, colName, 'next', totalRows); return; }
            if (e.key === 'ArrowLeft' && (e.target as HTMLInputElement).selectionStart === 0) { e.preventDefault(); focusCell(rowIdx, colName, 'prev', totalRows); return; }
            if (e.key === 'Enter') { e.preventDefault(); addRow(); return; }
        } else {
            focusCell(rowIdx, colName, directionOrKey, totalRows);
        }
    };

    const focusCell = (rowIdx: number, colName: string, direction: 'next' | 'prev', totalRows: number) => {
        const colIdx = COLOANE.indexOf(colName);
        if (colIdx === -1) return;
        let nextRow = rowIdx;
        let nextCol = colIdx;
        if (direction === 'next') {
            if (colIdx < COLOANE.length - 1) nextCol++;
            else if (rowIdx < totalRows - 1) { nextRow++; nextCol = 0; }
        } else {
            if (colIdx > 0) nextCol--;
            else if (rowIdx > 0) { nextRow--; nextCol = COLOANE.length - 1; }
        }
        const nextId = `aprov-row-${nextRow}-${COLOANE[nextCol]}`;
        const el = document.getElementById(nextId);
        if (el) { el.focus(); if (el instanceof HTMLInputElement) el.select(); }
    };

    const addRow = () => {
        const row: AprovRow = { id: Math.random().toString(), nume: '', format: '', cantitate: 1, status: 'necomandat', furnizor: '' };
        const newList = setNecesar((current) => [...current, row]);
        setTimeout(() => {
            const el = document.getElementById(`aprov-row-${newList.length - 1}-nume`);
            if (el) el.focus();
        }, 50);
    };

    const updateRow: TableProps["onUpdateRow"] = (idx, field, val) => {
        setNecesar((current) => current.map((row, index) => index === idx ? { ...row, [field]: val } : row));
    };
    const patchRow = (idx: number, patch: Partial<AprovRow>) => {
        setNecesar((current) => current.map((row, index) => index === idx ? { ...row, ...patch } : row));
    };
    const removeRow = (idx: number) => {
        const scos = necesar[idx]; if (!scos) return;
        const autosave = !draft.dirty && !draft.saving;
        const next = setNecesar((current) => current.filter((_, index) => index !== idx));
        if (autosave) void saveNecesar(next);
        anunta('Rândul a fost șters', () => { const inapoi = setNecesar((current) => [...current.slice(0, idx), scos, ...current.slice(idx)]); if (autosave) void saveNecesar(inapoi); });
    };
    const toggleStatus = (idx: number) => {
        const map: Record<AprovRow['status'], AprovRow['status']> = { necomandat:'comandat', comandat:'stoc', stoc:'necomandat' };
        const autosave = !draft.dirty && !draft.saving;
        const next = setNecesar((current) => current.map((row, index) => index === idx ? { ...row, status: map[row.status] } : row));
        if (autosave) void saveNecesar(next);
    };

    const handleMonedaChange = async (m: AprovMoneda) => {
        if (!comandaId) return;
        setMonedaPreturi(m);
        await extrasSave.run('currency', 'Moneda prețurilor', async () => { await saveAprovizionareExtra(comandaId, { moneda_preturi: m }); });
    };
    const toggleShowPreturi = async () => {
        if (!comandaId) return;
        const next = !showPreturi;
        if (next) setNecesar(prev => fillAprovPricesFromDb(prev, stocMateriale, stocFormate, true));
        setShowPreturi(next);
        await extrasSave.run('prices', 'Afișarea prețurilor', async () => { await saveAprovizionareExtra(comandaId, { show_preturi: next }); });
    };
    const handleScreenshotsChange = async (next: string[]) => {
        if (!comandaId) return;
        setScreenshots(next);
        await extrasSave.run('images', 'Imaginile de referință', async () => { await saveAprovizionareExtra(comandaId, { screenshots: next }); });
    };

    const optiuniAutocomplete = stocMateriale.map(m => ({ id: m.id, label: m.nume }));
    const getFormateDisponibile = (row: AprovRow) =>
        buildFormatOptionsForAprov(row.nume, stocMateriale, stocFormate);

    if (loading) return <div className="p-8 text-center text-slate-400">Se încarcă necesarul...</div>;
    if (loadError) return <div role="alert" className="p-4 text-sm text-rose-700">{loadError}<button type="button" className="ml-2 font-semibold underline" onClick={() => void loadInitialData(comandaId)}>Reîncearcă încărcarea</button></div>;

    return (
        <div className="flex flex-col h-full bg-slate-50 p-6 overflow-hidden">

            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 mb-4 flex justify-between items-center shrink-0">
                <div>
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><Package className="text-orange-600" /> Centralizator Aprovizionare</h2>
                    <p className="text-xs text-slate-500">Gestionează necesarul de materiale cumulat.</p>
                    {formatNecesarModificat(necesarMeta) && (
                        <p
                            className="text-xs text-slate-500 mt-1 flex items-center gap-1"
                            title={formatNecesarModificatFull(necesarMeta) || undefined}
                        >
                            Ultima modificare: {formatNecesarModificat(necesarMeta)}
                        </p>
                    )}
                </div>

                <div className="flex items-center gap-2 bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                    <span className="text-[11px] font-bold text-slate-400 ml-2">Importă din:</span>

                    <MultiSelectDropdown
                        label="Alege Articole / Versiuni..."
                        options={versiuniDisponibile}
                        selectedIds={selectedVersionIds}
                        onChange={setSelectedVersionIds}
                    />

                    <button
                        onClick={handleImport}
                        disabled={selectedVersionIds.length === 0}
                        className={`flex items-center gap-1 text-white px-4 py-1.5 rounded text-xs font-bold transition shadow-sm ${selectedVersionIds.length === 0 ? 'bg-slate-300 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700'}`}
                    >
                        <Download size={14} /> Importă
                    </button>

                    <div className="w-px h-6 bg-slate-300 mx-2"></div>

                    <button
                        type="button"
                        onClick={() => setFurnizoriModalOpen(true)}
                        className="flex items-center gap-1 text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded text-xs font-bold hover:bg-amber-100 transition"
                        title="Gestionează furnizori"
                    >
                        <Truck size={14} /> Furnizori
                    </button>

                    <div className="w-px h-6 bg-slate-300 mx-2"></div>

                    <button
                        disabled={draft.saving}
                        onClick={() => { void saveNecesar(undefined, true); }}
                        className="flex items-center gap-1 bg-green-600 text-white px-4 py-1.5 rounded text-xs font-bold hover:bg-green-700 shadow-sm transition"
                    >
                        <Save size={14} /> Salvează Modificări
                    </button>
                </div>
            </div>

            <AprovizionareDraftStatus {...draft} />
            {importError && <p role="alert" className="mb-2 text-xs text-rose-700">{importError}</p>}
            {importMessage && <p role="status" className="mb-2 text-xs text-emerald-700">{importMessage}</p>}
            {(extrasSave.saving || extrasSave.error || extrasSave.savedAt) && <div className="mb-2"><div className="flex items-start gap-2 text-xs" aria-label="Salvare setări aprovizionare"><span className="shrink-0 text-slate-500">Setări și imagini:</span><div className="min-w-0 flex-1"><SaveFeedback {...extrasSave} message="" /></div></div>{extrasSave.error && <button type="button" disabled={extrasSave.saving} onClick={() => void extrasSave.retry()} className="mt-2 text-xs font-semibold text-indigo-700 disabled:opacity-50">Reîncearcă salvarea setărilor / imaginilor</button>}</div>}
            <div className="flex-1 overflow-y-auto pr-2 pb-10 space-y-4">
                <AprovizionareScreenshotPaste
                    screenshots={screenshots}
                    onScreenshotsChange={handleScreenshotsChange}
                />
                <div className="flex justify-end items-center gap-2 flex-wrap">
                    {showPreturi && (
                        <AprovMonedaToggle value={monedaPreturi} onChange={handleMonedaChange} />
                    )}
                    <button
                        type="button"
                        onClick={toggleShowPreturi}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                            showPreturi
                                ? 'bg-emerald-600 text-white border-emerald-700'
                                : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                        }`}
                    >
                        <Banknote size={14} />
                        {showPreturi ? 'Ascunde prețuri' : 'Afișează prețuri'}
                    </button>
                </div>
                <TableAprovizionare
                    orderId={comandaId}
                    title="Listă Materiale & Ambalaje"
                    rows={necesar}
                    optionsMain={optiuniAutocomplete}
                    optionsSecondary={getFormateDisponibile}
                    onAddRow={addRow}
                    onImportRows={(copied: AprovRow[]) => setNecesar(current => appendProcurementImport(current, copied))}
                    importDisabled={draft.saving}
                    onRemoveRow={removeRow}
                    onUpdateRow={updateRow}
                    onToggleStatus={toggleStatus}
                    onNavigate={handleGridNavigation}
                    onMaterialAdded={refetchMateriale}
                    showPreturi={showPreturi}
                    monedaPreturi={monedaPreturi}
                    onMonedaPreturiChange={handleMonedaChange}
                    onPatchRow={patchRow}
                    stocMateriale={stocMateriale}
                    stocFormate={stocFormate}
                    optionsFurnizori={optionsFurnizori}
                />
            </div>
            <FurnizoriManageModal
                open={furnizoriModalOpen}
                onClose={() => setFurnizoriModalOpen(false)}
                onChanged={(list) =>
                    setOptionsFurnizori(list.map((f) => ({ id: f.id, label: f.nume })))
                }
            />
        </div>
    );
}
