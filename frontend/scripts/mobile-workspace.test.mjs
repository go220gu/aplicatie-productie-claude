import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const load = file => { const exports = {}; vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/' + file, import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports }); return exports; };
test('new sidebar entry is inserted under procurement without disturbing the saved order', () => {
  const lib = load('uiCustomization.ts'), settings = lib.normalizeCustomization({ order: ['calendar','supplies','orders'], hidden: ['warehouse'] });
  assert.deepEqual(Array.from(settings.order.slice(0, 4)), ['calendar','supplies','orderedMaterials','orders']);
  assert(settings.hidden.includes('warehouse'));
  const custom = lib.normalizeCustomization({ order: ['orderedMaterials','calendar','supplies'] });
  assert.equal(custom.order[0], 'orderedMaterials');
  assert.equal(lib.NAV_ITEMS.find(item => item.id === 'orderedMaterials').zone, 'aprovizionare');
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
