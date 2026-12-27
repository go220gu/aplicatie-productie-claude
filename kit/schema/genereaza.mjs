// colectii.json + reguli.mjs + date-initiale.mjs  ->  kit/pb_migrations/1800000000_versiunea_1_0.js
// Rulare: node kit/schema/genereaza.mjs [--verifica]
import fs from 'node:fs';
import { REGULI, REGULI_PROPRII } from './reguli.mjs';
import { DATE_INITIALE } from './date-initiale.mjs';
const aici = p => new URL(p, import.meta.url), destinatie = aici('../pb_migrations/1800000000_versiunea_1_0.js');
const colectii = JSON.parse(fs.readFileSync(aici('./colectii.json')));
const CHEI = ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule', 'manageRule', 'authRule'];
for (const c of colectii) {
  delete c.created; delete c.updated;
  const r = REGULI[c.name];
  if (!r && !REGULI_PROPRII.includes(c.name)) throw Error(`Colecția ${c.name} nu are reguli de acces.`);
  if (r) for (const cheie of CHEI) if (cheie in r) c[cheie] = r[cheie];
  for (const cheie of CHEI) if (c[cheie] === '' ) throw Error(`${c.name}.${cheie} este public.`);
  if (c.name === 'users') {
    c.fields.find(f => f.name === 'email').required = false;
    c.passwordAuth = { enabled: true, identityFields: ['login_name', 'email'] };
    const index = "CREATE UNIQUE INDEX idx_users_login_name ON users (login_name COLLATE NOCASE) WHERE login_name != ''";
    c.indexes = [...c.indexes.filter(i => !i.includes('idx_users_login_name')), index];
    c.oauth2 = { enabled: false }; c.otp = { enabled: false }; c.mfa = { enabled: false }; c.authAlert = { enabled: false };
  }
  if (c.name === 'app_settings') { const p = c.fields.find(f => f.name === 'nas_password'); if (p) p.hidden = true; }
  if (c.name === 'materiale') c.fields.find(f => f.name === 'unitate_masura').values = ['mp', 'ml', 'buc', 'set', 'foi', 'kg', 'l', 'rola'];
}
const text = `/// <reference path="../pb_data/types.d.ts" />
// GENERAT de kit/schema/genereaza.mjs. Nu modifica manual: schimbările de după 1.0 se adaugă ca migrări noi.
migrate((app) => {
  const colectii = ${JSON.stringify(colectii)};
  const date = ${JSON.stringify(DATE_INITIALE)};
  app.importCollections(colectii, false);
  const s = app.settings();
  s.batch.enabled = true; s.batch.maxRequests = 200; s.batch.timeout = 10;
  s.logs.maxDays = 14;
  app.save(s);
  for (const nume of Object.keys(date)) {
    if (app.countRecords(nume) > 0) continue;
    const colectie = app.findCollectionByNameOrId(nume);
    for (const rand of date[nume]) app.save(new Record(colectie, rand));
  }
}, (app) => { throw new Error('Versiunea 1.0 este punctul de plecare; pentru revenire folosește o copie de siguranță.'); });
`;
if (process.argv.includes('--verifica')) { if (fs.readFileSync(destinatie, 'utf8') !== text) { console.error('Migrarea nu corespunde schemei. Rulează node kit/schema/genereaza.mjs'); process.exit(1); } }
else fs.writeFileSync(destinatie, text);
console.log(`${colectii.length} colecții`);
