// Harta offline: pachetul, căutarea și traseele, pe o hartă mică inventată.
import assert from 'node:assert/strict'; import cp from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { after, before, test } from 'node:test';
import { instaleazaHarta, preiaHartaNoua, stareHarta, stergeHarta } from '../../kit/lansator/harta.mjs';
import './ts-hooks.mjs';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'craftelis-harta-')), date = path.join(T, 'date'); let h, text;
after(() => fs.rmSync(T, { recursive: true, force: true }));
// Patru intersecții în pătrat: 0 (44,43; 26,10), 1 est, 2 nord-est, 3 nord. Strada 0→1 este cu sens unic.
const noduri = [[26.10, 44.43], [26.12, 44.43], [26.12, 44.45], [26.10, 44.45]], muchii = [[0, 1, 1590, 50, 1], [1, 2, 2226, 50, 3], [2, 3, 1590, 50, 3], [3, 0, 2226, 50, 3]];
function drumuri() {
  const geom = [], off = [], v = x => { x = x < 0 ? -x * 2 - 1 : x * 2; while (x > 127) { geom.push(x & 127 | 128); x = Math.floor(x / 128); } geom.push(x); }, E5 = x => Math.round(x * 1e5);
  for (const [a, b] of muchii) { off.push(geom.length); v(2); const [p, q] = [noduri[a], noduri[b]]; v(E5(p[0])); v(E5(p[1])); v(E5(q[0]) - E5(p[0])); v(E5(q[1]) - E5(p[1])); } off.push(geom.length);
  const cap = Buffer.alloc(16); cap.write('CDR1'); cap.writeUInt32LE(4, 4); cap.writeUInt32LE(4, 8); cap.writeUInt32LE(geom.length, 12); const b32 = a => Buffer.from(Uint32Array.from(a).buffer);
  return Buffer.concat([cap, b32(noduri.map(n => E5(n[0]))), b32(noduri.map(n => E5(n[1]))), b32(muchii.map(m => m[0])), b32(muchii.map(m => m[1])), b32(muchii.map(m => m[2] * 10)), b32(off), Buffer.from(muchii.map(m => m[3])), Buffer.from(muchii.map(m => m[4])), Buffer.from(geom)]);
}
const LOCURI = [['L', 'București', '', '', 'București', 44.44, 26.11, 5], ['L', 'Brașov', '', '', 'Brașov', 45.65, 25.61, 5], ['S', 'Strada Lalelelor', 'București', 'Sector 2', 'București', 44.43, 26.11, 1], ['S', 'Strada Lalelelor', 'Turda', '', 'Cluj', 46.57, 23.78, 1], ['S', 'Strada Brașov', 'București', 'Sector 6', 'București', 44.42, 26.03, 1], ['S', 'Bulevardul 1 Decembrie 1918', 'București', 'Sector 3', 'București', 44.45, 26.11, 1], ['P', 'Atelierul Test', 'Brașov', 'Strada Fictivă 3', 'Brașov', 45.651, 25.612, 1], ['P', '日本', 'Brașov', '', 'Brașov', 45.6, 25.6, 1], ['S', 'Strada Irisului', 'București', 'Sector 4', 'București', 44.40, 26.10, 2], ['S', 'Strada Irisului', 'București', 'Sector 5', 'București', 44.41, 26.08, 1]];
const pachet = (nume, extra = {}) => { const d = path.join(T, nume); fs.mkdirSync(d); for (const [f, c] of Object.entries({ 'fond.pmtiles': 'x', 'drumuri.pmtiles': 'x', 'cautare.tsv': LOCURI.map(l => l.join('\t')).join('\n'), 'drumuri.bin': drumuri(), 'locuri.json': '{}', 'limite.json': '{}', 'pachet.json': JSON.stringify({ tip: 'harta', format: 1, versiune: nume }), ...extra })) if (c !== null) fs.writeFileSync(path.join(d, f), c); const z = path.join(T, `${nume}.harta`); cp.execFileSync('zip', ['-q', '-r', z, '.'], { cwd: d }); return z; };
before(async () => { process.env.VERTEX_HARTA = path.join(date, 'harta'); h = await import('../lib/server/harta.ts'); text = await import('../lib/hartaText.ts'); });

test('pachetul se instalează, se înlocuiește și se șterge, iar unul greșit nu strică harta existentă', async () => {
  fs.mkdirSync(date); assert.equal(stareHarta(date).instalata, false); assert.equal(h.stareHarta().disponibila, false); await instaleazaHarta(date, pachet('2026.11')); assert.equal(stareHarta(date).versiune, '2026.11');
  const gresit = path.join(T, 'gresit.harta'); fs.writeFileSync(gresit, 'nu este arhivă'); await assert.rejects(instaleazaHarta(date, gresit), /complet/); await assert.rejects(instaleazaHarta(date, pachet('incomplet', { 'drumuri.bin': null })), /nu este un pachet/); await assert.rejects(instaleazaHarta(date, pachet('viitor', { 'pachet.json': '{"tip":"harta","format":2,"versiune":"3"}' })), /mai nouă/); assert.equal(stareHarta(date).versiune, '2026.11');
  // Instalatorul lasă pachetul în dosarul de date; aplicația îl preia la pornire.
  const jurnal = []; fs.copyFileSync(pachet('2026.12'), path.join(date, 'noua.harta')); await preiaHartaNoua(date, x => jurnal.push(x)); assert.match(jurnal[0], /2026\.12/); assert(!fs.existsSync(path.join(date, 'noua.harta'))); assert.equal(fs.readdirSync(path.join(date, 'harta')).filter(x => x.startsWith('v-')).length, 1);
  fs.writeFileSync(path.join(date, 'noua.harta'), 'stricat'); await preiaHartaNoua(date, x => jurnal.push(x)); assert.match(jurnal[1], /nu a putut/); assert.equal(stareHarta(date).versiune, '2026.12'); await new Promise(r => setTimeout(r, 5100)); assert.deepEqual(h.stareHarta(), { disponibila: true, versiune: '2026.12', numere: false });
});
test('căutarea acceptă text fără diacritice, prescurtări și numere de casă', () => {
  assert(h.cauta('b').length && h.cauta('b').every(x => x.tip === 'localitate' && /^b/i.test(x.titlu))); assert.equal(h.cauta('b')[0].titlu, 'București'); assert.deepEqual(h.cauta(' '), []);
  assert.equal(h.cauta('lalel buc')[0].adresa, 'Strada Lalelelor, Sector 2, București'); assert.equal(h.cauta('strada lalelelor 12 bucuresti')[0].adresa, 'Strada Lalelelor nr. 12, Sector 2, București'); assert.equal(h.cauta('lalelelor cluj')[0].adresa, 'Strada Lalelelor, Turda, jud. Cluj'); assert.equal(h.cauta('atelierul test')[0].tip, 'firma'); assert.deepEqual(h.cauta('ab'), []); assert.equal(h.cauta('44.4321, 26.1025')[0].tip, 'punct');
});
test('adresa scrisă liber este găsită, iar o stradă din alt oraș nu trece drept răspuns', () => {
  assert.deepEqual(h.gaseste('Str. Lalelelor nr. 4, bl. 2, București'), { lat: 44.43, lon: 26.11, precizie: 'strada' }); assert.equal(h.gaseste('B-dul 1 Decembrie 1918 nr. 7, Bucuresti').precizie, 'strada'); assert.deepEqual(h.gaseste('Brașov'), { lat: 45.65, lon: 25.61, precizie: 'localitate' }); assert.equal(h.gaseste('Str. Lalelelor 3, Brașov').precizie, 'localitate'); assert.equal(h.gaseste('qwerty'), null);
  // Localitatea necunoscută nu se ghicește; orașul scris bate satul cu numele străzii.
  assert.equal(h.gaseste('Strada Lalelelor 4, Xqwkz'), null); assert.equal(h.gaseste('Strada Zzyzx 5'), null); assert.equal(h.gaseste('Strada Brașov 2, București').lon, 26.03); assert.equal(h.gaseste('Strada Lalelelor 4, Turda, jud. Cluj').lat, 46.57);
  const a = text.cuCoordonate('Strada Lalelelor 4, București', { lat: 44.123456, lon: 26.5 }); assert.equal(a, 'Strada Lalelelor 4, București (44.12346, 26.50000)'); assert.deepEqual(h.gaseste(a), { lat: 44.12346, lon: 26.5, precizie: 'punct' }); assert.equal(text.cuCoordonate(a, { lat: 44, lon: 26 }), 'Strada Lalelelor 4, București (44.00000, 26.00000)'); assert.match(text.linkNavigare(a), /query=44\.12346%2C26\.5$/);
});
test('traseul respectă sensul unic și măsoară și bucăți de stradă', () => {
  const dus = h.traseu([{ lat: 44.43, lon: 26.105 }, { lat: 44.43, lon: 26.115 }]); assert(Math.abs(dus.etape[0].metri - 795) < 5, String(dus.etape[0].metri));
  // Înapoi, pe sens unic, trebuie ocolit tot pătratul.
  const intors = h.traseu([{ lat: 44.43, lon: 26.115 }, { lat: 44.43, lon: 26.105 }]); assert(Math.abs(intors.etape[0].metri - (1590 / 4 + 2226 + 1590 + 2226 + 1590 / 4)) < 10, String(intors.etape[0].metri)); assert.deepEqual(intors.linie[0], [26.115, 44.43]); assert.deepEqual(intors.linie.at(-1), [26.105, 44.43]);
  const trei = h.traseu([{ lat: 44.44, lon: 26.12 }, { lat: 44.45, lon: 26.11 }, { lat: 44.44, lon: 26.10 }]); assert.equal(trei.etape.length, 2); assert(trei.etape.every(e => Math.abs(e.metri - 1908) < 10)); assert.equal(h.traseu([{ lat: 47, lon: 24 }, { lat: 44.43, lon: 26.1 }]), null); assert.equal(text.textDurata(5400), '1 h 30 min'); assert.equal(text.textDistanta(12345), '12,3 km');
});
test('ștergerea lasă aplicația fără hartă, nu cu erori', async () => { stergeHarta(date); assert.equal(stareHarta(date).instalata, false); await new Promise(r => setTimeout(r, 5100)); assert.equal(h.stareHarta().disponibila, false); });
test('pachetul cu numere de casă duce la casa cerută; fără număr rămâne strada', async () => {
  // Strada Lalelelor din Sector 2 este rândul 2 din cautare.tsv, cea din Turda rândul 3.
  await instaleazaHarta(date, pachet('2027.01', { 'numere.pmtiles': 'x', 'numere.tsv': '2\t4,2611500,4443500;12A,2611600,4443600;20-24,2611700,4443700\n3\t4,2378000,4657500\n9\t7,2608500,4441500\n' })); await new Promise(r => setTimeout(r, 5100)); assert.equal(h.stareHarta().numere, true);
  assert.deepEqual(h.gaseste('Str. Lalelelor nr. 4, bl. 2, București'), { lat: 44.435, lon: 26.115, precizie: 'punct' }); assert.deepEqual(h.gaseste('Strada Lalelelor 12 A, Bucuresti'), { lat: 44.436, lon: 26.116, precizie: 'punct' });
  assert.equal(h.gaseste('Strada Lalelelor 22, București').precizie, 'strada'); assert.equal(h.gaseste('Strada Lalelelor 24, București').lon, 26.117); assert.deepEqual(h.gaseste('Strada Lalelelor nr 4, Turda'), { lat: 46.575, lon: 23.78, precizie: 'punct' });
  assert.deepEqual(h.gaseste('Strada Lalelelor, București'), { lat: 44.43, lon: 26.11, precizie: 'strada' }); assert.equal(h.gaseste('Strada Lalelelor 900, București').precizie, 'strada');
  // Aceeași stradă în două sectoare: numărul se caută în amândouă, iar sectorul scris în adresă hotărăște.
  assert.deepEqual(h.gaseste('Strada Irisului 7, București'), { lat: 44.415, lon: 26.085, precizie: 'punct' }); assert.equal(h.gaseste('Strada Irisului nr. 7, Sector 4, București').lat, 44.40); assert.equal(h.gaseste('Strada Irisului, Sector 5, București').lat, 44.41); assert.equal(h.gaseste('Strada Irisului 5, Sector 4, București').lat, 44.40);
  const r = h.cauta('lalelelor 12a bucuresti')[0]; assert.deepEqual([r.adresa, r.lat], ['Strada Lalelelor nr. 12A, Sector 2, București', 44.436]);
});
test('coordonatele devin adresă: strada din apropiere sau localitatea; în afara țării, nimic', async () => {
  assert.match(await h.adresaLa({ lat: 44.44, lon: 26.11 }), /București/); assert.match(await h.adresaPunctului('http://x/?lat=45.65&lon=25.61'), /Brașov/); for (const q of ['', '?lat=10&lon=10', '?lat=x&lon=26', '?lat=44.44']) assert.equal(await h.adresaPunctului(`http://x/${q}`), '');
});
