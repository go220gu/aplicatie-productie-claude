import {surveySymbol,SURVEY_SYMBOLS} from './surveySymbols';
export type CalloutPoint = { x: number; y: number };
export type PhotoCallout = { id: string; text: string; points: CalloutPoint[]; symbol?:string };
export const calloutLabel = (index: number, count: number, symbol?:string) => (surveySymbol(symbol).id==='warning'?'!':`[${surveySymbol(symbol).code}]`) + (count===1?'':index+1);

export function validatePhotoCallouts(value: unknown, reserved: string[] = []): PhotoCallout[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) throw Error('Maximum 100 de callout-uri pe fotografie.');
  const seen = new Set(reserved);
  return value.map(raw => {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !/^[a-zA-Z0-9_-]{1,32}$/.test(raw.id) || seen.has(raw.id)) throw Error('Identificator de callout invalid.');
    seen.add(raw.id);
    if (typeof raw.text !== 'string' || !raw.text.trim() || raw.text.length > 2000) throw Error('Completează mențiunea (maximum 2000 de caractere).');
    if (!Array.isArray(raw.points) || raw.points.length < 2 || raw.points.length > 3) throw Error('Callout-ul trebuie să aibă unul sau două segmente.');
    const points: CalloutPoint[] = raw.points.map((p: CalloutPoint) => {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) throw Error('Punctele callout-ului trebuie să fie pe fotografie.');
      return { x: p.x, y: p.y };
    });
    for (let i = 1; i < points.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) < .002) throw Error('Alege puncte diferite pentru callout.');
    if(raw.symbol!==undefined&&(typeof raw.symbol!=='string'||!SURVEY_SYMBOLS.some(s=>s.id===raw.symbol)))throw Error('Simbolul callout-ului nu există în librărie.');
    return { id: raw.id, text: raw.text.trim(), points,...(raw.symbol?{symbol:raw.symbol}:{}) };
  });
}

export function calloutLayout(callout: PhotoCallout, width: number, height: number, size: number) {
  const points = callout.points.map(p => ({ x: p.x * width, y: p.y * height }));
  const tip = points[0], next = points[1], angle = Math.atan2(next.y - tip.y, next.x - tip.x);
  const length = Math.min(size * .9, Math.hypot(next.x - tip.x, next.y - tip.y) * .55);
  const arrow = [tip, { x: tip.x + Math.cos(angle - .45) * length, y: tip.y + Math.sin(angle - .45) * length }, { x: tip.x + Math.cos(angle + .45) * length, y: tip.y + Math.sin(angle + .45) * length }];
  const end = points.at(-1)!;
  const label = { x: Math.max(size, Math.min(width - size, end.x)), y: Math.max(size, Math.min(height - size, end.y)) };
  return { points, arrow, label };
}
