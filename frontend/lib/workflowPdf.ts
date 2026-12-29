import jsPDF from './limba/jspdf';
import autoTable from './limba/autotable';
import type { WorkflowMachine, WorkflowNode, WorkflowNodeView, WorkflowRegion } from './workflows';
import { workflowDummyColor, workflowDummyLabel, workflowRequiresScheduling, workflowNodeOptions } from './workflows';

type Input = { title: string; orderNumber?: string; client?: string; nodes: WorkflowNode[]; regions?: WorkflowRegion[]; images?: Record<string, string>; machines: WorkflowMachine[]; runtime: WorkflowNodeView[]; draft?: boolean };
const text = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[șş]/g, 's').replace(/[țţ]/g, 't').replace(/[ȘŞ]/g, 'S').replace(/[ȚŢ]/g, 'T');
const color = (hex: string): [number, number, number] => /^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number] : [99, 102, 241];
const status = (node?: WorkflowNodeView) => node?.kind === 'dummy' ? `DUMMY - ${text(workflowDummyLabel(node.dummyState))}` : !node ? 'Neprogramat' : node.missing ? 'De verificat' : !node.scheduled && !node.manualProgress ? (workflowRequiresScheduling(node) ? 'Neprogramat' : 'Fara programare') : node.problem ? 'Problema' : node.status === 'finished' ? 'Terminat' : node.status === 'running' ? 'In lucru' : node.status === 'paused' ? 'Pauza' : 'Planificat';

/** Vector overview followed by readable, complete operation details, independent of viewport zoom/pan. */
export function buildWorkflowPdf({ title, orderNumber, client, nodes, regions = [], images = {}, machines, runtime, draft = false }: Input) {
  if (!nodes.length && !regions.length) throw new Error('Adaugă cel puțin o operație sau o zonă înainte de export.');
  if (regions.some(region => region.imageId && !images[region.imageId])) throw new Error('Asteapta incarcarea tuturor imaginilor inainte de exportul PDF.');
  // Measure cards first, then fit the complete diagram into a standard print sheet.
  const measure = new jsPDF({ unit: 'mm' }), cardWidth = 64, padding = 5;
  const wrapped = (value: string, font: number, bold: boolean, limit: number) => {
    measure.setFont('helvetica', bold ? 'bold' : 'normal'); measure.setFontSize(font);
    const lines: string[] = measure.splitTextToSize(text(value), cardWidth - padding * 2);
    const result = lines.slice(0, limit);
    if (lines.length > limit) result[result.length - 1] = result[result.length - 1].replace(/.{0,3}$/, '...');
    return result;
  };
  const cards = nodes.map((node, index) => {
    const machine = machines.find(item => item.id === node.machineId), liveRecord = runtime.find(item => item.id === node.id), live = liveRecord ? { ...liveRecord, ...workflowNodeOptions(node) } : undefined;
    const name = node.kind === 'dummy' ? 'DUMMY' : machine?.name || 'Departament indisponibil';
    const heading = wrapped(`${index + 1}. ${name}`, 12, true, 2);
    const label = node.label.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase() ? [] : wrapped(node.label, 11, true, 2);
    const instructions = node.instructions.trim() ? wrapped(node.instructions, 11, false, 5) : [];
    const height = Math.max(44, padding * 2 + heading.length * 5.2 + (label.length ? 2 + label.length * 4.7 : 0) + (instructions.length ? 3 + instructions.length * 4.7 : 0) + 3 + 4.2);
    return { node, live, ink: color(node.kind === 'dummy' ? workflowDummyColor(node.dummyState) : machine?.color || '#6366f1'), heading, label, instructions, height };
  });
  const scaleX = cardWidth / 220, scaleY = Math.max(scaleX, ...cards.map(card => card.height / 126));
  const raw = cards.map(card => ({ ...card, x: card.node.x * scaleX, y: card.node.y * scaleY }));
  const rawRegions = regions.map(region => ({ ...region, x: region.x * scaleX, y: region.y * scaleY, width: region.width * scaleX, height: region.height * scaleY }));
  // Compress only empty bands. Card order, overlaps and parallel branches stay intact.
  const compactAxis = (axis: 'x' | 'y') => {
    const intervals = [...raw.map(card => ({ start: card[axis], end: card[axis] + (axis === 'x' ? cardWidth : card.height) })), ...rawRegions.map(region => ({ start: region[axis], end: region[axis] + (axis === 'x' ? region.width : region.height) }))].sort((a, b) => a.start - b.start);
    const gaps: { end: number; removed: number }[] = [];
    let end = intervals[0].end;
    for (const interval of intervals.slice(1)) { if (interval.start > end + 12) gaps.push({ end: interval.start, removed: interval.start - end - 12 }); end = Math.max(end, interval.end); }
    return (value: number) => value - gaps.filter(gap => gap.end <= value).reduce((sum, gap) => sum + gap.removed, 0);
  };
  const compactX = compactAxis('x'), compactY = compactAxis('y');
  const positioned = raw.map(card => ({ ...card, x: compactX(card.x), y: compactY(card.y) }));
  const backgroundRegions = rawRegions.map(region => ({ ...region, x: compactX(region.x), y: compactY(region.y) }));
  const edges = positioned.flatMap(to => to.node.incoming.flatMap(id => {
    const from = positioned.find(card => card.node.id === id); if (!from) return [];
    const sx = from.x + cardWidth, sy = from.y + from.height / 2, tx = to.x, ty = to.y + to.height / 2, curve = Math.max(16, Math.abs(tx - sx) / 2);
    return [{ sx, sy, tx, ty, c1: sx + curve, c2: tx - curve }];
  }));
  const minX = Math.min(...positioned.map(card => card.x), ...backgroundRegions.map(region => region.x), ...edges.map(edge => edge.c2)) - 2;
  const minY = Math.min(...positioned.map(card => card.y), ...backgroundRegions.map(region => region.y)) - 2;
  const maxX = Math.max(...positioned.map(card => card.x + cardWidth), ...backgroundRegions.map(region => region.x + region.width), ...edges.map(edge => edge.c1)) + 3;
  const maxY = Math.max(...positioned.map(card => card.y + card.height), ...backgroundRegions.map(region => region.y + region.height)) + 3;
  const graphWidth = maxX - minX, graphHeight = maxY - minY;
  const pageWidth = 420, pageHeight = 297, margin = 7;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
  doc.setProperties({ title: text(`Workflow - ${title}`) });
  doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(30, 41, 59);
  const identity = ['Workflow', orderNumber?.trim() ? `#${orderNumber.trim()}` : '', client?.trim(), title].filter(Boolean).join(' | ');
  const heading: string[] = doc.splitTextToSize(text(identity), pageWidth - margin * 2);
  const headerLines = heading.slice(0, 3); if (heading.length > 3) headerLines[2] = headerLines[2].replace(/.{0,3}$/, '...');
  doc.text(headerLines, pageWidth / 2, 11, { align: 'center' });
  const metaY = 11 + headerLines.length * 5.3;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(100); doc.text(`${draft ? 'DRAFT - modificari nesalvate | ' : ''}${nodes.length} cartonase`, pageWidth / 2, metaY, { align: 'center' });
  const graphTop = metaY + 5, availableWidth = pageWidth - margin * 2, availableHeight = pageHeight - graphTop - 11;
  const fit = Math.min(availableWidth / graphWidth, availableHeight / graphHeight);
  const size = (value: number) => value * fit;
  const left = margin + (availableWidth - size(graphWidth)) / 2, top = graphTop + (availableHeight - size(graphHeight)) / 2;
  const x = (value: number) => left + size(value - minX), y = (value: number) => top + size(value - minY);
  for (const region of [...backgroundRegions].sort((a, b) => b.width * b.height - a.width * a.height)) {
    if (region.imageId) {
      const data = images[region.imageId], properties = (doc as unknown as { getImageProperties: (data: string) => { width: number; height: number } }).getImageProperties(data), availableWidth = size(region.width), availableHeight = size(region.height), imageScale = Math.min(availableWidth / properties.width, availableHeight / properties.height), width = properties.width * imageScale, height = properties.height * imageScale;
      doc.addImage(data, data.startsWith('data:image/png') ? 'PNG' : 'JPEG', x(region.x) + (availableWidth - width) / 2, y(region.y) + (availableHeight - height) / 2, width, height);
    } else {
      const ink = color(region.color), tint = ink.map(channel => Math.round(channel * 0.12 + 255 * 0.88)) as [number, number, number];
      doc.setFillColor(...tint); doc.setDrawColor(...ink); doc.setLineWidth(Math.max(0.3, size(0.4))); doc.roundedRect(x(region.x), y(region.y), size(region.width), size(region.height), size(2), size(2), 'FD');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(size(11)); doc.setTextColor(30, 41, 59);
      doc.text(doc.splitTextToSize(text(region.title), size(Math.max(20, region.width - 12))).slice(0, 2), x(region.x + region.width / 2), y(region.y) + size(6), { align: 'center' });
    }
  }
  doc.setDrawColor(129, 140, 248); doc.setFillColor(99, 102, 241); doc.setLineWidth(Math.max(0.25, size(0.45)));
  for (const edge of edges) {
    doc.lines([[size(edge.c1 - edge.sx), 0, size(edge.c2 - edge.sx), size(edge.ty - edge.sy), size(edge.tx - edge.sx), size(edge.ty - edge.sy)]], x(edge.sx), y(edge.sy), [1, 1], 'S', false);
    doc.triangle(x(edge.tx), y(edge.ty), x(edge.tx) - size(2.5), y(edge.ty) - size(1.25), x(edge.tx) - size(2.5), y(edge.ty) + size(1.25), 'F');
  }
  for (const card of positioned) {
    const px = x(card.x), py = y(card.y);
    doc.setFillColor(231, 235, 242); doc.roundedRect(px + size(1.2), py + size(1.4), size(cardWidth), size(card.height), size(3), size(3), 'F');
    doc.setFillColor(244, 246, 250); doc.roundedRect(px + size(0.5), py + size(0.6), size(cardWidth), size(card.height), size(3), size(3), 'F');
    doc.setLineWidth(Math.max(0.5, size(0.75))); doc.setDrawColor(...card.ink); doc.setFillColor(255, 255, 255); doc.roundedRect(px, py, size(cardWidth), size(card.height), size(3), size(3), 'FD');
    let baseline = py + size(padding + 4.2);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(size(12)); doc.setTextColor(30, 41, 59); doc.text(card.heading, px + size(padding), baseline);
    baseline += size(card.heading.length * 5.2);
    if (card.label.length) { baseline += size(2); doc.setFontSize(size(11)); doc.text(card.label, px + size(padding), baseline); baseline += size(card.label.length * 4.7); }
    if (card.instructions.length) { baseline += size(3); doc.setFont('helvetica', 'normal'); doc.setFontSize(size(11)); doc.setTextColor(51, 65, 85); doc.text(card.instructions, px + size(padding), baseline); }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(size(10)); doc.setTextColor(100);
    doc.text(`${card.node.kind === 'dummy' ? `DUMMY - ${text(workflowDummyLabel(card.node.dummyState))}` : (card.live ? status(card.live) : workflowRequiresScheduling(card.node) ? 'Neprogramat' : 'Fara programare')}${card.live && (card.live.scheduled || card.live.manualProgress) ? ` - ${card.live.progress}%` : ''}`, px + size(padding), py + size(card.height - padding));
  }
  doc.addPage('a4', 'portrait'); doc.setFont('helvetica', 'bold'); doc.setTextColor(30); doc.setFontSize(14); doc.text('Operatii si instructiuni', 14, 18);
  autoTable(doc, {
    startY: 24, margin: { top: 14, bottom: 18, left: 14, right: 14 }, head: [['Nr.', 'Departament / operatie', 'Instructiuni / etape anterioare', 'Programare / stare']],
    body: nodes.map((node, index) => {
      const machine = machines.find(item => item.id === node.machineId), liveRecord = runtime.find(item => item.id === node.id), live = liveRecord ? { ...liveRecord, ...workflowNodeOptions(node) } : undefined;
      const parents = node.incoming.map(id => { const previous = nodes.findIndex(item => item.id === id); return previous >= 0 ? `${previous + 1}. ${nodes[previous].label}` : 'Etapa disparuta - de verificat'; });
      return [String(index + 1), text([node.kind === 'dummy' ? 'DUMMY' : machine?.name || 'Departament indisponibil', node.label].join('\n')), text([node.instructions || 'Fara instructiuni.', parents.length ? `Asteapta: ${parents.join('; ')}` : 'Fara etape anterioare.'].join('\n\n')), text([node.kind === 'dummy' ? `DUMMY - ${text(workflowDummyLabel(node.dummyState))}` : status(live), live?.scheduled ? `${live.start} - ${live.end}\n${live.progress}%` : ''].filter(Boolean).join('\n'))];
    }),
    styles: { fontSize: 10, cellPadding: 3, overflow: 'linebreak', valign: 'top' }, headStyles: { fillColor: [67, 56, 202] }, columnStyles: { 0: { cellWidth: 10 }, 1: { cellWidth: 40 }, 2: { cellWidth: 94 }, 3: { cellWidth: 38 } },
  });
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) { doc.setPage(page); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(100); doc.text(`${draft ? 'DRAFT | ' : ''}${page} / ${pages}`, doc.internal.pageSize.getWidth() - 14, doc.internal.pageSize.getHeight() - 8, { align: 'right' }); }
  return doc;
}
export function exportWorkflowPdf(input: Input) {
  const doc = buildWorkflowPdf(input), filename = text(input.title).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 100) || 'Lucrare';
  doc.save(`Workflow_${filename}${input.draft ? '_draft' : ''}.pdf`);
  return doc;
}
