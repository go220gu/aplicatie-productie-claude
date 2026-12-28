import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { puneDeoparte } from '../../kit/curatenie.mjs';
test('„Fresh install” pune datele deoparte fără să le șteargă', () => {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'curatenie-')), baze = ['Craftelis', 'Vertex'].map(n => path.join(r, n)), acum = new Date('2026-01-02T03:04:05Z');
  fs.mkdirSync(path.join(baze[0], 'pb_data'), { recursive: true }); fs.writeFileSync(path.join(baze[0], 'pb_data/data.db'), 'baza');
  const [nou] = puneDeoparte(baze, acum); assert.ok(!fs.existsSync(baze[0])); assert.equal(path.basename(nou), 'Craftelis-old-20260102030405'); assert.equal(fs.readFileSync(path.join(nou, 'pb_data/data.db'), 'utf8'), 'baza'); assert.deepEqual(puneDeoparte(baze, acum), []);
  fs.mkdirSync(baze[0]); fs.writeFileSync(path.join(baze[0], 'x'), ''); assert.match(puneDeoparte(baze, acum)[0], /-old-20260102030405-2$/);
});
