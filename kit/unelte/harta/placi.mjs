// Micșorează plăcile Overture decupate pentru România: păstrează numai straturile și atributele desenate de aplicație.
// Sub zoom 14 drumurile Overture nu mai au clasă, deci acele plăci se taie din datele brute (drumuri-mici.geojsonl, făcut de indexuri.py).
// Folosire: node --max-old-space-size=9000 placi.mjs <intrare.pmtiles> <ieșire.mbtiles> <fond|drumuri>   (apoi: pmtiles convert ieșire.mbtiles ieșire.pmtiles)
import fs from 'node:fs/promises'; import { existsSync, rmSync } from 'node:fs'; import zlib from 'node:zlib'; import { DatabaseSync } from 'node:sqlite'; import { PMTiles, zxyToTileId } from 'pmtiles'; import { PbfReader, PbfWriter } from 'pbf'; import GeoJSONVT from 'geojson-vt'; import readline from 'node:readline'; import { createReadStream } from 'node:fs';
const [, , intrare, iesire, fel, brute] = process.argv;
const APA = new Set(['water', 'lake', 'reservoir', 'pond', 'river', 'canal', 'ocean', 'stream']), VERDE = { forest: 'p', park: 'v', grass: 'v', recreation: 'v', cemetery: 'v', protected: '', managed: 'v', wetland: 'v' }, ZONA = { residential: 'r', developed: 'i', education: 'e', medical: 'e', transportation: '' };
const DRUM = { motorway: 1, trunk: 2, primary: 3, secondary: 4, tertiary: 5, unclassified: 6, residential: 6, living_street: 6, unknown: 6, service: 7, track: 8, pedestrian: 9, footway: 9, path: 9, cycleway: 9, steps: 9 };
/** Ce strat și ce atribute rămân dintr-un element, sau null. */
const alege = (strat, p, z, tip) => {
  if (fel === 'drumuri') { if (strat !== 'segment' || tip !== 2) return null; if (p.subtype === 'rail') return z === 14 && p.class !== 'subway' ? ['sina', {}] : null; if (p.subtype !== 'road') return null; const k = DRUM[p.class]; if (!k || z < 14) return null; return ['drum', { k, ...(p['@name'] && z >= 10 && k < 9 ? { n: p['@name'] } : {}) }]; }
  if (strat === 'water') { if (tip === 1 || !APA.has(p.subtype) || (p.subtype === 'stream' && z < 13) || (tip === 2 && z < 8)) return null; return ['apa', { ...(p['@name'] && z >= 9 && p.subtype !== 'stream' ? { n: p['@name'] } : {}) }]; }
  if (tip !== 3) return null;
  if (strat === 'land_cover') return z > 12 ? null : p.subtype === 'forest' ? ['verde', { k: 'p' }] : p.subtype === 'urban' ? ['zona', { k: 'r' }] : null;
  if (strat === 'land') return z >= 13 && p.subtype === 'forest' ? ['verde', { k: 'p' }] : null;
  if (strat === 'land_use' && z >= 13) { if (VERDE[p.subtype]) return ['verde', { k: VERDE[p.subtype] }]; if (ZONA[p.subtype]) return ['zona', { k: ZONA[p.subtype] }]; }
  return null;
};
const val = r => { let v; const e = r.readVarint() + r.pos; while (r.pos < e) { const t = r.readVarint() >> 3; v = t === 1 ? r.readString() : t === 2 ? r.readFloat() : t === 3 ? r.readDouble() : t === 4 ? r.readVarint64() : t === 5 ? r.readVarint() : t === 6 ? r.readSVarint() : r.readBoolean(); } return v; };
function subtiaza(oct, z) {
  const r = new PbfReader(oct), iesi = {};
  while (r.pos < r.length) {
    if (r.readVarint() !== 26) throw Error('strat neașteptat'); const sf = r.readVarint() + r.pos; let nume = '', ext = 4096; const chei = [], valori = [], elem = [];
    while (r.pos < sf) { const t = r.readVarint(), c = t >> 3; if (c === 1) nume = r.readString(); else if (c === 2) { const e = r.readVarint() + r.pos; elem.push([r.pos, e]); r.pos = e; } else if (c === 3) chei.push(r.readString()); else if (c === 4) valori.push(val(r)); else if (c === 5) ext = r.readVarint(); else r.skip(t); }
    for (const [a, b] of elem) {
      r.pos = a; let tip = 0, geom = null, et = []; while (r.pos < b) { const t = r.readVarint(), c = t >> 3; if (c === 2) { r.type = 2; et = r.readPackedVarint(); } else if (c === 3) tip = r.readVarint(); else if (c === 4) geom = r.readBytes(); else r.skip(t); }
      const p = {}; for (let i = 0; i < et.length; i += 2) p[chei[et[i]]] = valori[et[i + 1]]; const x = geom && alege(nume, p, z, tip); if (!x) continue;
      const s = iesi[x[0]] ??= { ext, chei: new Map(), valori: new Map(), f: [] }, tags = []; for (const [k, v] of Object.entries(x[1])) { if (!s.chei.has(k)) s.chei.set(k, s.chei.size); if (!s.valori.has(v)) s.valori.set(v, s.valori.size); tags.push(s.chei.get(k), s.valori.get(v)); } s.f.push([tags, tip, geom]);
    }
    r.pos = sf;
  }
  return scrie(iesi);
}
function scrie(iesi) {
  const w = new PbfWriter(); for (const [nume, s] of Object.entries(iesi)) w.writeMessage(3, () => { w.writeStringField(1, nume); for (const [tags, tip, geom] of s.f) w.writeMessage(2, () => { if (tags.length) w.writePackedVarint(2, tags); w.writeVarintField(3, tip); w.writeBytesField(4, geom); }, null); for (const k of s.chei.keys()) w.writeStringField(3, k); for (const v of s.valori.keys()) w.writeMessage(4, () => typeof v === 'string' ? w.writeStringField(1, v) : w.writeVarintField(5, v), null); w.writeVarintField(5, s.ext); w.writeVarintField(15, 2); }, null);
  return w.finish();
}
const h = await fs.open(intrare), p = new PMTiles({ getKey: () => intrare, getBytes: async (o, l) => { const b = new Uint8Array(l); await h.read(b, 0, l, o); return { data: b.buffer }; } }), cap = await p.getHeader();
if (existsSync(iesire)) rmSync(iesire); const db = new DatabaseSync(iesire); db.exec('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; CREATE TABLE metadata(name TEXT, value TEXT); CREATE TABLE tiles(zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB); CREATE UNIQUE INDEX i ON tiles(zoom_level,tile_column,tile_row); BEGIN');
const strat = { drumuri: ['drum', 'sina'], fond: ['apa', 'verde', 'zona'] }[fel].map(id => ({ id, fields: {} })), B = [20.15, 43.55, 30.1, 48.35]; for (const [k, v] of Object.entries({ name: `Craftelis ${fel}`, format: 'pbf', compression: 'gzip', minzoom: 5, maxzoom: cap.maxZoom, bounds: B.join(','), attribution: '© OpenStreetMap contributors, Overture Maps Foundation', json: JSON.stringify({ vector_layers: strat }) })) db.prepare('INSERT INTO metadata VALUES(?,?)').run(k, String(v));
const pune = db.prepare('INSERT INTO tiles VALUES(?,?,?,?)'); let n = 0, total = 0;
const adauga = (z, x, y, o) => { const g = zlib.gzipSync(o, { level: 9 }); pune.run(z, x, 2 ** z - 1 - y, g); n++; total += g.length; };
if (fel === 'drumuri') {
  // Geometria plăcii în comenzi MVT: mutare la primul punct, apoi linii.
  const zz = v => v < 0 ? -v * 2 - 1 : v * 2, geometrie = linii => { const c = []; let x = 0, y = 0; for (const l of linii) { c.push(9, zz(l[0][0] - x), zz(l[0][1] - y)); [x, y] = l[0]; if (l.length < 2) continue; c.push((l.length - 1) << 3 | 2); for (const q of l.slice(1)) { c.push(zz(q[0] - x), zz(q[1] - y)); [x, y] = q; } } const w = new PbfWriter(); for (const v of c) w.writeVarint(v); return w.finish(); };
  const linii = []; for await (const l of readline.createInterface({ input: createReadStream(brute) })) { const [k, nume, c] = JSON.parse(l); linii.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: c }, properties: { k, n: nume } }); }
  for (const [z1, z2, kmax, sina] of [[5, 7, 2, 0], [8, 9, 4, 1], [10, 11, 5, 1], [12, 13, 6, 1]]) {
    const f = linii.filter(l => l.properties.k === 0 ? sina : l.properties.k <= kmax), idx = new GeoJSONVT({ type: 'FeatureCollection', features: f }, { maxZoom: z2, indexMaxZoom: z1, indexMaxPoints: 0, tolerance: 4, buffer: 64, extent: 4096 });
    for (let z = z1; z <= z2; z++) { const inainte = total, N = 2 ** z, X = lon => Math.floor((lon + 180) / 360 * N), Y = lat => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * N);
      for (let x = X(B[0]); x <= X(B[2]); x++) for (let y = Y(B[3]); y <= Y(B[1]); y++) { const t = idx.getTile(z, x, y); if (!t?.features.length) continue; const iesi = {}; for (const e of t.features) { const { k, n: nume } = e.tags, s = iesi[k ? 'drum' : 'sina'] ??= { ext: 4096, chei: new Map(), valori: new Map(), f: [] }, tags = []; for (const [c, v] of k ? [['k', k], ...(nume && z >= 10 ? [['n', nume]] : [])] : []) { if (!s.chei.has(c)) s.chei.set(c, s.chei.size); if (!s.valori.has(v)) s.valori.set(v, s.valori.size); tags.push(s.chei.get(c), s.valori.get(v)); } s.f.push([tags, 2, geometrie(e.geometry)]); } adauga(z, x, y, scrie(iesi)); }
      console.log(`z${z}: ${((total - inainte) / 1e6).toFixed(1)} MB`); }
  }
}
for (let z = fel === 'drumuri' ? 14 : 5; z <= cap.maxZoom; z++) {
  const N = 2 ** z, X = lon => Math.floor((lon + 180) / 360 * N), Y = lat => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * N), lista = [];
  for (let x = X(B[0]); x <= X(B[2]); x++) for (let y = Y(B[3]); y <= Y(B[1]); y++) lista.push([zxyToTileId(z, x, y), x, y]); lista.sort((a, b) => a[0] - b[0]); const oz = total;
  for (const [, x, y] of lista) { const t = await p.getZxy(z, x, y); if (!t) continue; const o = subtiaza(new Uint8Array(t.data), z); if (!o.length) continue; adauga(z, x, y, o); }
  console.log(`z${z}: ${((total - oz) / 1e6).toFixed(1)} MB`);
}
db.exec('COMMIT'); db.close(); await h.close(); console.log(`${n} plăci, ${(total / 1e6).toFixed(1)} MB`);
