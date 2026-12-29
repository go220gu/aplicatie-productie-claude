"use client";
import PreviewImage from 'next/image';
import Link from 'next/link';
import React, { useState } from 'react';
import { Trash2, Image as ImageIcon, FileSpreadsheet, Upload, Download } from 'lucide-react';
import TabeleConsum from '@/components/estimare/TabeleConsum';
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
    comandaId?: string;
};

export default function TabProiectare({ data, updateData, stocMateriale, stocFormate, proceseDefinite, numeArticol, comandaDetalii, onMaterialAdded, comandaId }: Props) {
    const [dragActive, setDragActive] = useState(false);
    const [includeDataInTemplate, setIncludeDataInTemplate] = useState(false);
    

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

            // 4. INJECTARE DATE EXISTENTE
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
            alert(`Importat: ${newMats.length} mat, ${newProcs.length} proc, ${newAmb.length} amb.`);
        };
        reader.readAsBinaryString(file);
        }).catch(error => { console.error(error); alert('Importul Excel nu a putut fi incarcat. Reincearca.'); });
    };

    // FIX: AICI ESTE MODIFICAREA PENTRU UPLOAD POZE
    const handleFile = (file: File) => {
        if (!file.type.startsWith('image/')) return;
        
        const reader = new FileReader();
        reader.onload = (e) => updateData({ 
            ...data, 
            imagine_referinta: e.target?.result as string, // Preview (Base64)
            fisier_nou: file // Trimitem și fișierul brut către părinte pentru FormData
        });
        reader.readAsDataURL(file);
    };

    const handlePaste = (e: React.ClipboardEvent) => {
        if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
        const items = e.clipboardData.items;
        for (let i = 0; i < items.length; i++) { if (items[i].type.indexOf('image') !== -1) { const blob = items[i].getAsFile(); if (blob) handleFile(blob); } }
    };

    return (
        <div className="h-full overflow-y-auto p-3 md:px-6" onPaste={handlePaste}>
            <div className="mb-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_14rem_13rem]">
                <label data-tour="estimare-descriere" className="flex flex-col rounded-xl border border-slate-200 bg-white p-3">
                    <span className="mb-1.5 text-xs font-semibold text-slate-600">Descriere tehnică</span>
                    <textarea rows={3} className="w-full flex-1 resize-y border bg-white p-2 text-sm outline-none focus:border-indigo-400" placeholder="Detalii tehnice, apar și în oferta PDF" value={data.descriere_tehnica || ''} onChange={(e) => updateData({...data, descriere_tehnica: e.target.value})}/>
                </label>
                <div aria-label="Referință vizuală" tabIndex={0} className={`group relative flex min-h-[7rem] items-center justify-center rounded-xl border border-dashed bg-white p-2 ${dragActive ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300'}`} onDragOver={(e) => { e.preventDefault(); setDragActive(true); }} onDragLeave={() => setDragActive(false)} onDrop={(e) => { e.preventDefault(); setDragActive(false); if(e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); }}>
                    {data.imagine_referinta ? <>
                        <a href={data.imagine_referinta} target="_blank" rel="noreferrer" title="Deschide imaginea"><PreviewImage unoptimized width={1024} height={768} alt={`Referință vizuală ${numeArticol}`} src={data.imagine_referinta} className="h-auto max-h-24 w-auto rounded object-contain"/></a>
                        <button type="button" aria-label="Șterge imaginea" onClick={() => updateData({...data, imagine_referinta: null, fisier_nou: null})} className="absolute right-1.5 top-1.5 rounded bg-white p-1 text-red-600 opacity-0 shadow focus:opacity-100 group-hover:opacity-100"><Trash2 size={14}/></button>
                    </> : <label className="cursor-pointer text-center text-xs text-slate-500"><ImageIcon size={22} className="mx-auto mb-1 opacity-60"/><span className="block font-semibold text-slate-600">Referință vizuală</span>Trage, lipește sau alege<input type="file" accept="image/*" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }}/></label>}
                </div>
                <div data-tour="estimare-excel" className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
                    <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-600"><FileSpreadsheet size={14}/>Excel</p>
                    <div className="flex gap-1.5"><button type="button" onClick={downloadTemplate} className="flex flex-1 items-center justify-center gap-1 border border-slate-300 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"><Download size={14}/>Descarcă</button><label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"><Upload size={14}/>Încarcă<input type="file" onChange={uploadTemplate} accept=".xlsx" className="hidden"/></label></div>
                    <label className="mt-2 flex cursor-pointer items-center gap-1.5 text-slate-600"><input type="checkbox" checked={includeDataInTemplate} onChange={e => setIncludeDataInTemplate(e.target.checked)}/>Cu datele din tabel</label>
                    {comandaId && <Link prefetch={false} href={`/comenzi/${comandaId}/necesar`} className="mt-1.5 inline-block text-slate-500 hover:text-indigo-700 hover:underline">Necesarul din formularul vechi</Link>}
                </div>
            </div>

            <div data-tour="estimare-tabele"><TabeleConsum data={data} onChange={c => updateData({ ...data, ...c })} curs={data.curs_folosit} stocMateriale={stocMateriale} stocFormate={stocFormate} proceseDefinite={proceseDefinite} onMaterialAdded={onMaterialAdded}/></div>
            <div className="h-6"/>
        </div>
    );
}
