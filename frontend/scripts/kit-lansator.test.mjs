// Lansatorul kitului pe baza reală: pornire, copie, restaurare, licență și păstrarea copiilor.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { pocketbase } from './fixtures/kit.mjs';
import { incarcaConfig } from '../../kit/lansator/config.mjs';
import { Server } from '../../kit/lansator/server.mjs';
import { curata } from '../../kit/lansator/copii.mjs';
import { semneaza, stareLicenta } from '../../kit/lansator/licenta.mjs';

const kit = path.resolve(import.meta.dirname, '../../kit'), radacina = fs.mkdtempSync(path.join(os.tmpdir(), 'vertex-lansator-')), date = path.join(radacina, 'date'), baza = path.join(radacina, 'versiuni/1.0.0/baza');
const produs = { nume: 'Craftelis', portImplicit: 8080, zileEvaluare: 60, cheiePublica: '' }; let s;
before(() => {
  fs.mkdirSync(baza, { recursive: true }); fs.copyFileSync(pocketbase, path.join(baza, process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase')); fs.chmodSync(path.join(baza, process.platform === 'win32' ? 'pocketbase.exe' : 'pocketbase'), 0o755);
  fs.cpSync(path.join(kit, 'pb_migrations'), path.join(baza, 'migrari'), { recursive: true }); fs.cpSync(path.join(kit, 'pb_hooks'), path.join(baza, 'reguli'), { recursive: true });
  const config = incarcaConfig(date, produs); assert.match(config.administratorBaza.parola, /^k/);
  config.administratorBaza.parola = `-d${config.administratorBaza.parola}`; // o parolă care începe cu „-” nu este luată drept opțiune
  s = new Server({ radacina, versiune: '1.0.0', date, config, produs, jurnal: () => {} }); s.pornesteAplicatia = async () => {};
});
after(async () => { await s?.inchide(); fs.rmSync(radacina, { recursive: true, force: true }); });
const clienti = async () => (await s.cere('GET', '/api/collections/clienti/records')).totalItems, adauga = nume => s.cere('POST', '/api/collections/clienti/records', { nume });

test('copia se restaurează, iar una deteriorată nu oprește aplicația', async () => {
  await s.pornesteBaza(); await adauga('Client păstrat');
  const { nume } = await s.copie('manual'), f = path.join(date, 'copii', nume); await adauga('Client de după copie');
  const rau = path.join(radacina, 'rau.zip'), octeti = fs.readFileSync(f); octeti[octeti.length >> 1] ^= 255; fs.writeFileSync(rau, octeti);
  const pid = s.copil.baza.pid; await assert.rejects(s.restaureaza(rau), e => e.cod === 400 && /deteriorat/.test(e.message)); assert.equal(s.copil.baza.pid, pid); assert.equal(await clienti(), 2);
  await s.restaureaza(f); assert.equal(await clienti(), 1); assert.deepEqual(fs.readdirSync(path.join(date, 'temporar')), []);
});
test('expirarea licenței se vede, fără să atingă datele, iar o licență modificată nu este acceptată', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519'), p = { ...produs, cheiePublica: publicKey.export({ type: 'spki', format: 'der' }).toString('base64') }, l = { tip: 'licenta', firma: 'Firmă fictivă', valabilaPana: '2027-01-31' };
  const pune = x => fs.writeFileSync(path.join(date, 'licenta.json'), JSON.stringify(x)), semnata = { ...l, semnatura: semneaza(l, privateKey.export({ type: 'pkcs8', format: 'pem' })) }, la = z => stareLicenta(date, { instalatLa: '2026-12-01T00:00:00Z' }, p, Date.parse(z));
  assert.equal(la('2026-12-20T00:00:00Z').tip, 'evaluare'); assert.equal(la('2027-02-20T00:00:00Z').tip, 'evaluare_incheiata');
  pune(semnata); assert.equal(la('2027-01-20T00:00:00Z').tip, 'activa'); assert.equal(la('2027-03-01T00:00:00Z').tip, 'expirata');
  pune({ ...semnata, valabilaPana: '2099-01-01' }); assert.equal(la('2027-01-20T00:00:00Z').tip, 'evaluare');
});
test('se păstrează ultimele copii și câte una pe lună', () => {
  const d = path.join(radacina, 'pastrare'); fs.mkdirSync(d); const nume = ['20260901-020000', '20261001-020000', '20261002-020000', ...Array.from({ length: 10 }, (_, i) => `202612${String(i + 10)}-020000`)].map((x, i) => `${i < 7 ? 'vertex' : 'craftelis'}-automata-${x}.zip`);
  for (const n of [...nume, 'alt-fisier.zip']) fs.writeFileSync(path.join(d, n), ''); curata(d, { pastreaza: 4, pastreazaLunar: 2 });
  assert.deepEqual(fs.readdirSync(d).sort(), ['alt-fisier.zip', nume[1], nume[3], ...nume.slice(-4)].sort());
});
