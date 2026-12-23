import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = fs.readFileSync(new URL('../lib/offerData.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
});
const { normalizeGrid, normalizeFormulaConfig, offerRowPrice } =
    await import('data:text/javascript,' + encodeURIComponent(outputText));

const row = { id: 'bulk', qty: 20, adjustmentPercent: -10 };
const config = { currency: 'EUR', includeVAT: false };

test('grila acceptă liste și obiecte cu rows inclusiv în format JSON', () => {
    for (const value of [[row], { rows: [row] }]) {
        assert.deepEqual(normalizeGrid(value), [row]);
        assert.deepEqual(normalizeGrid(JSON.stringify(value)), [row]);
    }
});

test('configurația păstrează valorile false și zero', () => {
    const formula = { rebate: 0, vat: false, currency: 'RON' };
    assert.deepEqual(normalizeFormulaConfig(JSON.stringify(formula)), formula);
    assert.deepEqual(normalizeFormulaConfig(formula), formula);
});

test('câmpurile lipsă și JSON invalid folosesc valori implicite', () => {
    for (const value of [undefined, null, '', '{', 'null', '5']) {
        assert.deepEqual(normalizeGrid(value), []);
        assert.deepEqual(normalizeFormulaConfig(value), {});
    }
    assert.deepEqual(normalizeGrid({ rows: false }), []);
    assert.deepEqual(normalizeFormulaConfig('[]'), {});
});

test('prețul aplică ajustarea, cursul și opțiunea TVA', () => {
    assert.equal(offerRowPrice(row, 100, 10, config, 5), 180);
    const ron = offerRowPrice(row, 100, 10, { currency: 'RON', includeVAT: true }, 5);
    assert.ok(Math.abs(ron - 1071) < 1e-9);
});

test('mostra și prețul unitar folosesc o singură bucată', () => {
    for (const item of [{ ...row, isSample: true }, { ...row, id: 'base_unit' }]) {
        assert.equal(offerRowPrice(item, 100, 10, config, 5), 9);
        assert.equal(offerRowPrice(item, 10, 0, config, 5), 9);
    }
});
