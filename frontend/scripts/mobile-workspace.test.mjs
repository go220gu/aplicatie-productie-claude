import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const load = file => { const exports = {}; vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports }); return exports; };
test('meniul salvat înainte de Logistică își păstrează ordinea și scurtătura mașinilor', () => {
  const lib = load('uiCustomization.ts'), settings = lib.normalizeCustomization({ order: ['calendar','transport','supplies','orderedMaterials','orders'], hidden: ['warehouse','transport'], shortcuts: { 'nav:transport': 'Ctrl+8', 'nav:deliveries': '' } });
  assert.deepEqual(Array.from(settings.order.slice(0, 3)), ['calendar','supplies','orders']); assert.deepEqual(Array.from(settings.hidden), ['warehouse']);
  assert.equal(new Set(settings.order).size, lib.NAV_ITEMS.length); assert.equal(settings.shortcuts['nav:deliveries'], 'Ctrl+8');
});
test('desktop resolution is selectable and never enables a narrow mobile layout', () => {
  const lib = load('mobileDesktop.ts');
  for (const width of [1280,1440,1920,2560]) assert(lib.desktopViewportContent(844,width).includes(`width=${width},`));
  assert(lib.desktopViewportContent(844,999).includes('width=1920,'));
});
test('ordered materials have independent typography including filters and actions', () => {
  const lib = load('uiTypography.ts'), settings = lib.normalizeTypography({ orderedMaterial: { size: 20, color: '#123456', weight: 700 }, orderedControls: { size: 15 } });
  const css = lib.typographyCss(settings);
  assert(css.includes('[data-ui-type="orderedMaterial"]')); assert(css.includes('[data-ordered-materials-view] :is(button,input,select,label)'));
  assert(css.includes('font-size:20px!important')); assert(css.includes('color:#123456!important'));
  assert.equal(settings.procurementMaterial.size, null);
});
