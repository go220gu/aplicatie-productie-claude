import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function fixture(ok = true) {
  const saved = [], revoked = [], requests = [], timers = [], links = [];
  const testModule = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(new URL('../lib/referinteVizualeFiles.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
    exports: testModule.exports, File, FormData,
    fetch: async url => { requests.push(url); return { ok, blob: async () => new Blob(['image']) }; },
    URL: { createObjectURL: () => 'blob:local-file', revokeObjectURL: url => revoked.push(url) },
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
    document: { body: { appendChild: link => links.push(link) }, createElement: () => ({ click() { saved.push({ href: this.href, name: this.download }); }, remove() { this.removed = true; } }) },
  });
  return { ...testModule.exports, saved, revoked, requests, timers, links };
}

test('upload keeps the full original filename separately from the unique storage filename', () => {
  const api = fixture(), name = 'Schiță fațadă - Revizia 2.PDF', file = new File(['pdf'], name, { type: 'application/pdf' });
  const form = new FormData(); api.appendReferintaUploadFields(form, file);
  assert.equal(form.get('nume_original'), name);
  assert.equal(form.get('imagine').name, name);
  assert.equal(api.getReferintaDisplayName('record', 'schita_fatada_ab12cd34ef.pdf', form.get('nume_original')), name);
  assert.equal(api.getReferintaDisplayName('record', 'record_schita_ab12cd34ef.pdf'), 'schita.pdf');
});

test('cross-origin downloads preserve the original name through a local blob without changing access URLs', async () => {
  const api = fixture(), url = 'https://files.example.test/image_unique.pdf?token=example', name = 'Fațadă finală.pdf';
  await api.downloadReferintaFile(url, name);
  assert.deepEqual(api.requests, [url]);
  assert.deepEqual(api.saved, [{ href: 'blob:local-file', name }]);
  assert.equal(api.links[0].removed, true); assert.equal(api.revoked.length, 0);
  api.timers[0].callback(); assert.deepEqual(api.revoked, ['blob:local-file']);
});

test('failed downloads report failure without saving an error page or falling back to a renamed download', async () => {
  const api = fixture(false);
  await assert.rejects(api.downloadReferintaFile('https://files.example.test/private', 'original.pdf'));
  assert.equal(api.saved.length, 0); assert.equal(api.links.length, 0);
});
