"use client";
import React, { useState } from 'react';
import { Box, DollarSign, Link2, Plus, Trash2 } from 'lucide-react';
import SearchableSelect from '@/components/ui/SearchableSelect';
import AddMaterialToMagazieModal from '@/components/AddMaterialToMagazieModal';
import LinkAchizitieModal from '@/components/LinkAchizitieModal';
import { formatNamesMatch } from '@/lib/magazieFormate';
import type { MaterialEstimare, StockMaterial, StockFormat, ProcessDefinition, CatalogFields, EstimateSection } from '@/lib/estimateTypes';

export type Consumuri = Record<EstimateSection, MaterialEstimare[]>;
export type Nomenclatoare = { stocMateriale: StockMaterial[]; stocFormate: StockFormat[]; proceseDefinite: ProcessDefinition[]; onMaterialAdded?: () => void | Promise<void> };
type PropsTabele = Nomenclatoare & {
    data: Consumuri; onChange: (d: Consumuri) => void; curs: number;
    /** Moneda totalurilor. */
    moneda?: 'EUR' | 'RON';
    /** Arată coloana „O dată pe lot”, folosită la produsele standardizate. */
    fix?: boolean;
    blocat?: boolean;
};

// --- COMPONENTA TABEL ---
type CellValue = string | number | boolean | null | string[];
type Direction = 'next' | 'prev' | 'key';
type CatalogOption = { id: string; label: string; extra: CatalogFields };
type TableProps = {
    title: string; type: EstimateSection; rows: MaterialEstimare[]; color: string;
    optionsMain: CatalogOption[]; optionsSecondary: (row: MaterialEstimare) => CatalogOption[];
    stocMateriale?: StockMaterial[]; onMaterialAdded?: PropsTabele['onMaterialAdded']; fix?: boolean; blocat?: boolean; total?: string;
    onAddRow: (section: EstimateSection) => void;
    onRemoveRow: (index: number, section: EstimateSection) => void;
    onUpdateRow: (index: number, section: EstimateSection, field: keyof MaterialEstimare, value: CellValue, extra?: CatalogFields) => void;
    onNavigate: (index: number, column: string, direction: Direction, section: EstimateSection, count: number, numeric?: boolean, event?: React.KeyboardEvent) => void;
    onPretVerde: (index: number, section: 'materiale' | 'ambalare') => void;
};

export const TableSection = ({
    title, type, rows, optionsMain, optionsSecondary, color,
    onAddRow, onRemoveRow, onUpdateRow, onNavigate, onPretVerde,
    stocMateriale, onMaterialAdded, fix = false, blocat = false, total
}: TableProps) => {
    const isProcess = type === 'procese';
    const showAddToMagazie = (type === 'materiale' || type === 'ambalare') && Array.isArray(stocMateriale);
    const showLinkColumn = type === 'materiale' || type === 'ambalare';
    const [addToMagazieRow, setAddToMagazieRow] = useState<{ rowIndex: number; nume: string } | null>(null);
    const [linkModalRow, setLinkModalRow] = useState<{ rowIndex: number; type: EstimateSection } | null>(null);

    const headerBg = color === 'blue' ? 'bg-indigo-50 text-indigo-800' : (color === 'orange' ? 'bg-orange-50 text-orange-800' : 'bg-slate-100 text-slate-700');
    const borderColor = color === 'blue' ? 'border-indigo-200' : (color === 'orange' ? 'border-orange-200' : 'border-slate-200');

    const existsInMagazie = (rowNume: string) =>
        stocMateriale?.some(m => (m.nume || '').trim().toLowerCase() === (rowNume || '').trim().toLowerCase()) ?? false;

    return (
        <div className={`border ${borderColor} rounded-xl bg-white shadow-sm mb-6 flex flex-col`}>
            <div className={`${headerBg} rounded-t-xl px-4 py-2 border-b flex justify-between items-center`}>
                <span className="text-sm font-bold flex items-center gap-2"><Box size={14}/> {title}</span>
                <span className="flex items-center gap-3">{total && <span className="text-xs font-bold tabular-nums">Total: {total}</span>}{!blocat && <button type="button" onClick={() => onAddRow(type)} className="text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition font-semibold">+ Rând (Enter)</button>}</span>
            </div>
            <div className="relative overflow-x-auto">
                <table className="w-full min-w-[46rem] text-sm">
                    <thead className="bg-slate-50 text-slate-500 border-b">
                        <tr>
                            {showAddToMagazie && <th className="p-2 w-7 text-center" title="Adaugă în magazie dacă nu există"/>}
                            <th className="p-2 w-8 text-center">Nr</th>
                            <th className="p-2 text-left">{isProcess ? 'Proces' : 'Material'}</th>
                            <th className={`p-2 text-left ${isProcess ? 'w-28' : 'w-48'}`}>{isProcess ? 'UM' : 'Format'}</th>
                            <th className="p-2 w-20 text-center">Cant.</th>
                            <th className="p-2 w-32 text-right">Preț/{isProcess?'UM':'Form'}</th>
                            <th className="p-2 w-24 text-right">Total</th>
                            {fix && <th className="p-2 w-20 text-center normal-case" title="Se consumă o singură dată pe lot, indiferent de cantitate: pregătire, matriță, reglaj.">O dată pe lot</th>}
                            {showLinkColumn && <th className="p-2 w-9 text-center" title="Linkuri achiziție"/>}
                            <th className="p-2 w-8"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {rows.map((row, i) => {
                            const canAddToMagazie = showAddToMagazie && !!row.nume?.trim() && !existsInMagazie(row.nume);
                            return (
                            <tr key={row.id} className="hover:bg-slate-50 group">
                                {showAddToMagazie && (
                                    <td className="p-2 text-center align-middle">
                                        <button
                                            type="button"
                                            onClick={() => canAddToMagazie && setAddToMagazieRow({ rowIndex: i, nume: row.nume })}
                                            title={canAddToMagazie ? 'Materialul nu e în magazie – adaugă-l' : (!row.nume?.trim() ? 'Completează denumirea' : 'Deja în magazie')}
                                            className={`inline-flex items-center justify-center w-6 h-6 rounded transition ${canAddToMagazie ? 'text-amber-600 hover:bg-amber-50 hover:text-amber-700' : 'text-slate-300 cursor-default'}`}
                                        >
                                            <Plus size={14} />
                                        </button>
                                    </td>
                                )}
                                <td className="p-2 text-center text-slate-400">{i+1}</td>
                                <td className="p-2" title={row.nume}>
                                    <SearchableSelect 
                                        id={`${type}-row-${i}-nume`}
                                        options={optionsMain} 
                                        value={row.nume} 
                                        onChange={(val, extra) => onUpdateRow(i, type, 'nume', val, extra)} 
                                        placeholder="..."
                                        onNavigate={(dir) => onNavigate(i, 'nume', dir, type, rows.length)}
                                    />
                                </td>
                                <td className="p-2">
                                    {isProcess ? (
                                        <input 
                                            id={`${type}-row-${i}-um`}
                                            className="w-full bg-transparent border-b border-transparent focus:border-indigo-400 outline-none text-center" 
                                            value={row.um} 
                                            onChange={e => onUpdateRow(i, type, 'um', e.target.value)}
                                            onKeyDown={(e) => onNavigate(i, 'um', 'key', type, rows.length, true, e)}
                                        />
                                    ) : (
                                        <SearchableSelect 
                                            id={`${type}-row-${i}-format`}
                                            options={optionsSecondary(row)} 
                                            value={row.format || ''} 
                                            onChange={(val) => onUpdateRow(i, type, 'format', val)} 
                                            placeholder="Format..."
                                            onNavigate={(dir) => onNavigate(i, 'format', dir, type, rows.length)}
                                        />
                                    )}
                                </td>
                                <td className="p-2">
                                    <input 
                                        id={`${type}-row-${i}-cantitate_necesara`}
                                        type="number" 
                                        className="w-full text-center bg-transparent border-b border-transparent focus:border-indigo-400 outline-none font-bold" 
                                        value={row.cantitate_necesara ?? ''} 
                                        onChange={e => onUpdateRow(i, type, 'cantitate_necesara', e.target.value === '' ? null : Number(e.target.value))} 
                                        onKeyDown={(e) => onNavigate(i, 'cantitate_necesara', 'key', type, rows.length, true, e)}
                                    />
                                </td>
                                <td className="p-2"><div className="group/price relative flex items-center justify-end gap-1">
                                    <input 
                                        id={`${type}-row-${i}-pret_unitar`}
                                        type="number" 
                                        className="w-20 text-right bg-transparent border-b border-transparent focus:border-indigo-400 outline-none" 
                                        value={row.pret_unitar ?? ''} 
                                        onChange={e => onUpdateRow(i, type, 'pret_unitar', e.target.value === '' ? null : Number(e.target.value))} 
                                        onKeyDown={(e) => onNavigate(i, 'pret_unitar', 'key', type, rows.length, true, e)}
                                    />
                                    <button type="button" onClick={() => onUpdateRow(i, type, 'moneda', row.moneda === 'RON' ? 'EUR' : 'RON')} className="text-[11px] text-slate-400 w-6 hover:text-indigo-600 font-bold">{row.moneda}</button>
                                    {!isProcess && (
                                        <button type="button" onClick={() => onPretVerde(i, type)} className="absolute right-full mr-1 bg-green-500 text-white w-5 h-5 rounded flex items-center justify-center opacity-0 group-hover/price:opacity-100 transition hover:scale-110 shadow-sm z-10" title="Preț Magazie x Factor Format" tabIndex={-1}><DollarSign size={12}/></button>
                                    )}</div>
                                </td>
                                <td className="p-2 text-right font-bold text-slate-700">{row.total_cost == null ? '—' : row.total_cost.toFixed(2)}</td>
                                {fix && <td className="p-2 text-center align-middle"><input type="checkbox" aria-label={`${row.nume || 'Rândul ' + (i + 1)}: o singură dată pe lot`} checked={!!row.fixed} onChange={e => onUpdateRow(i, type, 'fixed', e.target.checked)}/></td>}
                                {showLinkColumn && (
                                    <td className="p-2 text-center align-middle">
                                        <button
                                            type="button"
                                            onClick={() => setLinkModalRow({ rowIndex: i, type })}
                                            title={row.link_achizitie?.length ? `${row.link_achizitie.length} link(uri)` : 'Linkuri unde se poate achiziționa'}
                                            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition ${(row.link_achizitie?.length ?? 0) > 0 ? 'bg-indigo-100 text-indigo-600 hover:bg-indigo-200 hover:text-indigo-700' : 'bg-slate-200 text-slate-600 hover:bg-slate-300 hover:text-slate-800'}`}
                                        >
                                            <Link2 size={14} />
                                        </button>
                                    </td>
                                )}
                                <td className="p-2 text-center">
                                    <button type="button" aria-label={`Șterge rândul ${i + 1}`} onClick={() => onRemoveRow(i, type)} className="text-red-300 hover:text-red-500 focus:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100" tabIndex={-1}><Trash2 size={14}/></button>
                                </td>
                            </tr>
                        ); })}
                    </tbody>
                </table>
            </div>
            {showAddToMagazie && (
                <AddMaterialToMagazieModal
                    open={addToMagazieRow !== null}
                    initialNume={addToMagazieRow?.nume ?? ''}
                    onClose={() => setAddToMagazieRow(null)}
                    onSaved={() => { onMaterialAdded?.(); setAddToMagazieRow(null); }}
                />
            )}
            {showLinkColumn && linkModalRow !== null && (() => {
                const row = rows[linkModalRow.rowIndex];
                return (
                    <LinkAchizitieModal
                        open={true}
                        title={row?.nume ? `Linkuri achiziție – ${row.nume}` : 'Linkuri achiziție'}
                        links={row?.link_achizitie ?? []}
                        onClose={() => setLinkModalRow(null)}
                        onSave={(links) => { onUpdateRow(linkModalRow.rowIndex, linkModalRow.type, 'link_achizitie', links); setLinkModalRow(null); }}
                    />
                );
            })()}
        </div>
    );
};

/** Materiale, procese și ambalare: aceleași tabele în Estimare și materiale și la produsele standardizate. */
export default function TabeleConsum({ data, onChange, curs, moneda = 'EUR', fix = false, blocat = false, stocMateriale, stocFormate, proceseDefinite, onMaterialAdded }: PropsTabele) {
    const COLOANE = ['nume', 'format', 'cantitate_necesara', 'um', 'pret_unitar']; 
    
    // --- UTILS NAVIGARE ---
    const focusCell = (rowIdx: number, colName: string, direction: 'next' | 'prev', type: string, totalRows: number) => {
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
        const nextId = `${type}-row-${nextRow}-${COLOANE[nextCol]}`;
        const el = document.getElementById(nextId);
        if (el) { 
            el.focus(); 
            if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.select();
        }
    };

    const handleGridNavigation = (rowIdx: number, colName: string, directionOrKey: Direction, type: EstimateSection, totalRows: number, ...navigation: [numeric?: boolean, event?: React.KeyboardEvent]) => {
    const [, e] = navigation;
        if (directionOrKey === 'key') {
            if (!e) return;
            if (e.key === 'ArrowRight' && (e.target as HTMLInputElement).selectionStart === (e.target as HTMLInputElement).value.length) { e.preventDefault(); focusCell(rowIdx, colName, 'next', type, totalRows); return; }
            if (e.key === 'ArrowLeft' && (e.target as HTMLInputElement).selectionStart === 0) { e.preventDefault(); focusCell(rowIdx, colName, 'prev', type, totalRows); return; }
            if (e.key === 'Enter') { e.preventDefault(); addRow(type); return; }
        } else {
            focusCell(rowIdx, colName, directionOrKey, type, totalRows);
        }
    };

    // --- CRUD ---
    const addRow = (tip: 'materiale' | 'procese' | 'ambalare') => {
        const newItem: MaterialEstimare = {
            id: Date.now().toString() + Math.random().toString().slice(2,5), 
            tip: tip === 'materiale' ? 'material' : (tip === 'procese' ? 'proces' : 'ambalare'), 
            nume: '', cantitate_necesara: 1, um: tip === 'procese' ? 'op' : 'buc', 
            pret_unitar: 0, moneda: 'EUR', 
            total_cost: 0 
        };
        const newList = [...data[tip], newItem];
        onChange({ ...data, [tip]: newList });
        setTimeout(() => { const el = document.getElementById(`${tip}-row-${newList.length - 1}-nume`); if(el) el.focus(); }, 50);
    };

    const removeRow = (idx: number, tip: 'materiale' | 'procese' | 'ambalare') => { 
        const newList = [...data[tip]]; newList.splice(idx, 1); onChange({ ...data, [tip]: newList }); 
    };

    const updateRowState = (idx: number, tip: 'materiale' | 'procese' | 'ambalare', field: keyof MaterialEstimare, val: CellValue, extra?: CatalogFields) => {
        const list = [...data[tip]]; const item = { ...list[idx], [field]: val };
        if ((tip === 'materiale' || tip === 'ambalare') && field === 'nume' && extra) { item.pret_magazie = extra.pret_unitar; item.moneda = extra.moneda || 'EUR'; item.um = extra.unitate_masura || 'buc'; }
        if (tip === 'procese' && field === 'nume' && extra) { item.um = extra.um || 'op'; item.pret_unitar = extra.pret_implicit || 0; item.moneda = extra.moneda || 'RON'; }
        if (field === 'cantitate_necesara' || field === 'pret_unitar') { item.total_cost = item.cantitate_necesara == null || item.pret_unitar == null ? null : item.cantitate_necesara * item.pret_unitar; }
        list[idx] = item; onChange({ ...data, [tip]: list });
    };

    const aplicaPretVerde = (idx: number, tip: 'materiale' | 'ambalare') => {
        const list = [...data[tip]]; const item = list[idx]; let pretBaza = item.pret_magazie;
        if (!pretBaza) { const dinStoc = stocMateriale.find(m => m.nume === item.nume); if(dinStoc) { pretBaza = dinStoc.pret_unitar; item.moneda = dinStoc.moneda; } }
        const matDB = stocMateriale.find(m => m.nume === item.nume);
        let formatDB: StockFormat | undefined;
        if (item.format) {
            if (matDB) formatDB = stocFormate.find(f => f.material_id === matDB.id && formatNamesMatch(f.nume || '', item.format || ''));
            if (!formatDB) formatDB = stocFormate.find(f => formatNamesMatch(f.nume || '', item.format || ''));
        }
        if (formatDB?.pret_unitar != null && formatDB.pret_unitar > 0) {
            item.pret_unitar = parseFloat(Number(formatDB.pret_unitar).toFixed(4));
            item.moneda = formatDB.moneda || item.moneda;
            item.total_cost = item.cantitate_necesara == null || item.pret_unitar == null ? null : item.cantitate_necesara * item.pret_unitar;
            onChange({ ...data, [tip]: list });
            return;
        }
        if (pretBaza) {
            let factor = 1; if (formatDB) factor = formatDB.factor_conversie || 1;
            item.pret_unitar = parseFloat((pretBaza * factor).toFixed(4)); item.total_cost = item.cantitate_necesara == null || item.pret_unitar == null ? null : item.cantitate_necesara * item.pret_unitar; onChange({ ...data, [tip]: list });
        } else { alert("Preț nedefinit."); }
    };

    const calculateTotalUI = (rows: MaterialEstimare[], currency: string) => {
        if (rows.some(row => row.pret_unitar == null || row.cantitate_necesara == null)) return "Incomplet";
        return rows.reduce((acc, row) => {
            let val = row.total_cost ?? 0;
            if (row.moneda !== currency) {
                if (currency === 'RON') val = val * curs;
                else val = val / curs;
            }
            return acc + val;
        }, 0).toFixed(2);
    };

    const optiuniMateriale = stocMateriale.map(m => ({ id: m.id, label: m.nume, extra: m }));
    const optiuniProcese = proceseDefinite.map(p => ({ id: p.id, label: p.nume, extra: p }));

    const getFormateDisponibile = (row: MaterialEstimare) => {
        const matDB = stocMateriale.find(m => m.nume === row.nume);
        let list = [];
        if (matDB && matDB.expand && matDB.expand.formate_suportate) {
            const idsSuportate = matDB.expand.formate_suportate.map(f => f.id);
            list = stocFormate.filter(f => idsSuportate.includes(f.id)).map(f => ({ id: f.id, label: f.nume, extra: f }));
        } else {
            list = stocFormate.map(f => ({ id: f.id, label: f.nume, extra: f }));
        }
        return list.filter((v, i, a) => a.findIndex(t => t.label === v.label) === i);
    };

    return (
        <fieldset disabled={blocat} className="min-w-0">
            <div className="pb-4">
                    <TableSection fix={fix} blocat={blocat} title="Materiale (mp / ml / buc)" type="materiale" rows={data.materiale} total={`${calculateTotalUI(data.materiale, moneda)} ${moneda}`} optionsMain={optiuniMateriale} optionsSecondary={getFormateDisponibile} color="blue" onAddRow={addRow} onRemoveRow={removeRow} onUpdateRow={updateRowState} onNavigate={handleGridNavigation} onPretVerde={aplicaPretVerde} stocMateriale={stocMateriale} onMaterialAdded={onMaterialAdded} />
                    <TableSection fix={fix} blocat={blocat} title="Procese tehnologice" type="procese" rows={data.procese} total={`${calculateTotalUI(data.procese, moneda)} ${moneda}`} optionsMain={optiuniProcese} optionsSecondary={() => []} color="orange" onAddRow={addRow} onRemoveRow={removeRow} onUpdateRow={updateRowState} onNavigate={handleGridNavigation} onPretVerde={aplicaPretVerde} />
                    <TableSection fix={fix} blocat={blocat} title="Ambalare și logistică" type="ambalare" rows={data.ambalare} total={`${calculateTotalUI(data.ambalare, moneda)} ${moneda}`} optionsMain={optiuniMateriale} optionsSecondary={getFormateDisponibile} color="slate" onAddRow={addRow} onRemoveRow={removeRow} onUpdateRow={updateRowState} onNavigate={handleGridNavigation} onPretVerde={aplicaPretVerde} stocMateriale={stocMateriale} onMaterialAdded={onMaterialAdded} />
            </div>
        </fieldset>
    );
}
