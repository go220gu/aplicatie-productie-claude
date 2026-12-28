import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
// Fișa deschisă direct pe o filă (?sectiune=articole) pune fila dintr-un efect: o funcție nouă la fiecare desenare pornea o buclă care bloca pagina.
const incarca = react => { const m = { exports: {} }; vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../components/OrderSheetTabs.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, { module: m, exports: m.exports, require: n => n === 'react' ? react : {} }); return m.exports; };
test('fila cerută din adresă se deschide fără buclă și lasă schimbarea manuală', () => {
  let stare, memo, desenari = 0, schimbata = false;
  const react = { useState: i => { stare ??= i; return [stare, v => { const n = typeof v === 'function' ? v(stare) : v; if (n !== stare) { stare = n; schimbata = true; } }]; }, useCallback: (f, d) => { if (!memo || d.some((x, i) => x !== memo.d[i])) memo = { f, d }; return memo.f; } };
  const { useOrderSheetSection: sectiune } = incarca(react); let dep, hook;
  const deseneaza = (id, dinAdresa) => { do { schimbata = false; assert.ok(++desenari < 20, 'buclă de redesenare'); hook = sectiune(id); if (!schimbata && dep !== hook.setSection) { dep = hook.setSection; if (dinAdresa) hook.setSection(dinAdresa); } } while (schimbata); return hook.section; };
  assert.equal(deseneaza('a', 'articole'), 'articole'); hook.setSection('fisiere'); assert.equal(deseneaza('a', 'articole'), 'fisiere'); assert.equal(deseneaza('b'), 'general');
});
