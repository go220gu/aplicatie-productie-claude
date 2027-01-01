import assert from 'node:assert/strict';
import test from 'node:test';
import './fixtures/kit.mjs';
const { planEchipa } = await import('../lib/campanii/trasee.ts');
const { optiuniImplicite, verificaOptiuni, kmDrept, acoperire, citesteCoordonate, luneaUrmatoare, cerc } = await import('../lib/campanii/tipuri.ts');

const BAZA = { lat: 44.43, lon: 26.1 }, ORASE = { ploiesti: [44.94, 26.02], brasov: [45.65, 25.6], sibiu: [45.79, 24.15], cluj: [46.77, 23.59], oradea: [47.06, 21.93], timisoara: [45.75, 21.22], craiova: [44.32, 23.8], constanta: [44.17, 28.63], galati: [45.43, 28.05], iasi: [47.16, 27.59], suceava: [47.65, 26.25], bacau: [46.57, 26.91], pitesti: [44.86, 24.87], arad: [46.18, 21.31], baia: [47.66, 23.58] };
const intrari = (o, nume = Object.keys(ORASE), x = {}) => { const p = new Map([['', BAZA], ...Object.entries(ORASE).map(([k, [lat, lon]]) => [k, { lat, lon }])]); for (const [k, v] of Object.entries(x.puncte || {})) p.set(k, v); return { locuri: nume.map(id => ({ id, ...(x.loc?.[id] || {}) })), d: (a, b) => { const km = kmDrept(p.get(a), p.get(b)) * 1.3; return { metri: km * 1000, secunde: km / 65 * 3600 }; }, o: { ...optiuniImplicite(), prima_zi: '2030-03-04', cost_km: 2, diurna: 100, cazare: 300, ...o }, oameni: 2, externa: false, ...x.echipa }; };
const zi = d => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
/** Reguli care trebuie să țină la orice traseu. */
function bun(i, p, { noaptea = false } = {}) {
  const P = Number(i.o.start.slice(0, 2)) * 60 + Number(i.o.start.slice(3)), Q = Number(i.o.stop.slice(0, 2)) * 60 + Number(i.o.stop.slice(3)), v = p.trasee.flatMap(t => t.zile.flatMap(z => z.opriri.map(x => x.locatie))); assert.deepEqual([...new Set(v)].sort(), i.locuri.map(l => l.id).sort()); let ultima = '';
  for (const t of p.trasee) { assert(t.zile.at(-1).acasa); assert.equal(t.nopti, t.zile.length - 1); assert(t.zile[0].data >= ultima); ultima = t.zile.at(-1).data; let pos = ''; const drum = t.opriri.reduce((s, x) => { const m = i.d(pos, x).metri; pos = x; return s + m; }, 0) + i.d(pos, '').metri; assert(Math.abs(drum - t.metri) < 50, `km ${drum} ${t.metri}`);
    for (const z of t.zile) { if (!i.o.weekend && zi(z.data) > 4) assert.equal(z.opriri.length, 0); let la = -1; for (const x of z.opriri) { assert(x.start >= x.sosire - 1 && x.start >= la); la = x.stop; if (!noaptea) assert(x.start >= P && x.stop <= Q + 1, `${x.start} ${x.stop}`); } if (i.o.cu_transport) { assert(z.drum + z.munca <= i.o.ore * 60 + 1, `ore ${z.drum + z.munca}`); if (!noaptea) assert(z.sfarsit <= Q + 1); } else assert(z.munca <= i.o.ore * 60 + 1); } }
  assert(!p.trasee.some(t => t.nepotrivite.length)); return p;
}
test('turneu: programul, orele și weekendul se respectă; se rupe pe săptămâni', () => {
  for (const o of [{}, { vineri: true }, { weekend: true }, { cu_transport: false }, { cu_transport: false, vineri: true }, { saptamani: 0 }, { saptamani: 2 }, { durata: 240 }]) { const i = intrari({ tip: 'turneu', ...o }), p = bun(i, planEchipa(i)); if (o.saptamani === 0) assert.equal(p.trasee.length, 1); if (o.vineri) for (const t of p.trasee) { assert(!t.depaseste); assert(zi(t.zile.at(-1).data) <= 4); assert(t.zile.length <= 5); } if (!o.weekend && o.saptamani === undefined) for (const t of p.trasee) assert(t.zile.length <= 6); }
  const fara = planEchipa(intrari({ vineri: true })); assert(fara.trasee.length > 1);
});
test('locație cu locație: câte un drum pe zonă, cu întoarcere; două zone apropiate încap în aceeași zi', () => {
  const i = intrari({ tip: 'locatie', zona: 20 }, ['ploiesti', 'p2', 'sud', 'cluj'], { puncte: { p2: { lat: 44.95, lon: 26.05 }, sud: { lat: 44.25, lon: 26.1 } } }), p = bun(i, planEchipa(i)); assert.equal(p.trasee.length, 3); assert.deepEqual(p.trasee.find(t => t.opriri.includes('p2')).opriri.slice().sort(), ['p2', 'ploiesti']); const scurte = p.trasee.filter(t => !t.opriri.includes('cluj')); assert.equal(scurte[0].zile[0].data, scurte[1].zile[0].data); assert.equal(scurte[0].nopti, 0); assert.equal(p.rezumat.locatii, 4);
  assert.equal(p.rezumat.zile, new Set(p.trasee.flatMap(t => t.zile.map(z => z.data))).size);
});
test('pe săptămâni: echipa este acasă în fiecare weekend', () => { const i = intrari({ tip: 'saptamani' }), p = bun(i, planEchipa(i)); for (const t of p.trasee) { assert(!t.depaseste); assert(t.zile.every(z => zi(z.data) < 5)); } assert(p.rezumat.metri < bun({ ...i, o: { ...i.o, tip: 'locatie' } }, planEchipa({ ...i, o: { ...i.o, tip: 'locatie' } })).rezumat.metri); });
test('cel mai ieftin: nu costă niciodată mai mult decât celelalte; cazarea scumpă aduce echipa acasă', () => {
  for (const x of [{}, { cazare: 1500 }, { cost_km: 6, cazare: 100 }]) { const i = intrari({ tip: 'ieftin', ...x }), p = bun(i, planEchipa(i)); for (const tip of ['turneu', 'locatie', 'saptamani']) { const q = planEchipa({ ...i, o: { ...i.o, tip } }).rezumat.total; assert(p.rezumat.total <= q + .01, `${tip} ${p.rezumat.total} ${q}`); } }
  const a = planEchipa(intrari({ tip: 'ieftin', cazare: 50, cost_km: 5 })).rezumat, b = planEchipa(intrari({ tip: 'ieftin', cazare: 5000, cost_km: 1 })).rezumat; assert(b.nopti <= a.nopti);
});
test('intervalele orare: dimineața, numai noaptea și intervenția mai lungă decât o zi', () => {
  const i = intrari({}, ['ploiesti', 'brasov', 'pitesti'], { loc: { brasov: { de_la: '22:00', pana_la: '05:00' }, pitesti: { de_la: '10:00', pana_la: '12:00' } } }), p = bun(i, planEchipa(i), { noaptea: true }), o = Object.fromEntries(p.trasee.flatMap(t => t.zile.flatMap(z => z.opriri.map(x => [x.locatie, x])))); assert(o.brasov.start >= 22 * 60 && o.brasov.stop <= 29 * 60); assert(o.pitesti.start >= 600 && o.pitesti.stop <= 720);
  const l = intrari({}, ['ploiesti'], { loc: { ploiesti: { durata: 1200 } } }), q = bun(l, planEchipa(l)); assert.equal(q.trasee[0].zile.reduce((s, z) => s + z.munca, 0), 1200); assert(q.trasee[0].zile.length >= 3); assert.equal(q.rezumat.locatii, 1);
});
test('mutarea de mână: aceeași listă dă același program; „zi nouă” se respectă; echipa externă nu are costuri', () => {
  for (const tip of ['turneu', 'locatie', 'saptamani', 'ieftin']) { const i = intrari({ tip }), p = planEchipa(i); assert.deepEqual(planEchipa(i, p.trasee), p); } const i = intrari({}, ['ploiesti', 'sud'], { puncte: { sud: { lat: 44.25, lon: 26.1 } } }); assert.equal(planEchipa(i, [{ opriri: ['ploiesti', 'sud'] }]).rezumat.zile, 1); assert.equal(planEchipa(i, [{ opriri: ['ploiesti', 'sud'], zi_noua: ['sud'] }]).rezumat.zile, 2); assert.equal(planEchipa({ ...i, externa: true }).rezumat.total, 0);
});
test('sute de locații: sub câteva secunde, cu toate regulile', () => {
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, puncte = Object.fromEntries(Array.from({ length: 220 }, (_, k) => [`l${k}`, { lat: 44 + r() * 3.6, lon: 21.5 + r() * 6.5 }]));
  for (const tip of ['turneu', 'locatie', 'saptamani', 'ieftin']) { const i = intrari({ tip }, Object.keys(puncte), { puncte }), t = Date.now(), p = bun(i, planEchipa(i)); console.log(tip, Date.now() - t, 'ms', p.rezumat.zile, 'zile', Math.round(p.rezumat.metri / 1000), 'km', p.rezumat.nopti, 'nopți', Math.round(p.rezumat.total), 'lei', p.trasee.length, 'trasee'); assert(Date.now() - t < 20000); }
});
test('opțiuni, coordonate, acoperire', () => {
  const o = optiuniImplicite(); assert.deepEqual(verificaOptiuni(o), o); for (const x of [{ durata: 0 }, { stop: '08:00' }, { tip: 'x' }, { ore: 30 }, { prima_zi: '' }, { tip: 'ieftin' }]) assert.throws(() => verificaOptiuni({ ...o, ...x })); assert.equal(verificaOptiuni({ ...o, weekend: true, vineri: true }).weekend, false); assert.equal(luneaUrmatoare(new Date(2030, 2, 4)), '2030-03-11'); assert.equal(luneaUrmatoare(new Date(2030, 2, 10)), '2030-03-11');
  for (const t of ['44.4268, 26.1025', '44,4268 26,1025', '44,4268; 26,1025', '26.1025 44.4268', `44°25'36.5"N 26°6'9"E`]) { const c = citesteCoordonate(t); assert(c && Math.abs(c.lat - 44.4268) < .001 && Math.abs(c.lon - 26.1025) < .001, t); } for (const t of ['', 'abc', '10.5, 20.5', '44.42']) assert.equal(citesteCoordonate(t), null);
  const e = (id, p, raza) => ({ id, ...p, raza, pozata: true }), l = (id, lat, lon, x) => ({ id, lat, lon, precizie: 'punct', echipa: '', ...x }), a = acoperire([l('1', 44.45, 26.1), l('2', 45.65, 25.6), l('3', 47.6, 26), l('4', 0, 0, { precizie: '' }), l('5', 47.6, 26, { echipa: 'B' })], [e('A', BAZA, 200), e('B', { lat: 45.65, lon: 25.6 }, 50)]); assert.equal(a.echipa.get('1'), 'A'); assert.equal(a.echipa.get('2'), 'B'); assert.deepEqual([a.neacoperite, a.duble, a.negasite, a.echipa.get('5')], [['3'], ['2'], ['4'], 'B']);
  const c = cerc(BAZA, 100); assert(c.every(([lon, lat]) => Math.abs(kmDrept(BAZA, { lat, lon }) - 100) < .5));
});
