import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
const exports = {}, launched = [];
const source = fs.readFileSync(new URL('../lib/explorerOpener.ts', import.meta.url), 'utf8');
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { exports, window: { location: { assign: uri => launched.push(uri) } } });

test('drive and UNC paths preserve Unicode, spaces, exclamation marks, percent signs and shell punctuation', () => {
  for (const value of [String.raw`\\FP\Fileserv\!!!New Server\Ștanțare & print (50%)\file.pdf`, String.raw`Z:\Print\A;B's [final] #1`, 'C:\\']) {
    const uri = exports.explorerUri(value);
    assert(uri.startsWith('vertex-explorer:open?path='));
    assert.equal(decodeURIComponent(uri.split('?path=')[1]), value);
    assert(!uri.includes(' ')); assert(!uri.includes('&')); assert(!uri.includes('#'));
  }
});
test('pasted Explorer quotes and forward slashes normalize without evaluating percent escapes', () => {
  assert.equal(exports.explorerPath(' "Z:/Print/Job 25" '), String.raw`Z:\Print\Job 25`);
  assert.equal(exports.explorerPath('//server/share/folder'), String.raw`\\server\share\folder`);
  assert.equal(decodeURIComponent(exports.explorerUri(String.raw`Z:\literal%22name`).split('?path=')[1]), String.raw`Z:\literal%22name`);
});
test('relative paths, executable URIs, device namespaces, ADS and injected quotes are rejected', () => {
  for (const value of ['', 'folder/file', 'C:relative', 'https://example.test', 'javascript:alert(1)', 'file:///C:/Windows', 'shell:AppsFolder', String.raw`\\?\C:\Windows`, String.raw`\\.\pipe\name`, String.raw`Z:\file.txt:stream`, 'Z:\\folder" -Install', 'Z:\\bad\nname', 'Z:\\*']) {
    assert.equal(exports.explorerUri(value), '', value);
  }
  assert.equal(exports.explorerUri('Z:\\bad\ud800'), '');
});
test('opening a valid path emits only the registered URI and never navigates for invalid input', () => {
  assert.equal(exports.openInExplorer(String.raw`Z:\Folder`), true);
  assert.equal(launched.at(-1), exports.explorerUri(String.raw`Z:\Folder`));
  const count = launched.length;
  assert.equal(exports.openInExplorer('https://example.test'), false); assert.equal(launched.length, count);
});
