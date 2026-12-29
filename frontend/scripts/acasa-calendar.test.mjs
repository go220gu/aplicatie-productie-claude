import './ts-hooks.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
const a = await import('../lib/acasa.ts'), z = await import('../lib/ziuaMea.ts'), l = await import('../lib/calendarLegenda.ts'), w = await import('../lib/workflowIssues.ts'), d = await import('../lib/calendarDrag.ts');

test('opțiunile unui widget pornesc de la țintă și ignoră valorile necunoscute', () => {
  const p = a.preferinteAcasa({ target: { suma: 10, moneda: 'EUR', masura: 'ferme' }, widgeturi: { evolutie: { luni: '12', masura: 'x' }, strain: { a: 1 }, clientiMei: 'x' } });
  assert.deepEqual(p.widgeturi, { evolutie: { luni: '12', masura: 'x' } }); assert.deepEqual(a.optiuniWidget('evolutie', p), { luni: '12', masura: 'ferme', moneda: 'EUR', cui: 'firma' });
  assert.deepEqual(a.optiuniWidget('curs', p), {}); assert.equal(a.optiuniWidget('livrari', p).inainte, '0');
  assert.ok(a.campuriWidget('evolutie', true).some(c => c.cheie === 'cui')); assert.ok(!a.campuriWidget('evolutie', false).some(c => c.cheie === 'cui'));
  for (const id of a.TOATE_WIDGETURILE) assert.ok(a.numeWidget(id, true, a.optiuniWidget(id, p)), id);
  assert.equal(a.numeWidget('termene7', true, { zile: '30' }), 'Termene în următoarele 30 de zile'); assert.equal(a.numeWidget('evolutie', true, { cui: 'mele' }), 'Vânzările mele pe luni');
});
test('widgetul vechi de clienți devine cele două noi, fără dubluri', () => assert.deepEqual(a.preferinteAcasa({ zi: { ordine: ['clienti', 'clientiMei', 'bt'], ascunse: ['clienti'] } }).ordine, ['clientiFirma', 'clientiMei', 'bt']));
test('clienții mei: agentul din fișă, altfel cel mai frecvent din istoric, altfel nimeni', () => {
  const c = (client_ref, agent_vanzari_ref, created) => ({ client_ref, client: 'x', agent_vanzari_ref, created }), al = a.clientiiAgentului([{ id: 'c1', nume: 'Alfa', agent: 'eu' }, { id: 'c2', nume: 'Beta' }, { id: 'c3', nume: 'Gama' }, { id: 'c4', nume: 'Delta' }],
    [c('c1', 'alt', '1'), c('c1', 'alt', '2'), c('c2', 'eu', '1'), c('c2', 'eu', '2'), c('c2', 'alt', '3'), c('c3', 'alt', '1'), c('c3', 'eu', '2'), c('c4', '', '1'), { client: ' delta ', agent_vanzari_ref: 'eu', created: '1' }], ['eu']);
  assert.ok(al({ client_ref: 'c1' })); assert.ok(al({ client_ref: 'c2', agent_vanzari_ref: 'alt' })); assert.ok(al({ client_ref: 'c3' }), 'la egalitate, cel mai recent'); assert.ok(al({ client: 'Delta' }), 'comenzile fără fișă se leagă după nume'); assert.ok(!al({ client: 'Necunoscut' }));
});
test('termenele poartă comenzile zilei; cele nesigure nu apar', () => {
  const t = a.termene([{ id: '1', este_ferma: true, termen_limita: '2026-12-29 00:00:00' }, { id: '2', este_ferma: true, termen_limita: '2026-12-29', tip_deadline: 'tbd' }, { id: '3', este_ferma: false, termen_limita: '2026-12-29' }], '2026-12-28', 14);
  assert.equal(t.length, 14); assert.deepEqual(t[1].comenzi.map(c => c.id), ['1']);
});
test('listele de aprovizionare apar numai la cine are treabă cu ele', () => {
  const baza = { azi: '2026-12-28', eu: 'u', module: () => true, departamente: [], agentiMei: [], cereri: [{ id: 'q', stare: 'asteapta_preturi', client: 'A', titlu: 'T' }], randuri: [], comenzi: [{ id: 'o', titlu: 'O', client: 'C', status: 'noua', status_flux: { aprovizionare: 'oprit' }, termen_limita: '2026-12-01' }, { id: 'p', titlu: 'P', client: 'C', status: 'noua', status_flux: { aprovizionare: 'in_curs' } }, { id: 'g', titlu: 'G', client: 'C', status: 'noua', status_flux: { aprovizionare: 'terminat' } }], articole: [], livrari: [{ id: 'l', comanda: 'o', stare: 'planificata', data: '2026-12-30' }], sarcini: [], materiale: [{ id: 'm', nume: 'PVC', comanda: 'o', ramas: '3' }], stoc: [{ id: 's', nume: 'Plexi', stoc: '1 mp', prag: '4 mp' }], postcalcul: [{ id: 'x', titlu: 'X', client: 'C', status: 'livrat' }] };
  const s = (roluri, x = {}) => Object.fromEntries(z.sectiuniZi({ ...baza, roluri, ...x }).map(v => [v.id, v.randuri])), ap = s(['aprovizionare']), op = s(['operator']);
  assert.equal(ap.cereripret.length, 1); assert.deepEqual(ap.aprovizionare.map(r => r.nota), ['Oprită', 'În curs']); assert.equal(ap.materiale[0].ton, 'red'); assert.equal(ap.stoc[0].nota, '1 mp'); assert.equal(ap.postcalcul.length, 1);
  for (const id of ['cereripret', 'aprovizionare', 'materiale', 'stoc', 'postcalcul']) assert.equal(op[id], undefined, id);
  assert.equal(s(['admin']).livrari.length, 0); assert.equal(s(['admin'], { inainte: { livrari: 3 } }).livrari.length, 1);
});
test('legenda calendarului: culoarea este numai cea aleasă, valorile greșite se ignoră', () => {
  assert.deepEqual(l.legendaCalendar(null), l.LEGENDA_IMPLICITA);
  const x = l.legendaCalendar([{ id: 'c1', nume: ' Montaj ', culoare: '#0D9488' }, { id: 'c1', nume: 'Dublu', culoare: '#000000' }, { id: 'c2', nume: '', culoare: '#000000' }, { id: 'c3', nume: 'X', culoare: 'red' }]);
  assert.deepEqual(x.map(c => c.id), ['c1']); assert.equal(x[0].nume, 'Montaj');
  assert.equal(l.culoareIntrare(x, { color: 'c1', done: true }).nume, 'Montaj'); assert.equal(l.culoareIntrare(x, { color: 'c1' }).nume, 'Montaj'); assert.equal(l.culoareIntrare(x, { color: '', done: true }).fundal, '#ffffff');
  assert.equal(l.culoareLivrat(l.LEGENDA_IMPLICITA), 'done'); assert.equal(l.culoareLivrat(x), 'done'); assert.equal(l.culoareLivrat([{ id: 'done', nume: 'Livrat', culoare: '#ef4444' }]), 'green');
  assert.equal(l.culoareCartonas(x, 'pink').nume, undefined); assert.notEqual(l.culoareCartonas(x, 'pink').fundal, '#ffffff'); assert.equal(l.culoareCartonas(x, 'nu-exista').fundal, '#ffffff');
  const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const c of [...l.PALETA, '#ffff00', '#000000', '#ffffff', ...l.LEGENDA_IMPLICITA.map(c => c.culoare)]) { const n = l.nuante(c); assert.ok((lum(n.fundal) + 0.05) / (lum(n.text) + 0.05) >= 4.5, c); }
});
test('problemele noi: ce au făcut alții după ultima deschidere', () => {
  const p = (actor, at, state = 'new') => ({ state, reporter: actor, created: at, history: [{ id: '1', actor, at, action: 'x' }] });
  assert.equal(w.problemeNoi([p('a', '2026-12-28T10:00:00Z'), p('eu', '2026-12-28T10:00:00Z'), p('a', '2026-12-27T10:00:00Z'), p('a', '2026-12-28T10:00:00Z', 'resolved')], 'eu', '2026-12-28T09:00:00Z'), 1);
  assert.equal(w.problemeNoi([p('a', '2026-12-28 10:00:00Z')], 'eu', ''), 1);
});
test('tragerea într-un sertar deschis nu ajunge la departamentele acoperite de el', () => {
  const nod = (x, dr) => { const n = { getBoundingClientRect: () => ({ left: x, right: x + 320 }), closest: () => null }; if (dr) dr.push(n); return n; }, inauntru = [], c = (id, node, data = { machineCalendarDrop: true }) => ({ id, node: { current: node }, data: { current: data } });
  const lista = [c('acoperit', nod(0)), c('luni', nod(0, inauntru)), c('marti', nod(320, inauntru))], sertar = { contains: n => inauntru.includes(n) };
  assert.equal(d.tintaSubSertar(sertar, { x: 100, y: 5 }, lista)[0].id, 'luni'); assert.equal(d.tintaSubSertar(sertar, { x: 400, y: 5 }, lista)[0].id, 'marti'); assert.deepEqual(d.tintaSubSertar(sertar, { x: 900, y: 5 }, lista), []);
});
