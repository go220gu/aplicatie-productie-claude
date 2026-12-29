import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import vm from 'node:vm';

const incarca = (f, cere = {}) => { const m = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: m, exports: m.exports, require: n => cere[n], Intl, Number, String, Math }); return m.exports; };
const plain = v => JSON.parse(JSON.stringify(v)), comercial = incarca('lib/comercial.ts'), ibee = incarca('lib/ibee.ts', { './comercial': comercial });

test('valorile din iBee se citesc fără și cu TVA, în moneda documentului', () => {
  assert.deepEqual(plain(ibee.valoareDinImport({ valoareFaraTva: '1.250,00', valoareCuTva: '1.512,50', moneda: 'EUR' })), { net: 1250, brut: 1512.5, moneda: 'EUR' });
  assert.deepEqual(plain(ibee.valoareDinImport({ valoareTotala: '121,00 EUR' }, 21)), { net: 100, brut: 121, moneda: 'EUR' });
  assert.equal(ibee.valoareDinImport({}), null);
});
test('liniile păstrează cantitățile scrise românește și prețul unitar', () => {
  assert.deepEqual(plain(ibee.liniiDinImport([{ denumire: 'Panou', um: 'BUC', cantitate: '1.250,5', valoare: '2.501,00' }, { denumire: 'Set', cantitate: '3', pret: '4,25' }])), [{ id: 1, denumire: 'Panou', descriere: '', cantitate: 1250.5, um: 'buc', pret: 2 }, { id: 2, denumire: 'Set', descriere: '', cantitate: 3, um: 'buc', pret: 4.25 }]);
});
test('legătura este acceptată numai spre iBee', () => {
  assert.equal(ibee.legaturaIbee('https://firma.ibee.ro/Order/7'), 'https://firma.ibee.ro/Order/7');
  for (const v of ['javascript:alert(1)', 'https://ibee.ro.exemplu.ro/x', 'http://firma.ibee.ro/', null]) assert.equal(ibee.legaturaIbee(v), '');
});

let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { try { ({ chromium } = createRequire('/opt/')('playwright')); } catch { /* fără browser */ } }
test('extensia citește numărul, clientul, valorile, moneda și articolele din pagină', { skip: !chromium && 'Playwright nu este instalat' }, async () => {
  const rand = (n, um, c, p, v) => `<tr class="main"><td>1</td><td><input type="text" value="${n}"></td><td><select><option>${um}</option></select></td><td><input value="${c}"></td><td style="display:none"><input></td><td style="display:none"><input></td><td><div class="itemPriceCell"><input value="${p}"></div></td><td><div class="itemAmountCell"><input value="${v}"></div></td></tr><tr class="details"><td><textarea>Detalii ${n}</textarea></td></tr>`;
  const pagina = antet => `<!doctype html><meta charset="utf-8"><h2 class="title">Comandă • ABC0000420 din joi, 17 decembrie 2026</h2><div>Client Demo S.R.L.</div>${antet ? '<ul class="infoList"><li><label><abbr title="Valoare cu TVA">∑</abbr></label><span>1.210,00&nbsp;EUR</span></li><li><label><abbr title="Valoare">V</abbr></label><span>1.000,00&nbsp;EUR</span></li><li><label><abbr title="Valoare TVA">T</abbr></label><span>210,00&nbsp;EUR</span></li></ul>' : ''}
    <ul><li><label>Data</label><div><input value="joi, 17 decembrie 2026"></div></li><li><label>Data livrare</label><div><input value="vineri, 18 decembrie 2026"></div></li></ul>
    <table><tbody id="DocumentItems">${rand('Panou', 'BUC', '2', '250,00', '500,00')}${rand('Set', 'SET', '4', '125,00', '500,00')}</tbody><tfoot><tr><td class="numericValue">Valoare <em>1.000,00</em></td><td class="numericValue">Valoare TVA <em>210,00</em></td></tr><tr><td class="numericValue">Valoare totală <em>1.210,00</em></td><td>EUR</td></tr><tr><td class="numericValue">Valoare totală <em>6.050,00</em></td><td>RON</td></tr></tfoot></table><textarea name="TextDetail">Notă</textarea>`;
  const b = await chromium.launch(); try {
    for (const antet of [true, false]) {
      const p = await b.newPage(); await p.route('**/*', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: pagina(antet) })); await p.goto('https://firma.ibee.ro/Order/7#x');
      const d = await p.evaluate(fs.readFileSync('public/downloads/ibee-extension/citire.js', 'utf8'));
      assert.deepEqual([d.ibeeId, d.client, d.data, d.dataLivrare, d.valoareFaraTva, d.valoareTva, d.valoareCuTva, d.moneda, d.note, d.url], ['420', 'Client Demo S.R.L.', 'joi, 17 decembrie 2026', 'vineri, 18 decembrie 2026', '1.000,00', '210,00', '1.210,00', 'EUR', 'Notă', 'https://firma.ibee.ro/Order/7']);
      assert.deepEqual(d.linii[1], { denumire: 'Set', um: 'SET', cantitate: '4', pret: '125,00', valoare: '500,00', descriere: 'Detalii Set' }); await p.close();
    }
  } finally { await b.close(); }
});
test('opțiunile extensiei deschise ca fișier spun de ce nu se poate salva', { skip: !chromium && 'Playwright nu este instalat' }, async () => {
  const b = await chromium.launch(); try { const p = await b.newPage(), erori = []; p.on('pageerror', e => erori.push(e.message)); await p.goto(new URL('../public/downloads/ibee-extension/optiuni.html', import.meta.url).href); assert.match(await p.locator('output').innerText(), /deschisă ca fișier/); assert.equal(await p.getByRole('button').isDisabled(), true); assert.deepEqual(erori, []); } finally { await b.close(); }
});
