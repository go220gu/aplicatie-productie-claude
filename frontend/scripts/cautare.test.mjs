import assert from 'node:assert/strict';
import test from 'node:test';
import { bazaKit } from './fixtures/kit.mjs';
import * as c from '../lib/cautare.ts';
test('o literă arată tot ce începe cu ea, cu și fără diacritice; două litere caută și în interior', async () => {
  const k = await bazaKit(); try {
  const pb = k.db;
  const nume = ['Alfa Print', 'Beta Alfa', 'Ștefan Media', 'șapte Stele', 'Sigma', 'Țiriac', 'Ana_1'];
  for (const n of nume) await pb.collection('clienti').create({ nume: n });
  const gasite = async q => (await c.cautaClienti(pb, q)).map(x => x.nume).filter(n => nume.includes(n)).sort();
  assert.deepEqual(await gasite('a'), ['Alfa Print', 'Ana_1']); assert.deepEqual(await gasite('A'), ['Alfa Print', 'Ana_1']);
  assert.deepEqual(await gasite('s'), ['Sigma', 'Ștefan Media', 'șapte Stele'].sort()); assert.deepEqual(await gasite('t'), ['Țiriac']);
  const al = (await c.cautaClienti(pb, 'al')).map(x => x.nume).filter(n => nume.includes(n)); assert.deepEqual([...al], ['Alfa Print', 'Beta Alfa']);
  assert.deepEqual(await gasite('"'), []); assert.deepEqual(await gasite('%'), []);
  } finally { await k.inchide(); }
});
test('listele încărcate deja: prima literă a oricărui cuvânt, cu începutul în față', () => {
  assert(c.seGaseste('Ana Popa', 'p')); assert(!c.seGaseste('Ana Popa', 'o')); assert(c.seGaseste('Ana Popa', 'op')); assert(c.seGaseste('Șerban', 's'));
  assert.deepEqual([...c.ordoneaza(['Ana Popa', 'Paul', 'Dan Popa'], 'p', x => x)], ['Paul', 'Ana Popa', 'Dan Popa']);
});
