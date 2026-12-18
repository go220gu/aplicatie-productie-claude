import { catalogName, formatsFor, parseSheetSize, rectangleLayout, rowFromCatalog, newQuickRow, type QuoteCatalog, type QuickDraft, type RectangleLayout } from './quickQuotes';

/** A narrow, verifiable take-off for an unambiguous equal-sided cube request. */
export function cubeTakeoff(text: string): { count: number | null; side: number; faces: number } | null {
  const normalized = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (!/\bcub(?:uri|ul|uri?le)?\b/.test(normalized)) return null;
  const dimensions = [...normalized.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:x|×|\*)\s*(\d+(?:[.,]\d+)?)\s*(?:x|×|\*)\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)?/g)];
  if (!dimensions.length) return null;
  const values = dimensions.map(match => {
    const numbers = match.slice(1, 4).map(value => Number(value.replace(',', '.'))), scale = match[4] === 'cm' ? 10 : match[4] === 'm' ? 1000 : 1;
    if (!match[4] && numbers.some(value => value < 100)) return null;
    return numbers.every(value => value === numbers[0] && value > 0) ? numbers[0] * scale : null;
  });
  if (values.some(value => value === null) || new Set(values).size !== 1 || values[0]! > 100000) return null;
  const quantities = [...normalized.matchAll(/\b(\d+)\s*(?:buc(?:ati)?\s*(?:de\s*)?)?cub(?:uri)?\b/g)].map(match => Number(match[1]));
  if (new Set(quantities).size > 1) return null;
  let faces = 6;
  if (/fara\s+capac|fara\s+partea\s+de\s+sus|deschis\s+sus/.test(normalized)) faces--;
  if (/fara\s+fund|fara\s+baza|fara\s+partea\s+de\s+jos/.test(normalized)) faces--;
  return { count: quantities[0] || null, side: values[0]!, faces };
}

export function correctCubeProposal(proposal: Record<string, unknown>, prompt: unknown, previous: QuickDraft, catalog: QuoteCatalog, options: { ignoreWarehouse: boolean; reselectFormats: boolean; marginPercent: number; customRules?: string[] }): Record<string, unknown> {
  if (!Array.isArray(proposal.items) || proposal.items.length !== 1) return proposal;
  const item = proposal.items[0]; if (!item || !Array.isArray(item.rows)) return proposal;
  const customContext = (options.customRules || []).join('\n');
  let construction = cubeTakeoff([typeof prompt === 'string' ? prompt : '', customContext].join('\n'));
  if (!construction && previous.items.length === 1) construction = cubeTakeoff([previous.items[0].name, previous.items[0].description, previous.description, customContext].join(' '));
  if (!construction) return proposal;
  const pieces = item.rows.map((row: Record<string, unknown>, index: number) => ({ row, index })).filter(({ row }: { row: Record<string, unknown> }) => row.kind === 'materiale' && /pvc expandat|forex/.test(catalogName(String(row.name || catalog.materials.find(material => material.id === row.catalogId)?.nume || ''))));
  if (pieces.length !== 1) return proposal;
  const { row, index } = pieces[0], count = construction.count || Number(item.quantity);
  if (!Number.isSafeInteger(count) || count <= 0) return proposal;
  const oldItem = previous.items.find(old => old.id === item.id) || previous.items.find(old => catalogName(old.name) === catalogName(item.name || ''));
  const oldRow = oldItem?.rows.find(old => old.id === row.id);
  const material = catalog.materials.find(material => material.id === row.catalogId) || catalog.materials.find(material => catalogName(material.nume) === catalogName(String(row.name || '')));
  const rawLayout = row.layout && typeof row.layout === 'object' ? row.layout as Record<string, unknown> : {};
  const layout = { width: construction.side, height: construction.side, margin: typeof rawLayout.margin === 'number' && Number.isFinite(rawLayout.margin) ? Math.max(0, rawLayout.margin) : oldRow?.layout?.margin || 0, gap: typeof rawLayout.gap === 'number' && Number.isFinite(rawLayout.gap) ? Math.max(0, rawLayout.gap) : oldRow?.layout?.gap || 0, rotate: oldRow?.layout?.rotate ?? rawLayout.rotate === true, piecesPerProduct: construction.faces };
  let corrected = { ...row }, chosen: { id: string; layout: RectangleLayout; area: number; cost: number | null; currency: string } | undefined;
  if (material && !options.ignoreWarehouse) {
    const locked = oldRow?.manualFields?.includes('source') && !options.reselectFormats;
    const candidates = formatsFor(material, catalog.formats).filter(format => !locked || format.id === oldRow?.formatId).flatMap(format => {
      const size = parseSheetSize(format.nume); if (!size) return [];
      try {
        const geometry = { ...layout, ...size }, fit = rectangleLayout(geometry, count);
        const sheets = Math.ceil(Math.ceil(fit.totalPieces * (1 + options.marginPercent / 100) - 1e-10) / fit.perSheet);
        const resolved = rowFromCatalog({ ...newQuickRow('materiale'), catalogId: material.id, formatId: format.id }, catalog);
        return [{ id: format.id, layout: geometry, area: sheets * size.sheetWidth * size.sheetHeight, cost: resolved.price === null ? null : resolved.price * sheets, currency: resolved.currency }];
      } catch { return []; }
    });
    const comparable = candidates.length > 0 && candidates.every(candidate => candidate.cost !== null && candidate.currency === candidates[0].currency);
    candidates.sort((a, b) => (comparable ? a.cost! - b.cost! : a.area - b.area) || a.area - b.area);
    chosen = candidates[0];
    if (chosen) corrected = { ...row, catalogId: material.id, formatId: chosen.id, quantity: rectangleLayout(chosen.layout, count).sheets, layout: chosen.layout, unit: 'buc' };
  }
  const area = count * construction.faces * construction.side ** 2 / 1e6;
  if (!chosen && (options.ignoreWarehouse || !material || /^(mp|m²|m2)$/i.test(material.unitate_masura || ''))) corrected = { ...row, formatId: null, layout: null, unit: 'mp', quantity: area };
  const assumption = `Calcul verificat pentru cuburi: ${count} produse × ${construction.faces} fețe nominale de ${construction.side} × ${construction.side} mm = ${count * construction.faces} piese, ${area} mp net. Îmbinările și compensarea grosimii nu sunt dimensionate; confirmă fețele închise/deschise și rezerva tehnologică.`;
  return { ...proposal, items: [{ ...item, quantity: count, rows: item.rows.map((existing: unknown, i: number) => i === index ? corrected : existing) }], assumptions: [...new Set([...(Array.isArray(proposal.assumptions) ? proposal.assumptions : []), assumption])].slice(-30), reply: `${assumption}${chosen ? ` Încadrare netă: ${rectangleLayout(chosen.layout, count).sheets} coli pentru întregul lot, înainte de rezerva pe piese.` : ''} Verifică și celelalte consumuri și ipoteze din estimare.${customContext ? `\n\nRăspunsul AI privind regulile personalizate (cantitatea finală corectată este cea din tabel):\n${String(proposal.reply || '').slice(0, 6000)}` : ''}` };
}
