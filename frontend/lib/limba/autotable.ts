// Tabelele din PDF: textele se traduc înainte de așezare, ca lățimile coloanelor să fie cele potrivite.
import autoTable, { type UserOptions } from 'jspdf-autotable';
import type { jsPDF } from 'jspdf';
import { inEngleza, trPdf } from './motor';
export type { RowInput } from 'jspdf-autotable';
const celula = (x: unknown): unknown => typeof x === 'string' ? trPdf(x) : Array.isArray(x) ? x.map(celula) : x && typeof x === 'object' && 'content' in x ? { ...x, content: celula((x as { content: unknown }).content) } : x;
const randuri = (l: unknown) => Array.isArray(l) ? l.map(r => Array.isArray(r) ? r.map(celula) : r && typeof r === 'object' && !('content' in r) ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, k === '_element' ? v : celula(v)])) : celula(r)) : l;
export default function tabel(doc: jsPDF, o: UserOptions) { return autoTable(doc, inEngleza() ? { ...o, head: randuri(o.head), body: randuri(o.body), foot: randuri(o.foot) } as UserOptions : o); }
