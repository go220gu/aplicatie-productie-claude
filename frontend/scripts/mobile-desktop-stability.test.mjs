import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function fixture() {
  const root = element(null, 'auto', 'auto', 1200, 1800), page = element(root, 'auto', 'auto', 0, 900);
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/virtualScroll.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports, document: { scrollingElement: root }, getComputedStyle: node => node.style });
  return { root, page, scroll: exports.scrollFromElement };
}
function element(parent, overflowX, overflowY, maxX, maxY, modal = false) {
  let left = 0, top = 0;
  return { parentElement: parent, style: { overflowX, overflowY }, clientWidth: 100, clientHeight: 100, scrollWidth: maxX + 100, scrollHeight: maxY + 100,
    get scrollLeft() { return left; }, set scrollLeft(value) { left = Math.max(0, Math.min(maxX, value)); },
    get scrollTop() { return top; }, set scrollTop(value) { top = Math.max(0, Math.min(maxY, value)); }, matches: () => modal };
}
test('vertical touchpad scrolling passes a horizontally scrollable table to the page', () => {
  const { page, root, scroll } = fixture(), table = element(page, 'auto', 'auto', 600, 0), cell = element(table, 'visible', 'visible', 0, 0);
  scroll(cell, 0, 140); assert.equal(page.scrollTop, 140); assert.equal(table.scrollTop, 0); assert.equal(root.scrollTop, 0);
});
test('diagonal scroll consumes horizontal and vertical movement in the appropriate independent containers', () => {
  const { page, scroll } = fixture(), table = element(page, 'auto', 'auto', 600, 0);
  scroll(table, 90, 120); assert.equal(table.scrollLeft, 90); assert.equal(page.scrollTop, 120);
});
test('scrolling at a nested edge passes only the unconsumed distance to an ancestor', () => {
  const { page, root, scroll } = fixture(), inner = element(page, 'auto', 'auto', 0, 50);
  inner.scrollTop = 40; scroll(inner, 0, 90); assert.equal(inner.scrollTop, 50); assert.equal(page.scrollTop, 80); assert.equal(root.scrollTop, 0);
  scroll(inner, 0, -100); assert.equal(inner.scrollTop, 0); assert.equal(page.scrollTop, 30);
});
test('a modal edge does not scroll the page underneath; hidden overflow ancestors are not selected', () => {
  const { page, scroll } = fixture(), modal = element(page, 'hidden', 'hidden', 0, 0, true), inner = element(modal, 'auto', 'auto', 0, 50);
  scroll(inner, 0, 100); assert.equal(inner.scrollTop, 50); assert.equal(page.scrollTop, 0);
  const hidden = element(page, 'hidden', 'hidden', 300, 300); scroll(hidden, 0, 20); assert.equal(hidden.scrollTop, 0); assert.equal(page.scrollTop, 20);
});
