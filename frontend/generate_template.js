const ExcelJS = require('exceljs');

const workbook = new ExcelJS.Workbook();
workbook.creator = 'Planner App';
workbook.created = new Date();

// --- 1. SHEET NOMENCLATOR (ASCUNS) ---
// Aici aplicatia va injecta datele live. Noi punem date demo pentru structura.
const sheetRef = workbook.addWorksheet('Nomenclator');
sheetRef.state = 'hidden'; // Il ascundem ca sa nu deranjeze userul

sheetRef.columns = [
    { header: 'Tip', key: 'tip', width: 15 },
    { header: 'Nume', key: 'nume', width: 40 },
    { header: 'Pret', key: 'pret', width: 15 },
    { header: 'Moneda', key: 'moneda', width: 10 },
    { header: 'Info', key: 'info', width: 20 },
];

// Adaugam cateva date dummy ca sa testam dropdown-urile
sheetRef.addRows([
    ['Material', 'Hartie Offset 80g', 0.5, 'RON', 'Stoc'],
    ['Material', 'DCL 300g', 1.2, 'EUR', 'Stoc'],
    ['Format', '70x100', 0, '-', 'Factor: 1'],
    ['Format', '50x70', 0, '-', 'Factor: 0.5'],
    ['Proces', 'Laminare Mata', 0.3, 'RON', 'mp'],
    ['Proces', 'Capsare', 0.1, 'RON', 'buc'],
]);

// --- 2. SHEET ESTIMARE (UI PRINCIPAL) ---
const sheet = workbook.addWorksheet('Estimare', {
    views: [{ showGridLines: false }] // Arata profi, fara grila peste tot
});

// Setam latimile coloanelor
sheet.columns = [
    { key: 'A', width: 5 },  // Nr
    { key: 'B', width: 40 }, // Denumire
    { key: 'C', width: 20 }, // Format / UM
    { key: 'D', width: 15 }, // Cantitate
    { key: 'E', width: 15 }, // Pret
    { key: 'F', width: 10 }, // Moneda
    { key: 'G', width: 20 }, // Total
];

// --- STILURI ---
const headerFont = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
const centerAlign = { vertical: 'middle', horizontal: 'center' };
const borderStyle = { top: {style:'thin'}, left: {style:'thin'}, bottom: {style:'thin'}, right: {style:'thin'} };

// Functie helper pentru a crea un tabel
const createTable = (startRow, title, colorHex, type) => {
    // Titlu Sectiune
    sheet.mergeCells(`A${startRow}:G${startRow}`);
    const titleCell = sheet.getCell(`A${startRow}`);
    titleCell.value = title.toUpperCase();
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colorHex } };
    titleCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    // Header Tabel
    const headerRowIdx = startRow + 1;
    const headers = ['Tip (Ascuns)', 'Denumire / Material', type === 'proces' ? 'UM' : 'Format', 'Cantitate', 'Preț Unitar', 'Moneda', 'TOTAL'];
    
    // Scriem headerele
    ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach((col, idx) => {
        const cell = sheet.getCell(`${col}${headerRowIdx}`);
        cell.value = headers[idx];
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } };
        cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF555555' } };
        cell.alignment = centerAlign;
        cell.border = borderStyle;
    });

    // Randuri (facem 20 de randuri goale pregatite)
    for (let i = 1; i <= 20; i++) {
        const r = headerRowIdx + i;
        
        // Coloana A (Tip) - O folosim pentru import dar o putem ascunde vizual sau lasa gri
        sheet.getCell(`A${r}`).value = type;
        sheet.getCell(`A${r}`).font = { color: { argb: 'FFCCCCCC' } };

        // Coloana B (Dropdown Nume)
        const cellName = sheet.getCell(`B${r}`);
        cellName.dataValidation = {
            type: 'list',
            allowBlank: true,
            formulae: ['=Nomenclator!$B$2:$B$100'] // Referinta catre lista din celalalt sheet
        };
        cellName.border = borderStyle;

        // Coloana C (Dropdown Format sau Text UM)
        const cellFmt = sheet.getCell(`C${r}`);
        if(type !== 'proces') {
             cellFmt.dataValidation = {
                type: 'list',
                allowBlank: true,
                formulae: ['=Nomenclator!$B$100:$B$200'] // Aici ar trebui range-ul de formate, o sa-l ajustam dinamic in app
            };
        }
        cellFmt.alignment = centerAlign;
        cellFmt.border = borderStyle;

        // Cantitate
        const cellQty = sheet.getCell(`D${r}`);
        cellQty.alignment = centerAlign;
        cellQty.border = borderStyle;

        // Pret
        const cellPrice = sheet.getCell(`E${r}`);
        cellPrice.numFmt = '0.00';
        cellPrice.border = borderStyle;

        // Moneda
        const cellCurrency = sheet.getCell(`F${r}`);
        cellCurrency.value = 'RON';
        cellCurrency.alignment = centerAlign;
        cellCurrency.dataValidation = { type: 'list', allowBlank: false, formulae: ['"RON,EUR"'] };
        cellCurrency.border = borderStyle;

        // TOTAL (Formula)
        const cellTotal = sheet.getCell(`G${r}`);
        cellTotal.value = { formula: `D${r}*E${r}` }; // Formula Excel: Cantitate * Pret
        cellTotal.numFmt = '0.00';
        cellTotal.font = { bold: true };
        cellTotal.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
        cellTotal.border = borderStyle;
    }

    return headerRowIdx + 21; // Returnam randul de unde continuam
};

// --- DESENAM UI ---

// 1. Header General
sheet.mergeCells('B2:G3');
const titleMain = sheet.getCell('B2');
titleMain.value = 'FIȘĂ ESTIMARE COSTURI';
titleMain.alignment = { vertical: 'middle', horizontal: 'center' };
titleMain.font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FF334155' } };

// 2. Tabele
let currentRow = 5;
currentRow = createTable(currentRow, '1. MATERIALE (Materie Primă)', 'FF2563EB', 'material'); // Albastru
currentRow += 2;
currentRow = createTable(currentRow, '2. PROCESE TEHNOLOGICE', 'FFF97316', 'proces'); // Portocaliu
currentRow += 2;
currentRow = createTable(currentRow, '3. AMBALARE & LOGISTICĂ', 'FF475569', 'ambalare'); // Slate

// 3. Instructiuni
sheet.mergeCells(`B${currentRow}:G${currentRow+4}`);
const note = sheet.getCell(`B${currentRow}`);
note.value = "INSTRUCȚIUNI:\n1. Selectați denumirea din listă (sau scrieți manual).\n2. Pentru materiale, selectați formatul.\n3. Prețurile se completează automat dacă există în nomenclator.\n4. Salvați fișierul și încărcați-l înapoi în aplicație.";
note.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
note.font = { italic: true, color: { argb: 'FF666666' } };
note.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } }; // Galbui
note.border = { top: {style:'dashed'}, bottom: {style:'dashed'}, left: {style:'dashed'}, right: {style:'dashed'} };


// --- SALVARE ---
workbook.xlsx.writeFile('public/template_estimari.xlsx')
    .then(() => {
        console.log("✅ Fisierul 'template_estimari.xlsx' a fost generat cu succes in folderul /public !");
    })
    .catch((err) => {
        console.error("Eroare:", err);
    });