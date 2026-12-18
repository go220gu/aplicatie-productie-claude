import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const compiled = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/uiTypography.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: compiled, exports: compiled.exports });
const { normalizeTypography, typographyCss, typographyPreset, TYPOGRAPHY_ROLES } = compiled.exports;
test('personal settings inherit each unconfigured company property independently', () => {
  const global = normalizeTypography({ procurementMaterial: { size: 19, color: '#aa0033', weight: 600 }, calendarClient: { size: 21 } });
  const personal = normalizeTypography({ calendarClient: { size: 15 }, procurementMaterial: { weight: 700 } });
  const effective = compiled.exports.mergeTypography(global,personal);
  assert.equal(effective.calendarClient.size,15); assert.equal(effective.procurementMaterial.size,19); assert.equal(effective.procurementMaterial.color,'#aa0033'); assert.equal(effective.procurementMaterial.weight,700);
});
test('procurement and warehouse settings extend legacy profiles without changing existing overrides', () => {
  const settings = normalizeTypography({ calendarClient: { size: 19, color: '#123456', weight: 700 }, warehouseStock: { size: 16, color: '#335577', weight: 600 }, procurementTitle: { size: 17 } });
  assert.equal(settings.calendarClient.size, 19);
  assert.equal(settings.procurementClient.size, null);
  const css = typographyCss(settings);
  assert(css.includes('[data-ui-type="warehouseStock"]')); assert(css.includes('[data-ui-type="procurementTitle"]'));
  assert(css.includes('font-size:16px!important')); assert(css.includes('color:#335577!important'));
  assert(TYPOGRAPHY_ROLES.some(role => role.group === 'Aprovizionare'));
  assert(TYPOGRAPHY_ROLES.some(role => role.group === 'Magazie'));
});
test('defaults emit no overrides, preserving all existing status colors and density sizes', () => {
  assert.equal(typographyCss(normalizeTypography()), '');
  assert.equal(new Set(TYPOGRAPHY_ROLES.map(role => role.id)).size, TYPOGRAPHY_ROLES.length);
  assert(TYPOGRAPHY_ROLES.every(role => role.size >= role.min && role.size <= role.max));
});
test('untrusted CSS, unknown roles and invalid sizes cannot inject CSS', () => {
  const settings = normalizeTypography({ calendarClient: { size: 9999, color: '#fff;}body{display:none}', weight: 99 }, evil: { size: 14 } });
  assert.equal(typographyCss(settings), '');
  assert.equal(typographyCss({ calendarClient: { size: 14, color: 'red;background:url(evil)', weight: 600 } }).includes('evil'), false);
});
test('overrides target only selected semantic text; reset clears the override', () => {
  const settings = normalizeTypography({ calendarClient: { size: 19, color: '#AA0011', weight: 700 } });
  assert.equal(settings.calendarClient.color, '#aa0011');
  const css = typographyCss(settings);
  assert(css.includes('[data-ui-type="calendarClient"]'));
  assert(css.includes('font-size:19px!important'));
  assert(!css.includes('calendarTitle'));
  settings.calendarClient = { size: null, color: null, weight: null };
  assert.equal(typographyCss(settings), '');
});
test('preview scopes every selector and provides reference values independent of saved styles', () => {
  const css = typographyCss(normalizeTypography(), true);
  for (const rule of css.split('\n')) for (const selector of rule.split('{')[0].split(/,(?=\[)/)) assert(selector.startsWith('[data-typography-preview] '), selector);
  assert(css.includes('font-size:12px!important'));
  assert(css.includes('var(--type-auto-color,inherit)'));
});
test('presets respect per-role bounds and balanced restores native styles', () => {
  for (const preset of ['compact', 'readable']) {
    const settings = typographyPreset(preset);
    for (const role of TYPOGRAPHY_ROLES) assert(settings[role.id].size >= role.min && settings[role.id].size <= role.max);
  }
  assert.equal(typographyCss(typographyPreset('balanced')), '');
});
