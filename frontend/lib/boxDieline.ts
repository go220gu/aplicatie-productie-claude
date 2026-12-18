/**
 * Original parametric constructions. Structural reference for shipping families:
 * https://www.fefco.org/technical-information/fefco-code
 * These are material-dependent workshop patterns, not certified FEFCO tooling.
 * All coordinates, clearances and stock calipers are millimetres.
 */
export type BoxKind = 'mailer_lock' | 'mailer_glue' | 'tray_lid' | 'rsc' | 'overlap' | 'hsc' | 'tray_glue' | 'tray_lock' | 'straight_tuck' | 'reverse_tuck' | 'sleeve' | 'drawer' | 'cross_wrap';
export const BOX_MODELS: { id: BoxKind; name: string; description: string; assembly: string; family: string }[] = [
  { id: 'mailer_lock', name: 'Mailer · pereți dubli', description: 'Capac rabatabil, laterale dublate și urechi de blocare în bază.', assembly: 'Ridică pereții, capturează clapetele de colț sub lateralele duble și introdu urechile în fante. Închide capacul.', family: 'Familia cutiilor pliate · tip mailer' },
  { id: 'mailer_glue', name: 'Mailer · Light lipit', description: 'Capac rabatabil și pereți simpli, cu colțuri lipite.', assembly: 'Lipește cele patru clapete de colț pe interiorul lateralelor. Îndoaie aripioarele capacului și introdu clapeta frontală.', family: 'Cutie cu capac integrat' },
  { id: 'tray_lid', name: 'Corp + capac detașat', description: 'Corp cu patru clapete de rigidizare și capac separat, cu joc reglabil.', assembly: 'Lipește colțurile corpului. Pliază cele patru clapete superioare la 90° spre interior, pe câte un singur big. Montează capacul separat; acesta este mărit pentru a trece peste corp.', family: 'Familia cutiilor telescopice' },
  { id: 'rsc', name: 'Transport · clapete normale', description: 'Clapetele exterioare se întâlnesc la mijloc; închidere cu bandă.', assembly: 'Lipește îmbinarea laterală. Pliază întâi clapetele mici, apoi cele mari. Aplică bandă sus și jos.', family: 'Referință structurală FEFCO 0201' },
  { id: 'overlap', name: 'Transport · suprapunere totală', description: 'Clapete exterioare care acoperă întreaga deschidere.', assembly: 'Lipește îmbinarea laterală, închide clapetele mici și suprapune cele două clapete mari. Fixează cu bandă.', family: 'Referință structurală FEFCO 0203' },
  { id: 'hsc', name: 'Transport · fără capac', description: 'Corp deschis sus, cu fund din patru clapete.', assembly: 'Lipește îmbinarea laterală și fixează fundul cu bandă. Partea superioară rămâne deschisă.', family: 'Referință structurală FEFCO 0200' },
  { id: 'tray_glue', name: 'Tavă · colțuri lipite', description: 'Tavă deschisă dintr-o singură piesă, cu patru clapete de lipire.', assembly: 'Ridică pereții și lipește clapetele de colț pe interiorul lateralelor.', family: 'Tavă simplă' },
  { id: 'tray_lock', name: 'Tavă · laterale autoblocante', description: 'Tavă deschisă cu pereți laterali dubli și fante de blocare.', assembly: 'Pliază clapetele de colț în interior, rulează lateralele duble peste ele și fixează urechile în fante.', family: 'Tavă cu blocare mecanică' },
  { id: 'straight_tuck', name: 'Carton · clapete aliniate', description: 'Închiderile de sus și jos pornesc din aceeași față.', assembly: 'Lipește cusătura laterală. Închide aripioarele mici și introdu clapetele mari la ambele capete.', family: 'Straight tuck end' },
  { id: 'reverse_tuck', name: 'Carton · clapete opuse', description: 'Închiderea superioară și cea inferioară pornesc din fețe opuse.', assembly: 'Lipește cusătura laterală. Închide aripioarele mici, apoi clapetele mari, pe fețele opuse.', family: 'Reverse tuck end' },
  { id: 'sleeve', name: 'Manșon deschis', description: 'Tunel dreptunghiular, deschis la ambele capete pe direcția L.', assembly: 'Pliază cele patru panouri și lipește clapeta îngustă. Capetele rămân deschise.', family: 'Manșon / sleeve' },
  { id: 'drawer', name: 'Sertar + manșon', description: 'Tavă interioară care culisează într-un manșon dimensionat cu joc.', assembly: 'Lipește colțurile tăvii și cusătura manșonului. Introdu tava pe direcția L.', family: 'Cutie glisantă · două piese' },
  { id: 'cross_wrap', name: 'Ambalaj în cruce', description: 'Patru brațe care învelesc produsul; potrivit pentru produse plate.', assembly: 'Ridică cele patru laturi, suprapune aripile și fixează exteriorul cu bandă sau adeziv.', family: 'Folder / ambalaj pentru produse plate' },
];
export type BoxDimensions = { L: number; W: number; H: number; T: number; glue: number; tuck: number; angle: number; clearance: number; lidDepth: number };
export const DEFAULT_BOX_DIMENSIONS: BoxDimensions = { L: 300, W: 200, H: 50, T: 3, glue: 20, tuck: 25, angle: 12, clearance: 1, lidDepth: 25 };
export type BoxOptions = { mailerReinforced: boolean; mailerLipDepth: number; mailerLipAngle: number; lidGlueTabs: boolean };
export const DEFAULT_BOX_OPTIONS: BoxOptions = { mailerReinforced: false, mailerLipDepth: 25, mailerLipAngle: 45, lidGlueTabs: true };
export type Point = { x: number; y: number };
export type Segment = { a: Point; b: Point; kind: 'cut' | 'fold' };
export type BoxPiece = { name: string; segments: Segment[]; contours: Point[][]; width: number; height: number; x: number; y: number };
export type BoxDieline = { model: BoxKind; dimensions: BoxDimensions; pieces: BoxPiece[]; segments: Segment[]; contours: Point[][]; width: number; height: number; warnings: string[] };
const pt = (x: number, y: number): Point => ({ x, y });
const round = (v: number) => Math.round(v * 1e6) / 1e6;
const key = (p: Point) => `${round(p.x)},${round(p.y)}`;
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
type Mesh = { panels: Point[][]; holes: Point[][] };
const mesh = (): Mesh => ({ panels: [], holes: [] });
function polygon(m: Mesh, points: Point[]) {
  const area = points.reduce((sum, p, i) => { const q = points[(i + 1) % points.length]; return sum + p.x * q.y - q.x * p.y; }, 0);
  if (Math.abs(area) < 1e-7) throw new Error('Un panou are suprafață nulă. Verifică dimensiunile.');
  m.panels.push(area > 0 ? points : [...points].reverse());
}
function rect(m: Mesh, x: number, y: number, w: number, h: number) {
  if (w <= 0 || h <= 0) throw new Error('Un panou are dimensiuni invalide.');
  polygon(m, [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)]);
}
/** A chamfered flap shares exactly its hinge with the parent panel. */
function flap(m: Mesh, a: Point, b: Point, depth: number, side: 1 | -1, angle: number, inset = 0, exactAngle = false) {
  const len = distance(a, b), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  const nx = -uy * side, ny = ux * side;
  const requestedBevel = Math.tan(angle * Math.PI / 180) * depth;
  const bevel = exactAngle ? requestedBevel : Math.min((len - 2 * inset) * .3, requestedBevel);
  if (exactAngle && 2 * bevel >= len - 2 * inset - .2) throw new Error('Clapeta de rigidizare este prea adâncă pentru unghiul ales. Redu adâncimea sau unghiul.');
  if (depth <= 0 || len <= inset * 2 + .2) throw new Error('Clapetă prea mică pentru jocul ales.');
  const p = (along: number, out: number) => pt(a.x + ux * along + nx * out, a.y + uy * along + ny * out);
  polygon(m, [p(inset, 0), p(len - inset, 0), p(len - inset - bevel, depth), p(inset + bevel, depth)]);
  return [p(inset + bevel, depth), p(len - inset - bevel, depth)];
}
function bounds(points: Point[]) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}
function pieceFromMesh(m: Mesh, name: string): BoxPiece {
  const vertices = m.panels.flat();
  const edges = new Map<string, { a: Point; b: Point; count: number }>();
  for (const panel of m.panels) for (let i = 0; i < panel.length; i++) {
    const a = panel[i], b = panel[(i + 1) % panel.length], dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
    const points = new Map<string, { p: Point; t: number }>();
    for (const p of vertices) {
      const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
      if (t >= -1e-8 && t <= 1 + 1e-8 && Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) < 1e-6) points.set(key(p), { p, t });
    }
    const sorted = [...points.values()].sort((u, v) => u.t - v.t);
    for (let j = 1; j < sorted.length; j++) {
      const p = sorted[j - 1].p, q = sorted[j].p;
      if (distance(p, q) < 1e-6) continue;
      const id = [key(p), key(q)].sort().join('|'), old = edges.get(id);
      if (old) old.count++; else edges.set(id, { a: p, b: q, count: 1 });
    }
  }
  const segments: Segment[] = [];
  const outside: { a: Point; b: Point }[] = [];
  for (const edge of edges.values()) {
    if (edge.count > 2) throw new Error('Panouri suprapuse: geometrie invalidă.');
    segments.push({ a: edge.a, b: edge.b, kind: edge.count === 2 ? 'fold' : 'cut' });
    if (edge.count === 1) outside.push(edge);
  }
  // Trace continuous closed contours instead of exporting a lossy SVG parser.
  const remaining = new Set(outside.map((_, i) => i)), contours: Point[][] = [];
  while (remaining.size) {
    const index = remaining.values().next().value as number, first = outside[index];
    const contour = [first.a]; let current = first.b; remaining.delete(index);
    while (key(current) !== key(contour[0])) {
      contour.push(current);
      const next = [...remaining].find(i => key(outside[i].a) === key(current));
      if (next === undefined) throw new Error('Contur de tăiere deschis. Verifică parametrii.');
      current = outside[next].b; remaining.delete(next);
    }
    contours.push(contour);
  }
  for (const hole of m.holes) {
    contours.push(hole);
    hole.forEach((a, i) => segments.push({ a, b: hole[(i + 1) % hole.length], kind: 'cut' }));
  }
  const box = bounds(segments.flatMap(s => [s.a, s.b]));
  const move = (p: Point) => pt(round(p.x - box.x), round(p.y - box.y));
  return { name, segments: segments.map(s => ({ ...s, a: move(s.a), b: move(s.b) })), contours: contours.map(c => c.map(move)), width: box.width, height: box.height, x: 0, y: 0 };
}
function tray(l: number, w: number, h: number, d: BoxDimensions, locking: boolean, lid: boolean, reinforced = false, glueTabs = true, lip?: { depth: number; angle: number }): Mesh {
  const m = mesh(), gap = Math.max(.5, d.clearance), tab = Math.min(d.glue, l / 4, h * .85);
  rect(m, 0, 0, l, w); rect(m, 0, -h, l, h); rect(m, 0, w, l, h);
  rect(m, -h, 0, h, w); rect(m, l, 0, h, w);
  for (const y of glueTabs ? [-h, w] : []) {
    flap(m, pt(0, y + gap), pt(0, y + h - gap), tab, 1, d.angle);
    flap(m, pt(l, y + gap), pt(l, y + h - gap), tab, -1, d.angle);
  }
  if (lip) {
    // Three single-fold returns: the fourth wall carries the hinged lid.
    const edges: [Point, Point, 1 | -1][] = [
      [pt(-h, 0), pt(-h, w), 1], [pt(l + h, 0), pt(l + h, w), -1],
      [pt(0, w + h), pt(l, w + h), 1],
    ];
    for (const [a, b, side] of edges) flap(m, a, b, lip.depth, side, lip.angle, 0, true);
  }
  if (reinforced) {
    // A single hinge turns each flange inward by 90 degrees. Matching 45-degree
    // mitres and corner relief keep neighbouring horizontal flanges apart.
    const relief = d.T + gap, depth = Math.min(d.tuck, (Math.min(l, w) - 2 * relief) / 4);
    const edges: [Point, Point, 1 | -1][] = [
      [pt(0, -h), pt(l, -h), -1], [pt(0, w + h), pt(l, w + h), 1],
      [pt(-h, 0), pt(-h, w), 1], [pt(l + h, 0), pt(l + h, w), -1],
    ];
    for (const [a, b, side] of edges) {
      flap(m, a, b, depth, side, 45, relief);
    }
  }
  if (locking) {
    const spacer = Math.max(d.T * 2, .5), inner = h - d.T - gap;
    const depth = Math.max(3, d.T + 2), slotW = d.T + gap;
    for (const side of [-1, 1] as const) {
      const x = side === -1 ? -h : l + h;
      rect(m, side === -1 ? x - spacer : x, 0, spacer, w);
      const hinge = x + side * spacer;
      const taper = Math.min(3, Math.atan(w / 12 / inner) * 180 / Math.PI);
      const free = flap(m, pt(hinge, 0), pt(hinge, w), inner, side === -1 ? 1 : -1, taper, d.T + gap);
      const edgeX = free[0].x;
      const span = free[1].y - free[0].y, ear = Math.min(span / 6, Math.max(8, d.glue));
      for (const center of [free[0].y + span / 3, free[0].y + span * 2 / 3]) {
        flap(m, pt(edgeX, center - ear / 2), pt(edgeX, center + ear / 2), depth, side === -1 ? 1 : -1, d.angle);
        const sx = side === -1 ? d.T + gap : l - d.T - gap - slotW;
        m.holes.push([pt(sx, center - (ear + gap) / 2), pt(sx + slotW, center - (ear + gap) / 2), pt(sx + slotW, center + (ear + gap) / 2), pt(sx, center + (ear + gap) / 2)]);
      }
    }
  }
  if (lid) {
    const cover = w + d.T + gap, y = -h - cover, tuck = Math.min(d.tuck, h * .8, l / 4);
    rect(m, 0, y, l, cover);
    flap(m, pt(0, y), pt(l, y), tuck, -1, d.angle);
    flap(m, pt(0, y + gap), pt(0, -h - gap), Math.min(tuck, h * .8), 1, d.angle);
    flap(m, pt(l, y + gap), pt(l, -h - gap), Math.min(tuck, h * .8), -1, d.angle);
  }
  return m;
}
function tube(widths: number[], height: number, d: BoxDimensions) {
  const glue = Math.min(d.glue, widths[widths.length - 1] * .8);
  const m = mesh(), starts: number[] = []; let x = glue;
  for (const width of widths) { starts.push(x); rect(m, x, 0, width, height); x += width; }
  flap(m, pt(glue, 0), pt(glue, height), glue, 1, d.angle, Math.min(d.clearance, height / 8));
  return { m, starts };
}
function carton(l: number, w: number, h: number, d: BoxDimensions, kind: BoxKind) {
  const widths = [l, w, l, w], { m, starts } = tube(widths, h, d), gap = Math.max(.5, d.T * .5 + d.clearance * .5);
  const tuck = kind === 'straight_tuck' || kind === 'reverse_tuck';
  for (const side of [-1, 1] as const) {
    if (side === -1 && kind === 'hsc') continue;
    const y = side === -1 ? 0 : h;
    if (tuck) {
      const main = side === 1 && kind === 'reverse_tuck' ? 2 : 0;
      const free = flap(m, pt(starts[main], y), pt(starts[main] + l, y), w - gap, side, 0, gap / 2);
      flap(m, free[0], free[1], Math.min(d.tuck, h / 3, l / 4), side, d.angle, gap / 2);
      for (const index of [1, 3]) flap(m, pt(starts[index], y), pt(starts[index] + w, y), Math.min(w * .75, l / 2 - gap), side, d.angle, gap / 2);
    } else {
      for (let i = 0; i < 4; i++) {
        const depth = kind === 'overlap' && i % 2 === 0 ? w : w / 2;
        flap(m, pt(starts[i], y), pt(starts[i] + widths[i], y), depth, side, i % 2 ? d.angle : 0, gap / 2);
      }
    }
  }
  return m;
}
export function generateBox(model: BoxKind, d: BoxDimensions, options: Partial<BoxOptions> = {}): BoxDieline {
  const settings = { ...DEFAULT_BOX_OPTIONS, ...options };
  const lip = model === 'mailer_glue' && settings.mailerReinforced ? { depth: settings.mailerLipDepth, angle: settings.mailerLipAngle } : undefined;
  if (lip && (!Number.isFinite(lip.depth) || !Number.isFinite(lip.angle) || lip.depth < .5 || lip.depth > 500 || lip.depth >= Math.min(d.L + d.T, d.W + d.T) / 2 || lip.angle < 0 || lip.angle > 80)) throw new Error('Rigidizare: adâncime între 0,5 și 500 mm, sub jumătatea laturii mici; unghi între 0° și 80°.');
  if (!BOX_MODELS.some(m => m.id === model)) throw new Error('Model necunoscut.');
  if (Object.values(d).some(n => !Number.isFinite(n))) throw new Error('Completează toate dimensiunile cu numere finite.');
  if (Math.min(d.L, d.W) < 30 || d.H < 10 || Math.max(d.L, d.W, d.H) > 2000) throw new Error('L și W: 30–2000 mm. H: 10–2000 mm.');
  if (d.T < 0 || d.T > 10 || d.clearance < .2 || d.clearance > 5 || d.glue < 5 || d.glue > 80 || d.tuck < 5 || d.tuck > 100 || d.angle < 0 || d.angle > 35 || (model === 'tray_lid' && (d.lidDepth < 5 || d.lidDepth > d.H))) throw new Error('Verifică grosimea, jocul, clapetele, unghiul și adâncimea capacului (5 mm până la H).');
  if (d.H <= d.T * 2 + d.clearance + 3 || Math.min(d.L, d.W) <= 6 * d.T + 2 * d.clearance) throw new Error('Cutia este prea mică pentru grosimea și jocul alese.');
  // Neutral-axis allowance: fold-to-fold panels are larger than the nominal
  // internal dimensions; the physical proof remains material-dependent.
  const l = d.L + d.T, w = d.W + d.T, h = d.H + d.T / 2;
  const pieces: BoxPiece[] = [], add = (m: Mesh, name: string) => pieces.push(pieceFromMesh(m, name));
  if (model === 'mailer_lock' || model === 'mailer_glue') add(tray(l, w, h, d, model === 'mailer_lock', true, false, true, lip), 'Corp cu capac');
  else if (model === 'tray_glue' || model === 'tray_lock') add(tray(l, w, h, d, model === 'tray_lock', false), 'Tavă');
  else if (model === 'tray_lid') {
    add(tray(l, w, h, d, false, false, true), 'Corp');
    add(tray(l + 2 * d.T + d.clearance, w + 2 * d.T + d.clearance, d.lidDepth + d.T / 2, d, false, false, false, settings.lidGlueTabs), 'Capac');
  } else if (model === 'sleeve') add(tube([w, h, w, h], l, d).m, 'Manșon');
  else if (model === 'drawer') {
    add(tray(l, w, h, d, false, false), 'Sertar');
    add(tube([w + 2 * d.T + d.clearance, h + d.T + d.clearance, w + 2 * d.T + d.clearance, h + d.T + d.clearance], l + d.T, d).m, 'Manșon');
  } else if (model === 'cross_wrap') {
    const m = mesh(); rect(m, 0, 0, l, w);
    rect(m, -h, 0, h, w); rect(m, l, 0, h, w); rect(m, 0, -h, l, h); rect(m, 0, w, l, h);
    flap(m, pt(-h, 0), pt(-h, w), l / 2 + d.clearance, 1, d.angle);
    flap(m, pt(l + h, 0), pt(l + h, w), l / 2 + d.clearance, -1, d.angle);
    flap(m, pt(0, -h), pt(l, -h), w / 2 + d.glue / 2, -1, d.angle);
    flap(m, pt(0, w + h), pt(l, w + h), w / 2 + d.glue / 2, 1, d.angle);
    add(m, 'Ambalaj în cruce');
  } else add(carton(l, w, h, d, model), 'Corp');
  let x = 0;
  for (const piece of pieces) { piece.x = x; x += piece.width + 20; }
  const segments = pieces.flatMap(piece => piece.segments.map(s => ({ ...s, a: pt(s.a.x + piece.x, s.a.y), b: pt(s.b.x + piece.x, s.b.y) })));
  const contours = pieces.flatMap(piece => piece.contours.map(c => c.map(p => pt(p.x + piece.x, p.y))));
  const warnings = ['Dimensiuni interioare nominale. Verifică o probă fizică pe materialul ales înainte de serie; compensația de grosime este orientativă.'];
  if (['straight_tuck', 'reverse_tuck'].includes(model) && d.T > 1) warnings.push('Pentru clapete de carton compact se recomandă material subțire; verifică închiderea dacă folosești carton ondulat.');
  if (model === 'cross_wrap' && d.H > Math.min(d.L, d.W) / 3) warnings.push('Modelul în cruce este destinat în principal produselor plate.');
  return { model, dimensions: { ...d }, pieces, segments, contours, width: x - 20, height: Math.max(...pieces.map(p => p.height)), warnings };
}
export type SheetSettings = { width: number; height: number; gap: number; margin: number };
export function boxLayout(box: Pick<BoxDieline, 'width' | 'height'>, sheet: SheetSettings) {
  if (!Number.isFinite(box.width) || !Number.isFinite(box.height) || Math.min(box.width, box.height) <= 0) throw new Error('Gabarit invalid.');
  if (Object.values(sheet).some(v => !Number.isFinite(v)) || sheet.width <= 0 || sheet.height <= 0 || sheet.margin < 0 || sheet.gap < 0) throw new Error('Parametrii colii sunt invalizi.');
  const uw = sheet.width - 2 * sheet.margin, uh = sheet.height - 2 * sheet.margin;
  if (uw <= 0 || uh <= 0) throw new Error('Marginile ocupă toată coala.');
  const fit = (rotate: boolean) => {
    const width = rotate ? box.height : box.width, height = rotate ? box.width : box.height;
    const cols = Math.max(0, Math.floor((uw + sheet.gap + 1e-8) / (width + sheet.gap)));
    const rows = Math.max(0, Math.floor((uh + sheet.gap + 1e-8) / (height + sheet.gap)));
    return { rotated: rotate, cols, rows, count: cols * rows, width, height };
  };
  const normal = fit(false), rotated = fit(true), best = rotated.count > normal.count ? rotated : normal;
  return { ...best, sheet, positions: (best.count <= 1000 ? Array.from({ length: best.count }, (_, i) => ({ x: sheet.margin + i % best.cols * (best.width + sheet.gap), y: sheet.margin + Math.floor(i / best.cols) * (best.height + sheet.gap) })) : []) };
}
export function transformBoxPoint(p: Point, box: Pick<BoxDieline, 'height'>, x = 0, y = 0, rotated = false): Point {
  return rotated ? pt(x + box.height - p.y, y + p.x) : pt(x + p.x, y + p.y);
}
export function contourPath(points: Point[]) { return points.map((p, i) => `${i ? 'L' : 'M'}${round(p.x)} ${round(p.y)}`).join(' ') + ' Z'; }
export function segmentPath(segments: Segment[], kind: Segment['kind']) { return segments.filter(s => s.kind === kind).map(s => `M${round(s.a.x)} ${round(s.a.y)} L${round(s.b.x)} ${round(s.b.y)}`).join(' '); }
