// Ce acoperă o echipă: un cerc, județe întregi sau o zonă desenată cu mâna. Coordonatele sunt [longitudine, latitudine], ca în GeoJSON.
export type Punct = [number, number];
export type Poligon = Punct[][];
export type Judet = { cod: string; nume: string; contur: Poligon[] };
/** Împreună cu toate inelele, regula par-impar ține cont și de golurile din interior. */
export function inInele(lon: number, lat: number, inele: readonly (readonly Punct[])[]): boolean {
  let in_ = false; for (const r of inele) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if (yi > lat !== yj > lat && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) in_ = !in_; } return in_;
}
/** Zonele desenate pot fi mai multe și se pot suprapune: ajunge ca punctul să fie într-una. */
export const inZona = (p: { lat: number; lon: number }, zone: readonly (readonly Punct[])[]) => zone.some(z => inInele(p.lon, p.lat, [z]));
/** Linia trasă cu degetul are sute de puncte; rămân cele care îi dau forma (Douglas–Peucker). */
export function simplifica(l: readonly Punct[], prag: number): Punct[] {
  if (l.length < 3) return [...l]; const tine = new Uint8Array(l.length), stiva: [number, number][] = [[0, l.length - 1]]; tine[0] = tine[l.length - 1] = 1;
  while (stiva.length) { const [a, b] = stiva.pop()!, [x1, y1] = l[a], [x2, y2] = l[b], dx = x2 - x1, dy = y2 - y1, n = Math.hypot(dx, dy); let max = 0, k = 0; for (let i = a + 1; i < b; i++) { const d = n ? Math.abs(dy * (l[i][0] - x1) - dx * (l[i][1] - y1)) / n : Math.hypot(l[i][0] - x1, l[i][1] - y1); if (d > max) { max = d; k = i; } } if (max > prag) { tine[k] = 1; stiva.push([a, k], [k, b]); } }
  return l.filter((_, i) => tine[i]);
}
/** Din urma degetului, un contur închis, de cel mult 400 de puncte; `null` dacă omul abia a atins harta. */
export function conturDin(l: readonly Punct[]): Punct[] | null {
  const x = l.map(p => p[0]), y = l.map(p => p[1]), mare = l.length ? Math.max(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) : 0; if (l.length < 4 || mare < .004) return null;
  let prag = mare / 600, r = simplifica(l, prag); while (r.length > 399) r = simplifica(l, prag *= 1.6); const u = (p: Punct): Punct => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5], c = r.map(u); if (c.length < 3) return null; const [a, b] = [c[0], c[c.length - 1]]; if (a[0] !== b[0] || a[1] !== b[1]) c.push([...a]); return c.length < 4 ? null : c;
}
