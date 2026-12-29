import './ts-hooks.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clicStrain } from '../lib/gardaFerestre.ts';

test('fereastra se închide numai când apăsarea a început și s-a terminat pe fundal', () => {
  const fundal = { fundal: true }, camp = {}, buton = { fundal: false };
  assert.equal(clicStrain(fundal, fundal, fundal), false);
  assert.equal(clicStrain(fundal, camp, fundal), true, 'text selectat și dus în afara ferestrei');
  assert.equal(clicStrain(fundal, fundal, camp), true, 'apăsat afară și ridicat înăuntru');
  assert.equal(clicStrain(fundal, null, null), false, 'clic pornit de la tastatură');
  assert.equal(clicStrain(buton, camp, buton), false, 'clicurile din conținut nu sunt atinse');
});
test('regula ferestrelor este pornită pentru toată aplicația', () => assert.match(fs.readFileSync('app/layout.tsx', 'utf8'), /<GardaFerestre \/>/));

const hooks = new URL('../../kit/pb_hooks/ajutor.js', import.meta.url);
const u = (id, nume, email = '') => ({ id, email: () => email, getString: c => c === 'nume_complet' ? nume : '' }), agent = (nume, email = '') => ({ getString: c => ({ nume, email })[c] || '' });
const cont = async (conturi, a) => { const m = { exports: {} }; new Function('module', 'exports', 'require', '__hooks', fs.readFileSync(hooks, 'utf8'))(m, m.exports, () => ({}), ''); return m.exports.contulAgentului({ findRecordsByFilter: () => conturi }, a); };
test('agentul se leagă de contul lui după e-mail sau nume, dar nu ghicește între doi', async () => {
  const c = [u('a', 'Ștefan Țepeș', 'st@proba.test'), u('b', 'Ana Pop'), u('c', 'Pop Ana')];
  assert.equal(await cont(c, agent('Tepes Stefan')), 'a');
  assert.equal(await cont(c, agent('Alt nume', 'ST@proba.test')), 'a');
  assert.equal(await cont(c, agent('Ana Pop')), '');
  assert.equal(await cont(c, agent('Necunoscut')), '');
  assert.equal(await cont(c, agent('')), '');
});
test('resursele descărcate sunt numai extensia Chrome și programul Explorer', () => {
  const d = fs.readdirSync('public/downloads').filter(n => n !== 'Craftelis-Explorer.exe'); assert.deepEqual(d, ['ibee-extension']);
  const nsi = fs.readFileSync('../kit/windows/instalator.nsi', 'utf8'); assert.match(nsi, /ProtocolExplorer HKLM/); assert.match(nsi, /File "\$\{HARTA\}"/); assert.match(nsi, /DeleteRegKey HKLM "Software\\Classes\\vertex-explorer"/);
});
