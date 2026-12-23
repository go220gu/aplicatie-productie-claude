"use client";
import PreviewImage from 'next/image';
import React, { useState } from 'react';
import { Trash2, Image as ImageIcon, DollarSign, Box, FileSpreadsheet, Upload, Download, Plus, Link2 } from 'lucide-react';
import SearchableSelect from '@/components/ui/SearchableSelect';
import AddMaterialToMagazieModal from '@/components/AddMaterialToMagazieModal';
import { formatNamesMatch } from '@/lib/magazieFormate';
import LinkAchizitieModal from '@/components/LinkAchizitieModal';
// Importăm tipurile din părinte pentru a fi siguri că sunt sincronizate
import type { MaterialEstimare, EstimareData, StockMaterial, StockFormat, EstimateClient, ProcessDefinition, CatalogFields, EstimateSection } from '@/lib/estimateTypes';

type Props = {
    data: EstimareData;
    updateData: (d: EstimareData) => void;
    stocMateriale: StockMaterial[];
    stocFormate: StockFormat[];
    proceseDefinite: ProcessDefinition[];
    clientInfo: EstimateClient | null;
    numeArticol: string;
    comandaDetalii: { client: string, titlu: string, ibee_id: string };
    onMaterialAdded?: () => void | Promise<void>;
};

// --- COMPONENTA TABEL ---
type CellValue = string | number | null | string[];
type Direction = 'next' | 'prev' | 'key';
type CatalogOption = { id: string; label: string; extra: CatalogFields };
type TableProps = {
    title: string; type: EstimateSection; rows: MaterialEstimare[]; color: string;
    optionsMain: CatalogOption[]; optionsSecondary: (row: MaterialEstimare) => CatalogOption[];
    stocMateriale?: StockMaterial[]; onMaterialAdded?: Props['onMaterialAdded'];
    onAddRow: (section: EstimateSection) => void;
    onRemoveRow: (index: number, section: EstimateSection) => void;
    onUpdateRow: (index: number, section: EstimateSection, field: keyof MaterialEstimare, value: CellValue, extra?: CatalogFields) => void;
    onNavigate: (index: number, column: string, direction: Direction, section: EstimateSection, count: number, numeric?: boolean, event?: React.KeyboardEvent) => void;
    onPretVerde: (index: number, section: 'materiale' | 'ambalare') => void;
};

export const TableSection = ({
    title, type, rows, optionsMain, optionsSecondary, color,
    onAddRow, onRemoveRow, onUpdateRow, onNavigate, onPretVerde,
    stocMateriale, onMaterialAdded
}: TableProps) => {
    const isProcess = type === 'procese';
    const showAddToMagazie = (type === 'materiale' || type === 'ambalare') && Array.isArray(stocMateriale);
    const showLinkColumn = type === 'materiale' || type === 'ambalare';
    const [addToMagazieRow, setAddToMagazieRow] = useState<{ rowIndex: number; nume: string } | null>(null);
    const [linkModalRow, setLinkModalRow] = useState<{ rowIndex: number; type: EstimateSection } | null>(null);

    const headerBg = color === 'blue' ? 'bg-blue-50 text-blue-800' : (color === 'orange' ? 'bg-orange-50 text-orange-800' : 'bg-slate-100 text-slate-700');
    const borderColor = color === 'blue' ? 'border-blue-200' : (color === 'orange' ? 'border-orange-200' : 'border-slate-200');

    const existsInMagazie = (rowNume: string) =>
        stocMateriale?.some(m => (m.nume || '').trim().toLowerCase() === (rowNume || '').trim().toLowerCase()) ?? false;

    return (
        <div className={`border ${borderColor} rounded-xl bg-white shadow-sm mb-6 flex flex-col`}>
            <div className={`${headerBg} px-4 py-2.5 border-b flex justify-between items-center`}>
                <span className="text-sm font-bold flex items-center gap-2"><Box size={14}/> {title}</span>
                <button onClick={() => onAddRow(type)} className="text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-50 transition font-semibold">+ Rând (Enter)</button>
            </div>
            <div className="relative"> 
                <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase border-b">
                        <tr>
                            {showAddToMagazie && <th className="p-2 w-7 text-center" title="Adaugă în magazie dacă nu există"/>}
                            <th className="p-2 w-8 text-center">Nr</th>
                            <th className="p-2 text-left">{isProcess ? 'Proces' : 'Material'}</th>
                            <th className="p-2 text-left w-32">{isProcess ? 'UM' : 'Format'}</th>
                            <th className="p-2 w-20 text-center">Cant.</th>
                            <th className="p-2 w-32 text-right">Preț/{isProcess?'UM':'Form'}</th>
                            <th className="p-2 w-24 text-right">Total</th>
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
                                <td className="p-2">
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
                                            className="w-full bg-transparent border-b border-transparent focus:border-blue-400 outline-none text-center" 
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
                                        className="w-full text-center bg-transparent border-b border-transparent focus:border-blue-400 outline-none font-bold" 
                                        value={row.cantitate_necesara ?? ''} 
                                        onChange={e => onUpdateRow(i, type, 'cantitate_necesara', e.target.value === '' ? null : Number(e.target.value))} 
                                        onKeyDown={(e) => onNavigate(i, 'cantitate_necesara', 'key', type, rows.length, true, e)}
                                    />
                                </td>
                                <td className="p-2 flex items-center justify-end gap-1 relative group/price">
                                    <input 
                                        id={`${type}-row-${i}-pret_unitar`}
                                        type="number" 
                                        className="w-20 text-right bg-transparent border-b border-transparent focus:border-blue-400 outline-none" 
                                        value={row.pret_unitar ?? ''} 
                                        onChange={e => onUpdateRow(i, type, 'pret_unitar', e.target.value === '' ? null : Number(e.target.value))} 
                                        onKeyDown={(e) => onNavigate(i, 'pret_unitar', 'key', type, rows.length, true, e)}
                                    />
                                    <button onClick={() => onUpdateRow(i, type, 'moneda', row.moneda === 'RON' ? 'EUR' : 'RON')} className="text-[9px] text-slate-400 w-6 hover:text-blue-600 font-bold">{row.moneda}</button>
                                    {!isProcess && (
                                        <button onClick={() => onPretVerde(i, type)} className="absolute right-full mr-1 bg-green-500 text-white w-5 h-5 rounded flex items-center justify-center opacity-0 group-hover/price:opacity-100 transition hover:scale-110 shadow-sm z-10" title="Preț Magazie x Factor Format" tabIndex={-1}><DollarSign size={12}/></button>
                                    )}
                                </td>
                                <td className="p-2 text-right font-bold text-slate-700">{row.total_cost == null ? '—' : row.total_cost.toFixed(2)}</td>
                                {showLinkColumn && (
                                    <td className="p-2 text-center align-middle">
                                        <button
                                            type="button"
                                            onClick={() => setLinkModalRow({ rowIndex: i, type })}
                                            title={row.link_achizitie?.length ? `${row.link_achizitie.length} link(uri)` : 'Linkuri unde se poate achiziționa'}
                                            className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition ${(row.link_achizitie?.length ?? 0) > 0 ? 'bg-blue-100 text-blue-600 hover:bg-blue-200 hover:text-blue-700' : 'bg-slate-200 text-slate-600 hover:bg-slate-300 hover:text-slate-800'}`}
                                        >
                                            <Link2 size={14} />
                                        </button>
                                    </td>
                                )}
                                <td className="p-2 text-center">
                                    <button onClick={() => onRemoveRow(i, type)} className="text-red-300 hover:text-red-500 opacity-0 group-hover:opacity-100" tabIndex={-1}><Trash2 size={14}/></button>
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


export default function TabProiectare({ data, updateData, stocMateriale, stocFormate, proceseDefinite, numeArticol, comandaDetalii, onMaterialAdded }: Props) {
    const [dragActive, setDragActive] = useState(false);
    const [includeDataInTemplate, setIncludeDataInTemplate] = useState(false);
    
    const monedaTotalMat = 'EUR';
    const monedaTotalProc = 'EUR';
    const monedaTotalAmb = 'EUR';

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
        updateData({ ...data, [tip]: newList });
        setTimeout(() => { const el = document.getElementById(`${tip}-row-${newList.length - 1}-nume`); if(el) el.focus(); }, 50);
    };

    const removeRow = (idx: number, tip: 'materiale' | 'procese' | 'ambalare') => { 
        const newList = [...data[tip]]; newList.splice(idx, 1); updateData({ ...data, [tip]: newList }); 
    };

    const updateRowState = (idx: number, tip: 'materiale' | 'procese' | 'ambalare', field: keyof MaterialEstimare, val: CellValue, extra?: CatalogFields) => {
        const list = [...data[tip]]; const item = { ...list[idx], [field]: val };
        if ((tip === 'materiale' || tip === 'ambalare') && field === 'nume' && extra) { item.pret_magazie = extra.pret_unitar; item.moneda = extra.moneda || 'EUR'; item.um = extra.unitate_masura || 'buc'; }
        if (tip === 'procese' && field === 'nume' && extra) { item.um = extra.um || 'op'; item.pret_unitar = extra.pret_implicit || 0; item.moneda = extra.moneda || 'RON'; }
        if (field === 'cantitate_necesara' || field === 'pret_unitar') { item.total_cost = item.cantitate_necesara == null || item.pret_unitar == null ? null : item.cantitate_necesara * item.pret_unitar; }
        list[idx] = item; updateData({ ...data, [tip]: list });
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
            updateData({ ...data, [tip]: list });
            return;
        }
        if (pretBaza) {
            let factor = 1; if (formatDB) factor = formatDB.factor_conversie || 1;
            item.pret_unitar = parseFloat((pretBaza * factor).toFixed(4)); item.total_cost = item.cantitate_necesara == null || item.pret_unitar == null ? null : item.cantitate_necesara * item.pret_unitar; updateData({ ...data, [tip]: list });
        } else { alert("Preț nedefinit."); }
    };

    // --- EXCEL SMART TEMPLATE ---
    const sanitizeFilename = (str: string) => str.replace(/[^a-z0-9\s-_]/gi, '').trim().replace(/\s+/g, '_');

    const downloadTemplate = async () => {
        try {
            // Cache-busting: după deploy, CDN/browser poate servi template vechi; ?v= fixează
            const response = await fetch(`/template_estimari.xlsx?v=2`);
            if (!response.ok) throw new Error("Lipsă template_estimari.xlsx");
            const buffer = await response.arrayBuffer();
            const { default: ExcelJS } = await import('exceljs');
            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.load(buffer);

            const sheetRef = workbook.getWorksheet('Nomenclator');
            const sheetMain = workbook.getWorksheet('Estimare');
            if (!sheetRef || !sheetMain) return alert("Template invalid.");

            const thinBorder = { style: 'thin' as const, color: { argb: 'FF9CA3AF' } };
            const allBorders = { top: thinBorder, left: thinBorder, bottom: thinBorder, right: thinBorder };
            const headerFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFE5E7EB' } };
            const totalFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFDBEAFE' } };
            const finalFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FF3B82F6' } };

            const applyRangeBorder = (startRow: number, endRow: number, startCol: string, endCol: string) => {
                const cols = 'ABCDEFGH'.split('');
                const si = cols.indexOf(startCol); const ei = cols.indexOf(endCol);
                for (let r = startRow; r <= endRow; r++)
                    for (let c = si; c <= ei; c++) {
                        const cell = sheetMain.getCell(`${cols[c]}${r}`);
                        cell.border = allBorders;
                    }
            };

            sheetMain.getColumn(1).width = 14;
            sheetMain.getColumn(2).width = 28;
            sheetMain.getColumn(3).width = 16;
            sheetMain.getColumn(4).width = 10;
            sheetMain.getColumn(5).width = 12;
            sheetMain.getColumn(6).width = 8;
            sheetMain.getColumn(7).width = 14;
            sheetMain.getColumn(8).width = 10;

            if (sheetMain.getCell('A1').value) {
                sheetMain.getCell('A1').font = { bold: true, size: 14 };
                sheetMain.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
            }

            // 0. Zonă header: Client, Titlu, Data, Curs EUR pe 2–5
            ['A2','A3','A4','A5'].forEach(c => { sheetMain.getCell(c).border = allBorders; sheetMain.getCell(c).fill = headerFill; sheetMain.getCell(c).font = { bold: true }; sheetMain.getCell(c).alignment = { vertical: 'middle' }; });
            ['B2','B3','B4','B5'].forEach(c => { sheetMain.getCell(c).border = allBorders; sheetMain.getCell(c).fill = headerFill; sheetMain.getCell(c).alignment = { vertical: 'middle' }; });
            sheetMain.getCell('A2').value = 'Client';
            sheetMain.getCell('B2').value = comandaDetalii.client || '';
            sheetMain.getCell('A3').value = 'Titlu';
            sheetMain.getCell('B3').value = comandaDetalii.titlu || '';
            sheetMain.getCell('A4').value = 'Data';
            sheetMain.getCell('B4').value = new Date().toLocaleDateString('ro-RO');
            sheetMain.getCell('A5').value = 'Curs EUR';
            sheetMain.getCell('B5').value = data.curs_folosit ?? 4.97;

            // 1. Inject Nomenclator
            let rMat = 2;
            stocMateriale.forEach(m => { sheetRef.getCell(`A${rMat}`).value='Material'; sheetRef.getCell(`B${rMat}`).value=m.nume; sheetRef.getCell(`C${rMat}`).value=m.pret_unitar; sheetRef.getCell(`D${rMat}`).value=m.moneda; rMat++; });
            const lastRowMat = rMat - 1;
            let rFmt = rMat;
            stocFormate.forEach(f => { sheetRef.getCell(`A${rFmt}`).value='Format'; sheetRef.getCell(`B${rFmt}`).value=f.nume; sheetRef.getCell(`E${rFmt}`).value=f.factor_conversie; rFmt++; });
            const lastRowFmt = rFmt - 1;
            let rProc = rFmt;
            proceseDefinite.forEach(p => { sheetRef.getCell(`A${rProc}`).value='Proces'; sheetRef.getCell(`B${rProc}`).value=p.nume; sheetRef.getCell(`C${rProc}`).value=p.pret_implicit; sheetRef.getCell(`E${rProc}`).value=p.um; sheetRef.getCell(`D${rProc}`).value=p.moneda || 'RON'; rProc++; });
            const lastRowProc = rProc - 1;

            // 2. Re-apply Validation Rules
            const fMat = `'Nomenclator'!$B$2:$B$${lastRowMat}`;
            const fFmt = `'Nomenclator'!$B$${lastRowMat+1}:$B$${lastRowFmt}`;
            const fProc = `'Nomenclator'!$B$${lastRowFmt+1}:$B$${lastRowProc}`;
            
            const applyVal = (start: number, end: number, col: string, formula: string) => {
                for(let i=start; i<=end; i++) sheetMain.getCell(`${col}${i}`).dataValidation = { type: 'list', allowBlank: true, formulae: [formula] };
            };
            
            applyVal(7, 26, 'B', fMat); applyVal(7, 26, 'C', fFmt);
            applyVal(31, 50, 'B', fProc);
            applyVal(55, 74, 'B', fMat); applyVal(55, 74, 'C', fFmt);

            // 3. Formulă Total pe rând (coloana G = D*E) + borduri și aliniere
            const setTotalColumnFormulas = (startRow: number, endRow: number) => {
                for (let r = startRow; r <= endRow; r++) {
                    sheetMain.getCell(`G${r}`).value = { formula: `D${r}*E${r}` };
                    ['B','C','D','E','F','G'].forEach(col => {
                        const cell = sheetMain.getCell(`${col}${r}`);
                        cell.border = allBorders;
                        if (col === 'D' || col === 'E' || col === 'G') cell.alignment = { horizontal: 'right', vertical: 'middle' };
                        if (col === 'F') cell.alignment = { horizontal: 'center', vertical: 'middle' };
                    });
                }
            };
            setTotalColumnFormulas(7, 26);
            setTotalColumnFormulas(31, 50);
            setTotalColumnFormulas(55, 74);
            applyRangeBorder(7, 26, 'A', 'H');
            applyRangeBorder(31, 50, 'A', 'H');
            applyRangeBorder(55, 74, 'A', 'H');

            // 4. ✅ INJECTARE DATE EXISTENTE
            if (includeDataInTemplate) {
                const writeData = (startRow: number, items: MaterialEstimare[], isProcess = false) => {
                    items.forEach((item, idx) => {
                        const r = startRow + idx;
                        sheetMain.getCell(`B${r}`).value = item.nume;
                        sheetMain.getCell(`C${r}`).value = isProcess ? item.um : item.format;
                        sheetMain.getCell(`D${r}`).value = item.cantitate_necesara;
                        sheetMain.getCell(`E${r}`).value = item.pret_unitar;
                        sheetMain.getCell(`F${r}`).value = item.moneda;
                    });
                };
                writeData(7, data.materiale);
                writeData(31, data.procese, true);
                writeData(55, data.ambalare);
            }

            // 5. Total + monedă sub fiecare categorie; TOTAL FINAL + stil
            const monedaList = '"EUR,RON"';
            const applyMonedaVal = (cell: string) => {
                sheetMain.getCell(cell).dataValidation = { type: 'list', allowBlank: false, formulae: [monedaList] };
            };
            const styleTotalRow = (row: number) => {
                ['A','B','C','D','E','F','G','H'].forEach(col => {
                    const cell = sheetMain.getCell(`${col}${row}`);
                    cell.border = allBorders;
                    cell.fill = totalFill;
                    cell.alignment = { vertical: 'middle', horizontal: col === 'B' ? 'left' : col === 'G' || col === 'D' || col === 'E' ? 'right' : 'center' };
                });
                sheetMain.getCell(`B${row}`).font = { bold: true };
                sheetMain.getCell(`G${row}`).font = { bold: true };
            };

            sheetMain.getCell('B27').value = 'Total';
            sheetMain.getCell('G27').value = { formula: 'SUM(G7:G26)' };
            applyMonedaVal('H27');
            sheetMain.getCell('H27').value = (data.materiale[0]?.moneda ?? 'EUR') as string;
            styleTotalRow(27);

            sheetMain.getCell('B51').value = 'Total';
            sheetMain.getCell('G51').value = { formula: 'SUM(G31:G50)' };
            applyMonedaVal('H51');
            sheetMain.getCell('H51').value = (data.procese[0]?.moneda ?? 'EUR') as string;
            styleTotalRow(51);

            sheetMain.getCell('B75').value = 'Total';
            sheetMain.getCell('G75').value = { formula: 'SUM(G55:G74)' };
            applyMonedaVal('H75');
            sheetMain.getCell('H75').value = (data.ambalare[0]?.moneda ?? 'EUR') as string;
            styleTotalRow(75);

            sheetMain.getCell('B77').value = 'TOTAL FINAL';
            sheetMain.getCell('G77').value = { formula: 'G27+G51+G75' };
            ['A','B','C','D','E','F','G','H'].forEach(col => {
                const cell = sheetMain.getCell(`${col}77`);
                cell.border = { ...allBorders, top: { style: 'medium', color: { argb: 'FF1E40AF' } }, bottom: { style: 'medium', color: { argb: 'FF1E40AF' } } };
                cell.fill = finalFill;
                cell.alignment = { vertical: 'middle', horizontal: col === 'B' ? 'left' : col === 'G' ? 'right' : 'center' };
            });
            sheetMain.getCell('B77').font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
            sheetMain.getCell('G77').font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };

            const fileName = [sanitizeFilename(comandaDetalii.ibee_id), sanitizeFilename(comandaDetalii.client), sanitizeFilename(comandaDetalii.titlu), sanitizeFilename(numeArticol), sanitizeFilename(data.nume_varianta)].filter(Boolean).join('_') + '.xlsx';
            const outBuffer = await workbook.xlsx.writeBuffer();
            const blob = new Blob([outBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = fileName; link.click(); URL.revokeObjectURL(link.href);
        } catch (e) { console.error(e); alert("Eroare template."); }
    };

    const uploadTemplate = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]; if(!file) return;
        void import('xlsx').then(XLSX => {
        const reader = new FileReader();
        reader.onload = (evt) => {
            const bstr = evt.target?.result; const wb = XLSX.read(bstr, { type: 'binary' });
            const sheetName = wb.SheetNames.find(n => n.includes('Estimare')) || wb.SheetNames[0];
            const ws = wb.Sheets[sheetName];
            const dataRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 });
            const newMats: MaterialEstimare[] = []; const newProcs: MaterialEstimare[] = []; const newAmb: MaterialEstimare[] = [];

            dataRows.forEach((row) => {
                const tipRaw = String(row[0] || '').toLowerCase().trim();
                const nume = row[1];
                if (!nume || !tipRaw || tipRaw === 'tip (ascuns)') return;

                const item: MaterialEstimare = {
                    id: Date.now() + Math.random().toString(),
                    tip: 'material', nume: String(nume),
                    format: row[2] ? String(row[2]) : '',
                    cantitate_necesara: Number(row[3]) || 0,
                    pret_unitar: Number(row[4]) || 0,
                    moneda: String(row[5] || 'EUR') as 'RON'|'EUR',
                    um: 'buc', total_cost: 0
                };
                item.total_cost = item.cantitate_necesara == null || item.pret_unitar == null ? null : item.cantitate_necesara * item.pret_unitar;

                if (tipRaw === 'material') newMats.push(item);
                else if (tipRaw === 'proces') { item.tip = 'proces'; item.um = item.format || 'op'; newProcs.push(item); }
                else if (tipRaw === 'ambalare') { item.tip = 'ambalare'; newAmb.push(item); }
            });

            updateData({ ...data, materiale: [...data.materiale, ...newMats], procese: [...data.procese, ...newProcs], ambalare: [...data.ambalare, ...newAmb] });
            alert(`✅ Importat: ${newMats.length} mat, ${newProcs.length} proc, ${newAmb.length} amb.`);
        };
        reader.readAsBinaryString(file);
        }).catch(error => { console.error(error); alert('Importul Excel nu a putut fi incarcat. Reincearca.'); });
    };

    // ✅ FIX: AICI ESTE MODIFICAREA PENTRU UPLOAD POZE
    const handleFile = (file: File) => {
        if (!file.type.startsWith('image/')) return;
        
        const reader = new FileReader();
        reader.onload = (e) => updateData({ 
            ...data, 
            imagine_referinta: e.target?.result as string, // Preview (Base64)
            fisier_nou: file // ✅ Trimitem și fișierul brut către părinte pentru FormData
        });
        reader.readAsDataURL(file);
    };

    const handlePaste = (e: React.ClipboardEvent) => {
        if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
        const items = e.clipboardData.items;
        for (let i = 0; i < items.length; i++) { if (items[i].type.indexOf('image') !== -1) { const blob = items[i].getAsFile(); if (blob) handleFile(blob); } }
    };

    const calculateTotalUI = (rows: MaterialEstimare[], currency: string) => {
        if (rows.some(row => row.pret_unitar == null || row.cantitate_necesara == null)) return "Incomplet";
        return rows.reduce((acc, row) => {
            let val = row.total_cost ?? 0;
            if (row.moneda !== currency) {
                if (currency === 'RON') val = val * data.curs_folosit;
                else val = val / data.curs_folosit;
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
        <div className="flex h-full gap-6 p-4" onPaste={handlePaste}>
            <div className="w-1/3 flex flex-col gap-4 overflow-y-auto pb-10">
                <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                    <h3 className="text-xs font-bold text-slate-500 uppercase mb-2 flex items-center gap-2"><FileSpreadsheet size={14}/> Excel Tools</h3>
                    <div className="mb-2 text-xs flex items-center gap-2">
                        <input type="checkbox" id="includeData" checked={includeDataInTemplate} onChange={e => setIncludeDataInTemplate(e.target.checked)} />
                        <label htmlFor="includeData" className="cursor-pointer select-none">Include datele din tabel</label>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={downloadTemplate} className="flex-1 border border-slate-300 text-slate-700 py-1.5 rounded text-xs font-bold hover:bg-slate-50 flex items-center justify-center gap-1 transition"><Download size={14}/> Descarcă</button>
                        <label className="flex-1 bg-slate-800 text-white py-1.5 rounded text-xs font-bold hover:bg-slate-900 flex items-center justify-center gap-1 cursor-pointer transition shadow"><Upload size={14}/> Încarcă<input type="file" onChange={uploadTemplate} accept=".xlsx" className="hidden" /></label>
                    </div>
                </div>
                
                <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200">
                    <h3 className="text-sm font-bold text-slate-700 mb-2 uppercase">📝 Descriere Tehnică</h3>
                    <textarea 
                        className="shape-card w-full bg-slate-50 border p-2 text-sm min-h-[100px] outline-none focus:border-blue-400" 
                        placeholder="Detalii tehnice specifice..." 
                        value={data.descriere_tehnica || ''} 
                        onChange={(e) => updateData({...data, descriere_tehnica: e.target.value})} 
                    />
                </div>

                <div 
                    className={`bg-white p-4 rounded-lg shadow-sm border-2 border-dashed transition-colors relative group flex flex-col items-center justify-center min-h-[200px] ${dragActive ? 'border-blue-500 bg-blue-50' : 'border-slate-300'}`} 
                    onDragOver={(e) => { e.preventDefault(); setDragActive(true); }} 
                    onDragLeave={() => setDragActive(false)} 
                    onDrop={(e) => { e.preventDefault(); setDragActive(false); if(e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); }}
                >
                    {data.imagine_referinta ? (
                        <>
                            <PreviewImage unoptimized width={1024} height={768} alt={numeArticol} src={data.imagine_referinta} className="w-auto h-auto max-h-60 object-contain rounded" />
                            {/* ✅ FIX: Curățăm și fisierul brut la ștergere */}
                            <button onClick={() => updateData({...data, imagine_referinta: null, fisier_nou: null})} className="absolute top-2 right-2 bg-red-500 text-white p-1 rounded shadow opacity-0 group-hover:opacity-100 transition"><Trash2 size={14}/></button>
                        </>
                    ) : (
                        <div className="text-center text-slate-400 pointer-events-none">
                            <ImageIcon size={48} className="mx-auto mb-2 opacity-50"/>
                            <p className="text-sm font-bold">Referință Vizuală</p>
                            <p className="text-xs">Drag & Drop sau <b>Ctrl+V</b></p>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex-1 flex flex-col overflow-y-auto pr-2 pb-10">
                <div className="mb-6">
                    <TableSection title="📦 Materiale (MP / ML / Buc)" type="materiale" rows={data.materiale} optionsMain={optiuniMateriale} optionsSecondary={getFormateDisponibile} color="blue" onAddRow={addRow} onRemoveRow={removeRow} onUpdateRow={updateRowState} onNavigate={handleGridNavigation} onPretVerde={aplicaPretVerde} stocMateriale={stocMateriale} onMaterialAdded={onMaterialAdded} />
                    <div className="flex justify-end px-2 -mt-4 mb-4 text-xs font-bold text-slate-500 bg-white border-b border-l border-r rounded-b p-2">Total: {calculateTotalUI(data.materiale, monedaTotalMat)} {monedaTotalMat}</div>
                </div>
                <div className="mb-6">
                    <TableSection title="⚙️ Procese Tehnologice" type="procese" rows={data.procese} optionsMain={optiuniProcese} optionsSecondary={() => []} color="orange" onAddRow={addRow} onRemoveRow={removeRow} onUpdateRow={updateRowState} onNavigate={handleGridNavigation} onPretVerde={aplicaPretVerde} />
                    <div className="flex justify-end px-2 -mt-4 mb-4 text-xs font-bold text-slate-500 bg-white border-b border-l border-r rounded-b p-2">Total: {calculateTotalUI(data.procese, monedaTotalProc)} {monedaTotalProc}</div>
                </div>
                <div className="mb-6">
                    <TableSection title="📦 Ambalare & Logistică" type="ambalare" rows={data.ambalare} optionsMain={optiuniMateriale} optionsSecondary={getFormateDisponibile} color="slate" onAddRow={addRow} onRemoveRow={removeRow} onUpdateRow={updateRowState} onNavigate={handleGridNavigation} onPretVerde={aplicaPretVerde} stocMateriale={stocMateriale} onMaterialAdded={onMaterialAdded} />
                    <div className="flex justify-end px-2 -mt-4 mb-4 text-xs font-bold text-slate-500 bg-white border-b border-l border-r rounded-b p-2">Total: {calculateTotalUI(data.ambalare, monedaTotalAmb)} {monedaTotalAmb}</div>
                </div>
            </div>
        </div>
    );
}
