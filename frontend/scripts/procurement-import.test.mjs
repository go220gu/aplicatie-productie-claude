import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const exports = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/procurementImport.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, crypto: globalThis.crypto });
const { cloneProcurementImport: clone, appendProcurementImport: append, procurementImportSource: source, procurementImportCurrency: currency } = exports;
const plain = value => JSON.parse(JSON.stringify(value));
const row = { id: 'old', nume: 'Forex 5mm', format: '2050 × 3050', cantitate: 2.5, status: 'stoc', furnizor: 'Supplier', cod_produs: 'FX5', observatii: 'Alb, protejat pe ambele fețe', sursa_articol: 'Display', link_achizitie: ['https://example.invalid/material'], pret_unitate: 25, invoiceId: 'old-invoice', received: 2.5, stockTarget: { materialId: 'material' }, reservationId: 'old-reservation', ignored: true, eta: '2025-01-01' };
const options = () => ({ current: [], sourceCurrency: 'EUR', targetCurrency: 'EUR', copyPrices: true, newId: () => 'new' });

test('Import copies requirements with fresh identities and resets purchasing state without touching the old order', () => {
  const before = JSON.stringify(row), imported = clone([row], options());
  assert.deepEqual(plain(imported[0]), { id: 'new', nume: row.nume, format: row.format, cantitate: 2.5, status: 'necomandat', furnizor: row.furnizor, cod_produs: row.cod_produs, observatii: row.observatii, sursa_articol: row.sursa_articol, link_achizitie: row.link_achizitie, pret_unitate: 25 });
  imported[0].link_achizitie.push('https://example.invalid/another');
  assert.equal(JSON.stringify(row), before);
});

test('Currency mismatch cannot silently relabel prices; the user can import without prices', () => {
  assert.throws(() => clone([row], { ...options(), sourceCurrency: 'RON' }), /monedele/);
  const imported = clone([row], { ...options(), sourceCurrency: 'RON', copyPrices: false });
  assert.equal(imported[0].pret_unitate, undefined); assert.equal(imported[0].cantitate, row.cantitate);
  assert.equal(currency({ moneda_preturi: 'RON', screenshots: ['image'] }), 'RON'); assert.equal(currency(null), 'EUR');
});

test('Import preserves zero quantities/prices and decimal quantities; blank prices stay blank', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const imported = clone([{ ...row, cantitate: 0, pret_unitate: 0 }, { ...row, cantitate: '2,5', pret_unitate: '8.25' }, { ...row, pret_unitate: '   ' }, { nume: 'Incomplete draft', format: '', cantitate: '' }], { ...options(), newId: () => ids.shift() });
  assert.deepEqual(Array.from(imported, item => item.cantitate), [0, 2.5, 2.5, 1]);
  assert.equal(imported[0].pret_unitate, 0); assert.equal(imported[1].pret_unitate, 8.25); assert(!Object.hasOwn(imported[2], 'pret_unitate')); assert(!Object.hasOwn(imported[3], 'pret_unitate'));
});

test('Legacy JSON requirements are supported; malformed input cannot result in a partial import', () => {
  assert.equal(source(JSON.stringify([row])).length, 1); assert.equal(source(null).length, 0);
  for (const raw of ['broken', '{}', [null], [[]]]) assert.throws(() => source(raw), /format nevalid/);
  for (const value of [-1, Infinity, 'invalid', {}]) assert.throws(() => clone([{ ...row, cantitate: value }], options()), /valid/);
});

test('Source and destination IDs are never reused, even if old rows have duplicate IDs', () => {
  const ids = ['old', 'existing', 'unique-a', 'unique-a', 'unique-b'];
  const imported = clone([row, row], { ...options(), current: [{ ...row, id: 'existing' }], newId: () => ids.shift() });
  assert.deepEqual(Array.from(imported, item => item.id), ['unique-a', 'unique-b']);
  assert.throws(() => clone([row], { ...options(), newId: () => 'old' }), /identificatori/);
});

test('Append uses the current draft and preserves edits entered while the popup was open', () => {
  const opened = [{ ...row, id: 'current' }];
  const imported = clone([row], { ...options(), current: opened });
  const latest = [{ ...opened[0], cantitate: 7 }, { ...row, id: 'typed-while-searching', nume: 'New local material' }];
  const merged = append(latest, imported);
  assert.equal(merged.length, 3); assert.equal(merged[0].cantitate, 7); assert.equal(merged[1].nume, 'New local material'); assert.equal(merged[2].id, 'new');
  assert.equal(latest.length, 2); assert.equal(opened[0].cantitate, 2.5);
});

test('Row limits and duplicate-import protection fail before altering the current list', () => {
  const current = Array.from({ length: 2000 }, (_, i) => ({ ...row, id: 'row-' + i }));
  assert.throws(() => clone([row], { ...options(), current }), /limita/);
  assert.throws(() => append(current, [{ ...row, id: 'new' }]), /limita/);
  assert.throws(() => append([{ ...row, id: 'same' }], [{ ...row, id: 'same' }]), /identificatori/);
  assert.equal(current.length, 2000);
});
