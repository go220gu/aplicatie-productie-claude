import ExcelJS from 'exceljs';
import { extraLocatiei, lucrarile, programul, type PozaCampanie } from '@/lib/campanii/teren';
import { STARI_CAMPANIE, type Locatie } from '@/lib/campanii/tipuri';
import { textLoc } from '@/lib/montaje';
import { numeJudet } from '../campanii/judete';
import { campurile, lucrarileCampaniei, planul, S, type Date1 } from '../campanii/date';
import { clipa, numeFisier, unice } from './nume';

export type PozaNumita = { p: PozaCampanie; cale: string };
export type Optiuni = { /** Fișierul merge la client: fără poze ascunse, echipe și câmpuri interne. */ client: boolean; probleme: boolean; observatii: boolean };
const FEL = { inainte: 'before', dupa: 'after', geo: 'geolocatie', problema: 'problema' } as const;
/** Fiecare poză, numită după locație și fel. În dosarul de lucru poartă ora, ca numele să nu se schimbe; în arhivă este numerotată. */
export function numestePoze(locatii: readonly Locatie[], poze: readonly PozaCampanie[], radacina: string, numerotate: boolean): PozaNumita[] {
  const loc = unice(), dosar = new Map(locatii.map(l => [l.id, loc(numeFisier(l.denumire, 60) || 'Locatie')])), fis = unice(), nr = new Map<string, number>();
  return poze.filter(p => p.foto && dosar.has(p.locatie)).map(p => { const d = dosar.get(p.locatie)!, k = `${p.locatie}:${p.faza}`, n = (nr.get(k) || 0) + 1; nr.set(k, n); return { p, cale: fis(`${radacina}/${d}/${d} - ${FEL[p.faza]} ${numerotate ? n : clipa(p.facuta_la || p.created)}`, '.jpg') }; });
}
const zi = (v: string) => { const d = new Date(v.replace(' ', 'T')); return v && !Number.isNaN(d.getTime()) ? `${d.toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${d.toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })}` : ''; };
const legatura = (text: string, cale: string) => ({ text, hyperlink: cale.split('/').map(x => x === '..' ? x : encodeURIComponent(x)).join('/') });
const STARE = { '': 'Urmează', lucru: 'În lucru', gata: 'Gata' } as const, GRUPE = [['inainte', 'Before'], ['dupa', 'After'], ['geo', 'Geolocație'], ['problema', 'Problemă']] as const, MAX_COLOANE = 10;
/** Un rând pentru fiecare locație, cu toate informațiile și legături către poze; foaia „Poze” le are pe toate. */
export async function excelCampanie(d: Date1, poze: readonly PozaNumita[], o: Optiuni, x: { firma: string; lipsa?: ReadonlySet<string>; inapoi?: string }) {
  const w = new ExcelJS.Workbook(), cat = lucrarileCampaniei(d.r), campuri = campurile(d.r).filter(c => !o.client || c.client), cand = programul(planul(d.r)), cale = (c: string) => `${x.inapoi || ''}${c}`, lipsa = (p: PozaNumita) => x.lipsa?.has(p.p.id), ale = new Map<string, PozaNumita[]>(); w.creator = x.firma || 'Craftelis';
  for (const p of poze) { const l = ale.get(p.p.locatie); if (l) l.push(p); else ale.set(p.p.locatie, [p]); }
  const grupe = GRUPE.map(([faza, nume]) => ({ faza, nume, n: Math.min(MAX_COLOANE, Math.max(0, ...[...ale.values()].map(l => l.filter(p => p.p.faza === faza).length))) })).filter(g => g.n), cu = (k: (l: Locatie) => unknown) => d.locatii.some(l => k(l)), semn = new Map(d.echipe.map(e => [e.id, [e.semn, e.nume || e.sef].filter(Boolean).join(' · ')]));
  const col: { nume: string; lat: number; v: (l: Locatie) => ExcelJS.CellValue }[] = [{ nume: 'Nr.', lat: 6, v: l => d.locatii.indexOf(l) + 1 }, ...campuri.map(c => ({ nume: c.nume, lat: 18, v: (l: Locatie) => l.extra[c.id] || '' })), { nume: 'Locația', lat: 32, v: l => l.denumire }, { nume: 'Adresa', lat: 44, v: l => l.adresa }];
  const pune = (da: boolean, nume: string, lat: number, v: (l: Locatie) => ExcelJS.CellValue) => { if (da) col.push({ nume, lat, v }); };
  pune(cu(l => l.judet), 'Județul', 16, l => numeJudet(l.judet)); pune(cu(l => l.precizie), 'Latitudine', 13, l => l.precizie ? l.lat : ''); pune(cu(l => l.precizie), 'Longitudine', 13, l => l.precizie ? l.lon : ''); pune(cu(l => l.contact), 'Contact', 22, l => l.contact); pune(cu(l => l.telefon), 'Telefon', 16, l => l.telefon); pune(!o.client && cu(l => l.note), 'Note', 32, l => l.note);
  pune(cand.size > 0, 'Planificat', 13, l => (cand.get(l.id)?.data || '').split('-').reverse().join('.')); pune(!o.client && cand.size > 0, 'Echipa', 22, l => semn.get(cand.get(l.id)?.echipa || '') || ''); pune(true, 'Starea', 12, l => STARE[l.stare]); pune(cu(l => l.inceput_la), 'Început', 18, l => zi(l.inceput_la)); pune(!o.client && cu(l => l.inceput_loc), 'Locul sosirii', 40, l => l.inceput_loc ? [l.inceput_loc.adresa, textLoc(l.inceput_loc)].filter(Boolean).join(' · ') : ''); pune(cu(l => l.terminat_la), 'Terminat', 18, l => zi(l.terminat_la)); pune(!o.client && cu(l => l.terminat_de), 'Terminat de', 20, l => l.terminat_de);
  for (const c of cat.filter(c => d.locatii.some(l => l.lucrari[c.id]))) col.push({ nume: `${c.text}${c.um ? ` (${c.um})` : ''}`, lat: 20, v: l => { const r = lucrarile(l, [c])[0]; return r ? r.gata ? r.cant : `${String(r.cant).replace('.', ',')}, nefăcut` : ''; } });
  pune(o.observatii && cu(l => l.observatii), 'Observații', 40, l => l.observatii); pune(poze.length > 0, 'Numărul de poze', 12, l => ale.get(l.id)?.length || 0);
  for (const g of grupe) for (let i = 0; i < g.n; i++) col.push({ nume: `${g.nume} ${i + 1}`, lat: 14, v: l => { const p = ale.get(l.id)?.filter(y => y.p.faza === g.faza)[i]; return !p ? '' : lipsa(p) ? 'lipsește' : legatura('Deschide', cale(p.cale)); } });
  const stil = (f: ExcelJS.Worksheet, rand: number, n: number) => { const r = f.getRow(rand); r.height = 30; for (let i = 1; i <= n; i++) { const c = r.getCell(i); c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } }; c.alignment = { vertical: 'middle', wrapText: true }; } f.autoFilter = { from: { row: rand, column: 1 }, to: { row: rand, column: n } }; }, albastru = (c: ExcelJS.Cell) => { if (c.value && typeof c.value === 'object' && 'hyperlink' in c.value) c.font = { color: { argb: 'FF4338CA' }, underline: true }; };
  const f = w.addWorksheet('Locații', { views: [{ state: 'frozen', ySplit: 4, xSplit: campuri.length + 2 }] }), gata = d.locatii.filter(l => l.stare === 'gata').length;
  f.getCell('A1').value = S(d.r.titlu); f.getCell('A1').font = { bold: true, size: 15 }; f.getCell('A2').value = [S(d.r.client), x.firma, `${gata} din ${d.locatii.length} locații gata`, ...(o.client ? [] : [STARI_CAMPANIE[S(d.r.stare) as keyof typeof STARI_CAMPANIE]?.nume])].filter(Boolean).join(' · '); f.getCell('A3').value = o.client ? 'Dezarhivează întâi tot dosarul; altfel legăturile către poze nu se deschid.' : 'Fișier scris de aplicație și înlocuit la fiecare schimbare. Pentru modificări proprii salvează-l cu alt nume.'; f.getCell('A3').font = { italic: true, color: { argb: 'FF64748B' } };
  f.getRow(4).values = col.map(c => c.nume); col.forEach((c, i) => { f.getColumn(i + 1).width = c.lat; }); stil(f, 4, col.length);
  for (const l of d.locatii) { const r = f.addRow(col.map(c => c.v(l))); r.alignment = { vertical: 'top', wrapText: true }; r.eachCell(albastru); }
  if (poze.length) {
    const g = w.addWorksheet('Poze', { views: [{ state: 'frozen', ySplit: 1 }] }), nume = new Map(d.locatii.map(l => [l.id, l])), cap = [...campuri.map(c => c.nume), 'Locația', 'Felul', 'Data', 'Adresa pozei', 'Latitudine', 'Longitudine', 'Notă', ...(o.client ? [] : ['Autor']), 'Poza'], late = [...campuri.map(() => 18), 32, 14, 18, 44, 13, 13, 36, ...(o.client ? [] : [20]), 60]; g.addRow(cap); late.forEach((n, i) => { g.getColumn(i + 1).width = n; }); stil(g, 1, cap.length);
    for (const p of poze) { const l = nume.get(p.p.locatie)!, ex = new Map(extraLocatiei(l, campuri).map(e => [e.nume, e.valoare])), r = g.addRow([...campuri.map(c => ex.get(c.nume) || ''), l.denumire, GRUPE.find(z => z[0] === p.p.faza)![1], zi(p.p.facuta_la || p.p.created), p.p.loc?.adresa || '', p.p.loc?.lat ?? '', p.p.loc?.lon ?? '', !o.client || o.observatii || p.p.faza === 'problema' ? p.p.nota : '', ...(o.client ? [] : [p.p.autor_nume]), lipsa(p) ? 'lipsește' : legatura(p.cale.split('/').pop()!, cale(p.cale))]); r.alignment = { vertical: 'top', wrapText: true }; r.eachCell(albastru); }
  }
  return Buffer.from(await w.xlsx.writeBuffer());
}
