import { jsPDF } from './limba/jspdf';
import { BOX_MODELS, boxLayout, contourPath, transformBoxPoint, type BoxDieline, type Point, type SheetSettings } from './boxDieline';

export function boxExportScene(box: BoxDieline, sheet?: SheetSettings) {
  const layout = sheet ? boxLayout(box, sheet) : null;
  if (layout && (!layout.count || layout.count > 1000)) throw new Error(layout.count ? 'Maximum 1000 de exemplare pe coală.' : 'Modelul nu încape pe coala aleasă.');
  const placements = layout?.positions ?? [{ x: 10, y: 10 }];
  const move = (p: Point, at: Point) => transformBoxPoint(p, box, at.x, at.y, layout?.rotated ?? false);
  return {
    width: sheet?.width ?? box.width + 20, height: sheet?.height ?? box.height + 20,
    segments: placements.flatMap(at => box.segments.map(s => ({ ...s, a: move(s.a, at), b: move(s.b, at) }))),
    contours: placements.flatMap(at => box.contours.map(c => c.map(p => move(p, at)))),
  };
}
export function boxSvg(box: BoxDieline, sheet?: SheetSettings) {
  const scene = boxExportScene(box, sheet);
  const cut = scene.contours.map(c => `<path d="${contourPath(c)}"/>`).join('\n');
  const fold = scene.segments.filter(s => s.kind === 'fold').map(s => `<path d="M${s.a.x} ${s.a.y} L${s.b.x} ${s.b.y}"/>`).join('\n');
  // SVG uses RGB for portable display; production CMYK channels are native in PDF.
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}mm" height="${scene.height}mm" viewBox="0 0 ${scene.width} ${scene.height}"><title>${BOX_MODELS.find(m => m.id === box.model)!.name}</title><g id="CUT" data-cmyk="0 100 100 0" fill="none" stroke="#ff0000" stroke-width="0.15">${cut}</g><g id="CREASE" data-cmyk="100 0 100 0" fill="none" stroke="#00ff00" stroke-width="0.15">${fold}</g></svg>`;
}
export function boxDxf(box: BoxDieline, sheet?: SheetSettings) {
  const scene = boxExportScene(box, sheet);
  const pairs: (string | number)[] = [0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$INSUNITS',70,4,0,'ENDSEC',0,'SECTION',2,'TABLES',0,'TABLE',2,'LAYER',70,2];
  for (const [name, color] of [['CUT',1],['CREASE',3]]) pairs.push(0,'LAYER',2,name,70,0,62,color,6,'CONTINUOUS');
  pairs.push(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
  for (const s of scene.segments) pairs.push(0,'LINE',8,s.kind === 'cut' ? 'CUT' : 'CREASE',10,s.a.x,20,scene.height-s.a.y,30,0,11,s.b.x,21,scene.height-s.b.y,31,0);
  pairs.push(0,'ENDSEC',0,'EOF');
  return pairs.join('\r\n') + '\r\n';
}
export function makeBoxPdf(box: BoxDieline, sheet?: SheetSettings) {
  const scene = boxExportScene(box, sheet);
  if (Math.max(scene.width, scene.height) > 5000) throw new Error('Pagina depășește limita PDF de 5000 mm. Exportă SVG sau DXF.');
  const doc = new jsPDF({ unit: 'mm', format: [scene.width, scene.height], orientation: scene.width > scene.height ? 'landscape' : 'portrait', compress: true, precision: 6 });
  doc.setProperties({ title: `Box ${box.model} ${box.dimensions.L}x${box.dimensions.W}x${box.dimensions.H} mm`, subject: '1:1 mm; CUT CMYK 0/100/100/0; CREASE CMYK 100/0/100/0; solid lines' });
  for (const kind of ['cut','fold'] as const) {
    if (kind === 'cut') doc.setDrawColor(0,1,1,0); else doc.setDrawColor(1,0,1,0);
    // jsPDF CMYK channels use 0..1 (equivalent to the requested percentages).
    doc.setLineWidth(.15); doc.setLineDashPattern([], 0);
    for (const s of scene.segments) if (s.kind === kind) doc.line(s.a.x,s.a.y,s.b.x,s.b.y);
  }
  return doc;
}
