// Citire de arhive ZIP fără dependențe, pentru copii de siguranță și pachete de actualizare.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';

function sfarsit(fd, marime) {
  const n = Math.min(marime, 65557), b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, marime - n);
  for (let i = n - 22; i >= 0; i--) if (b.readUInt32LE(i) === 0x06054b50 && i + 22 + b.readUInt16LE(i + 20) === n) return { poz: marime - n + i, b: b.subarray(i) };
  throw Error('Fișierul nu este o arhivă ZIP completă.');
}
export function citesteZip(fisier) {
  const fd = fs.openSync(fisier, 'r');
  try {
    const marime = fs.fstatSync(fd).size, s = sfarsit(fd, marime);
    let numar = s.b.readUInt16LE(10), lung = s.b.readUInt32LE(12), poz = s.b.readUInt32LE(16);
    if (numar === 0xffff || lung === 0xffffffff || poz === 0xffffffff) {
      const l = Buffer.alloc(20); fs.readSync(fd, l, 0, 20, s.poz - 20);
      if (l.readUInt32LE(0) !== 0x07064b50) throw Error('Arhivă ZIP64 invalidă.');
      const e = Buffer.alloc(56); fs.readSync(fd, e, 0, 56, Number(l.readBigUInt64LE(8)));
      numar = Number(e.readBigUInt64LE(32)); lung = Number(e.readBigUInt64LE(40)); poz = Number(e.readBigUInt64LE(48));
    }
    const c = Buffer.alloc(lung); fs.readSync(fd, c, 0, lung, poz);
    const intrari = []; let i = 0;
    while (intrari.length < numar) {
      if (c.readUInt32LE(i) !== 0x02014b50) throw Error('Arhivă ZIP deteriorată.');
      const nl = c.readUInt16LE(i + 28), xl = c.readUInt16LE(i + 30), cl = c.readUInt16LE(i + 32);
      const e = { nume: c.toString('utf8', i + 46, i + 46 + nl).replaceAll('\\', '/'), metoda: c.readUInt16LE(i + 10), crc: c.readUInt32LE(i + 16), comprimat: c.readUInt32LE(i + 20), marime: c.readUInt32LE(i + 24), antet: c.readUInt32LE(i + 42), atribute: c.readUInt32LE(i + 38) >>> 16 };
      let x = i + 46 + nl; const xEnd = x + xl;
      while (x + 4 <= xEnd) {
        const id = c.readUInt16LE(x), n = c.readUInt16LE(x + 2); let p = x + 4;
        if (id === 1) {
          if (e.marime === 0xffffffff) { e.marime = Number(c.readBigUInt64LE(p)); p += 8; }
          if (e.comprimat === 0xffffffff) { e.comprimat = Number(c.readBigUInt64LE(p)); p += 8; }
          if (e.antet === 0xffffffff) e.antet = Number(c.readBigUInt64LE(p));
        }
        x += 4 + n;
      }
      intrari.push(e); i += 46 + nl + xl + cl;
    }
    return { intrari, comentariu: s.b.subarray(22).toString('utf8') };
  } finally { fs.closeSync(fd); }
}
export async function extrage(fisier, destinatie, { filtru = () => true, limita = 200e9, legaturi = false } = {}) {
  const { intrari } = citesteZip(fisier), baza = path.resolve(destinatie); let total = 0;
  fs.mkdirSync(baza, { recursive: true });
  const fd = fs.openSync(fisier, 'r');
  try {
    for (const e of intrari) {
      if (!filtru(e.nume)) continue;
      const tinta = path.resolve(baza, e.nume);
      if (tinta !== baza && !tinta.startsWith(baza + path.sep)) throw Error('Arhiva conține o cale nepermisă.');
      const legatura = (e.atribute & 0o170000) === 0o120000; if (legatura && !legaturi) throw Error('Arhiva conține o legătură nepermisă.');
      if (e.nume.endsWith('/')) { fs.mkdirSync(tinta, { recursive: true }); continue; }
      total += e.marime; if (total > limita) throw Error('Arhiva este prea mare.');
      fs.mkdirSync(path.dirname(tinta), { recursive: true });
      const a = Buffer.alloc(30); fs.readSync(fd, a, 0, 30, e.antet);
      if (a.readUInt32LE(0) !== 0x04034b50) throw Error('Arhivă ZIP deteriorată.');
      const start = e.antet + 30 + a.readUInt16LE(26) + a.readUInt16LE(28);
      let crc = 0, scris = 0;
      const verifica = async function* (sursa) { for await (const b of sursa) { crc = zlib.crc32(b, crc); scris += b.length; yield b; } };
      if (!e.marime) fs.writeFileSync(tinta, '');
      else {
        const sursa = fs.createReadStream(fisier, { start, end: start + e.comprimat - 1 });
        const pasi = [sursa]; if (e.metoda === 8) pasi.push(zlib.createInflateRaw()); else if (e.metoda !== 0) throw Error('Metodă de compresie necunoscută.');
        await pipeline(...pasi, verifica, fs.createWriteStream(tinta));
      }
      if (scris !== e.marime || (e.marime && crc !== e.crc)) throw Error(`Fișier deteriorat în arhivă: ${e.nume}`);
      // O bibliotecă Linux are mai multe nume; se admite numai legătura către un fișier din același dosar.
      if (legatura) { const spre = fs.readFileSync(tinta, 'utf8'); if (!/^[\w+-][\w.+-]*$/.test(spre)) throw Error('Arhiva conține o legătură nepermisă.'); fs.rmSync(tinta); fs.symlinkSync(spre, tinta); continue; }
      if (process.platform !== 'win32' && e.atribute & 0o111) fs.chmodSync(tinta, 0o755);
    }
  } finally { fs.closeSync(fd); }
}
/** Notează metadatele kitului în comentariul arhivei, fără a modifica datele. */
export function noteaza(fisier, obiect) {
  const text = Buffer.from(JSON.stringify(obiect)), fd = fs.openSync(fisier, 'r+');
  try {
    const marime = fs.fstatSync(fd).size, s = sfarsit(fd, marime), n = Buffer.alloc(2);
    n.writeUInt16LE(text.length); fs.writeSync(fd, n, 0, 2, s.poz + 20); fs.writeSync(fd, text, 0, text.length, s.poz + 22);
    fs.ftruncateSync(fd, s.poz + 22 + text.length); fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
}
export function metadate(fisier) { try { return JSON.parse(citesteZip(fisier).comentariu); } catch { return {}; } }
/** Scrie o arhivă fără comprimare (pozele sunt deja comprimate), direct pe disc, și peste 4 GB. */
export class ScrieZip {
  constructor(fisier) { this.fd = fs.openSync(fisier, 'w', 0o600); this.poz = 0; this.intrari = []; const d = new Date(); this.ora = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1; this.zi = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate(); }
  pune(...b) { for (const x of b) { for (let n = 0; n < x.length;) n += fs.writeSync(this.fd, x, n); this.poz += x.length; } }
  adauga(nume, date) {
    const n = Buffer.from(nume), crc = zlib.crc32(date), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(this.ora, 10); h.writeUInt16LE(this.zi, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(date.length, 18); h.writeUInt32LE(date.length, 22); h.writeUInt16LE(n.length, 26);
    this.intrari.push({ n, crc, marime: date.length, poz: this.poz }); this.pune(h, n, date);
  }
  gata() {
    const de = this.poz, mare = 0xffffffff;
    for (const { n, crc, marime, poz } of this.intrari) { const peste = poz >= mare, h = Buffer.alloc(46), x = Buffer.alloc(peste ? 12 : 0); if (peste) { x.writeUInt16LE(1); x.writeUInt16LE(8, 2); x.writeBigUInt64LE(BigInt(poz), 4); } h.writeUInt32LE(0x02014b50); h.writeUInt16LE(peste ? 45 : 20, 4); h.writeUInt16LE(peste ? 45 : 20, 6); h.writeUInt16LE(0x800, 8); h.writeUInt16LE(this.ora, 12); h.writeUInt16LE(this.zi, 14); h.writeUInt32LE(crc, 16); h.writeUInt32LE(marime, 20); h.writeUInt32LE(marime, 24); h.writeUInt16LE(n.length, 28); h.writeUInt16LE(x.length, 30); h.writeUInt32LE(peste ? mare : poz, 42); this.pune(h, n, x); }
    const lung = this.poz - de, nr = this.intrari.length, e = Buffer.alloc(22), zip64 = de >= mare || lung >= mare || nr >= 0xffff;
    if (zip64) { const la = this.poz, f = Buffer.alloc(56), l = Buffer.alloc(20); f.writeUInt32LE(0x06064b50); f.writeBigUInt64LE(44n, 4); f.writeUInt16LE(45, 12); f.writeUInt16LE(45, 14); f.writeBigUInt64LE(BigInt(nr), 24); f.writeBigUInt64LE(BigInt(nr), 32); f.writeBigUInt64LE(BigInt(lung), 40); f.writeBigUInt64LE(BigInt(de), 48); l.writeUInt32LE(0x07064b50); l.writeBigUInt64LE(BigInt(la), 8); l.writeUInt32LE(1, 16); this.pune(f, l); }
    e.writeUInt32LE(0x06054b50); e.writeUInt16LE(zip64 ? 0xffff : nr, 8); e.writeUInt16LE(zip64 ? 0xffff : nr, 10); e.writeUInt32LE(zip64 ? mare : lung, 12); e.writeUInt32LE(zip64 ? mare : de, 16); this.pune(e); this.inchide();
  }
  inchide() { if (this.fd !== null) fs.closeSync(this.fd); this.fd = null; }
}
