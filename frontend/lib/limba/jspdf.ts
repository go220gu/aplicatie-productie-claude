// jsPDF cu textele trecute prin dicționar: în engleză, documentele descărcate din aplicație ies în engleză.
import { jsPDF } from 'jspdf';
import { inEngleza, trPdf } from './motor';
const STANDARD = new Set(['helvetica', 'times', 'courier']);
type Text = string | string[];
(jsPDF.API as unknown as { events: [string, (this: jsPDF) => void][] }).events.push(['initialized', function (this: jsPDF) {
  const doc = this as unknown as Record<'text' | 'splitTextToSize' | 'getTextWidth', (t: Text, ...r: unknown[]) => unknown> & jsPDF;
  // Fonturile standard din PDF nu au ghilimele tipografice.
  const unu = (x: string) => { const r = trPdf(x); return r !== x && STANDARD.has(this.getFont().fontName.toLowerCase()) ? r.replace(/[’‘]/g, "'").replace(/[“”„]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...') : r; };
  const tot = (t: Text): Text => !inEngleza() ? t : typeof t === 'string' ? unu(t) : Array.isArray(t) ? t.map(x => typeof x === 'string' ? unu(x) : x) : t;
  for (const k of ['text', 'splitTextToSize', 'getTextWidth'] as const) { const vechi = doc[k]; if (typeof vechi === 'function') (doc as unknown as Record<string, unknown>)[k] = function (this: unknown, t: Text, ...r: unknown[]) { return (vechi as (...a: unknown[]) => unknown).call(this, tot(t), ...r); }; }
}]);
export { jsPDF };
export default jsPDF;
