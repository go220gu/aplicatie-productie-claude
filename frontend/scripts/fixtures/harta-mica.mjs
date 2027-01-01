// O hartă inventată cu cinci orașe legate între ele, pentru probele fără pachetul real.
import fs from 'node:fs'; import path from 'node:path';
const ORASE = [['București', 26.10, 44.43], ['Ploiești', 26.02, 44.94], ['Brașov', 25.60, 45.65], ['Pitești', 24.87, 44.86], ['Sibiu', 24.15, 45.79]], DRUMURI = [[0, 1, 60], [1, 2, 110], [0, 3, 120], [3, 4, 160], [2, 4, 143]];
export function hartaMica(dosar) {
  const d = path.join(dosar, 'v1'); fs.mkdirSync(d, { recursive: true }); const geom = [], off = [], E5 = x => Math.round(x * 1e5), v = x => { x = x < 0 ? -x * 2 - 1 : x * 2; while (x > 127) { geom.push(x & 127 | 128); x = Math.floor(x / 128); } geom.push(x); };
  for (const [a, b] of DRUMURI) { off.push(geom.length); v(2); const p = ORASE[a], q = ORASE[b]; v(E5(p[1])); v(E5(p[2])); v(E5(q[1]) - E5(p[1])); v(E5(q[2]) - E5(p[2])); } off.push(geom.length);
  const cap = Buffer.alloc(16); cap.write('CDR1'); cap.writeUInt32LE(5, 4); cap.writeUInt32LE(5, 8); cap.writeUInt32LE(geom.length, 12); const b32 = a => Buffer.from(Uint32Array.from(a).buffer), n = DRUMURI.length;
  fs.writeFileSync(path.join(d, 'drumuri.bin'), Buffer.concat([cap, b32(ORASE.map(x => E5(x[1]))), b32(ORASE.map(x => E5(x[2]))), b32(DRUMURI.map(x => x[0])), b32(DRUMURI.map(x => x[1])), b32(DRUMURI.map(x => x[2] * 10000)), b32(off), Buffer.alloc(n, 60), Buffer.alloc(n, 3), Buffer.from(geom)]));
  fs.writeFileSync(path.join(d, 'cautare.tsv'), ORASE.map(([o, lon, lat]) => ['L', o, '', '', o, lat, lon, 5].join('\t')).join('\n')); fs.writeFileSync(path.join(dosar, 'harta.json'), JSON.stringify({ dosar: 'v1', versiune: 'proba' }));
}
