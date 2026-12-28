import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { puneDeoparte, stergeTot } from '../../kit/curatenie.mjs';
test('„Fresh install” pune datele deoparte fără să le șteargă', () => {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'curatenie-')), baze = ['Craftelis', 'Vertex'].map(n => path.join(r, n)), acum = new Date('2026-01-02T03:04:05Z');
  fs.mkdirSync(path.join(baze[0], 'pb_data'), { recursive: true }); fs.writeFileSync(path.join(baze[0], 'pb_data/data.db'), 'baza');
  const [nou] = puneDeoparte(baze, acum); assert.ok(!fs.existsSync(baze[0])); assert.equal(path.basename(nou), 'Craftelis-old-20260102030405'); assert.equal(fs.readFileSync(path.join(nou, 'pb_data/data.db'), 'utf8'), 'baza'); assert.deepEqual(puneDeoparte(baze, acum), []);
  fs.mkdirSync(baze[0]); fs.writeFileSync(path.join(baze[0], 'x'), ''); assert.match(puneDeoparte(baze, acum)[0], /-old-20260102030405-2$/);
});
const T = () => fs.mkdtempSync(path.join(os.tmpdir(), 'curatenie-')), scrie = (...p) => { const f = path.join(...p.slice(0, -1)); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, p.at(-1)); };
test('ștergerea completă ia baza, setările și copiile, dar nu dosarele alese de firmă sau fișiere străine', () => {
  const r = T(), b = path.join(r, 'Craftelis'), nou = path.join(r, 'disc-d/Date'), comenzi = path.join(nou, 'Comenzi'), copii2 = path.join(r, 'disc-e/Copii'), vecin = path.join(r, 'Craftelis-old-poze');
  scrie(b, 'config.json', '{"port":8080}'); scrie(b, 'mutat.txt', nou); scrie(b, 'pb_data-inainte-de-mutare-123/data.db', 'x'); scrie(r, 'Craftelis-old-20260102030405', 'pb_data/data.db', 'x');
  scrie(nou, 'config.json', JSON.stringify({ port: 8080, copii: { dosarSuplimentar: copii2 }, stocare: { locuri: [{ tip: 'dosar', cale: comenzi }, { tip: 'google', cale: 'Comenzi' }] } })); scrie(nou, 'pb_data/data.db', 'x'); scrie(nou, 'copii/craftelis-1.zip', 'x'); scrie(comenzi, '000873/desen.pdf', 'desen'); scrie(nou, 'poze.txt', 'străin'); scrie(copii2, 'craftelis-1.zip', 'copie'); scrie(vecin, 'a.txt', 'a');
  const x = stergeTot([b, path.join(r, 'Vertex')]); assert.deepEqual(fs.readdirSync(b).sort(), ['config.json', 'mutat.txt'], 'trimiterea rămâne cât timp dosarul mutat nu este gol'); assert.ok(!fs.existsSync(path.join(r, 'Craftelis-old-20260102030405'))); assert.deepEqual(fs.readdirSync(nou).sort(), ['Comenzi', 'poze.txt']); assert.equal(fs.readFileSync(path.join(comenzi, '000873/desen.pdf'), 'utf8'), 'desen'); assert.ok(fs.existsSync(path.join(copii2, 'craftelis-1.zip'))); assert.ok(fs.existsSync(path.join(vecin, 'a.txt'))); assert.deepEqual(x.ramase, [nou, b]); assert.deepEqual(x.pastrate.sort(), [comenzi, copii2].sort());
});
test('un dosar care nu este sigur al aplicației nu se atinge', () => {
  const r = T(), b = path.join(r, 'Craftelis'), strain = path.join(r, 'Documente'); scrie(strain, 'copii/poza.jpg', 'x'); scrie(b, 'config.json', '{"port":1}'); scrie(b, 'mutat.txt', strain); let x = stergeTot([b]); assert.ok(fs.existsSync(path.join(strain, 'copii/poza.jpg'))); assert.ok(x.ramase.includes(strain));
  // Discul cu datele mutate este deconectat: se raportează, iar trimiterea rămâne pentru o nouă încercare.
  const c = path.join(r, 'C/Craftelis'), lipsa = path.join(r, 'lipsa'); scrie(c, 'mutat.txt', lipsa); x = stergeTot([c]); assert.ok(x.ramase.includes(lipsa)); assert.ok(fs.existsSync(path.join(c, 'mutat.txt')));
  // Configurare ilizibilă: nu se știe ce trebuie păstrat, deci nu se șterge nimic din dosar.
  const d = path.join(r, 'D/Craftelis'); scrie(d, 'config.json', '{stricat'); scrie(d, 'pb_data/data.db', 'x'); x = stergeTot([d]); assert.ok(fs.existsSync(path.join(d, 'pb_data/data.db'))); assert.deepEqual(x.ramase, [d]);
  // Dosarul comenzilor chiar în „copii”, sau o legătură spre alt loc: originalele rămân.
  const e = path.join(r, 'E/Craftelis'), afara = path.join(r, 'afara'); scrie(e, 'config.json', JSON.stringify({ port: 1, stocare: { locuri: [{ cale: path.join(e, 'copii/Comenzi') }] } })); scrie(e, 'copii/Comenzi/a.pdf', 'a'); scrie(afara, 'b.txt', 'b'); fs.symlinkSync(afara, path.join(e, 'harta')); stergeTot([e]); assert.ok(fs.existsSync(path.join(e, 'copii/Comenzi/a.pdf'))); assert.ok(fs.existsSync(path.join(afara, 'b.txt'))); assert.deepEqual(stergeTot([path.join(r, 'nimic')]), { sterse: [], ramase: [], pastrate: [] });
});
test('fără dosare străine, nu rămâne nimic, nici după mutarea pe alt disc', () => {
  const r = T(), b = path.join(r, 'Craftelis'), nou = path.join(r, 'disc-d'); scrie(b, 'config.json', '{"port":1}'); scrie(b, 'mutat.txt', nou); scrie(b, 'jurnale/x.log', ''); scrie(nou, 'config.json', '{"port":1}'); scrie(nou, 'pb_data/data.db', 'x');
  const x = stergeTot([b]); assert.deepEqual(x.ramase, []); assert.deepEqual(fs.readdirSync(r), []);
  const c = path.join(r, 'C'), comenzi = path.join(c, 'Comenzi'); scrie(c, 'config.json', JSON.stringify({ port: 1, stocare: { locuri: [{ cale: comenzi }] } })); scrie(comenzi, 'a.pdf', 'a'); scrie(c, 'pb_data/data.db', 'x');
  assert.deepEqual(stergeTot([c]), { sterse: [c], ramase: [], pastrate: [comenzi] }); assert.deepEqual(fs.readdirSync(c), ['Comenzi']); assert.ok(fs.existsSync(path.join(comenzi, 'a.pdf')));
});
