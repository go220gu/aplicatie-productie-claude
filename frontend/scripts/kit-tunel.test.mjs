import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { Acces } from '../../kit/lansator/acces.mjs';
const acces = proba => { const a = new Acces({ date: '/nu-exista', config: { port: 8080, probaTunel: proba, acces: { fel: 'tunel', domeniu: 'productie.firma.ro' } } }); return a; };
const jurnal = (gazda, serviciu) => `2026-12-28T00:00:00Z INF Updated to new configuration config="{\\"ingress\\":[{\\"hostname\\":\\"${gazda}\\",\\"originRequest\\":{},\\"service\\":\\"${serviciu}\\"},{\\"service\\":\\"http_status:404\\"}],\\"warp-routing\\":{\\"enabled\\":false}}" version=3`;
test('tunelul greșit configurat este explicat, nu numai semnalat', async () => {
  const a = acces('http://127.0.0.1:1');
  a.citesteRute(jurnal('productie.firma.ro', 'https://localhost:9080')); assert.match(await a.verificaTunel(), /tipul serviciului este HTTPS. Schimbă-l în HTTP/);
  a.citesteRute(jurnal('productie.firma.ro', 'http://localhost:8080')); assert.match(await a.verificaTunel(), /Trebuie să fie HTTP, cu localhost:9080/);
  a.citesteRute(jurnal('alta.firma.ro', 'http://localhost:9080')); assert.match(await a.verificaTunel(), /nu are adresa productie\.firma\.ro\. Are: alta\.firma\.ro/);
  a.citesteRute(jurnal('*.firma.ro', 'http://localhost:9080')); assert.match(await a.verificaTunel(), /nu a răspuns/);
  a.citesteRute('INF Updated to new configuration config=necunoscut'); assert.equal(a.ruteTunel.length, 1);
});
test('adresa care ajunge la aplicație este confirmată', async () => {
  let cod = 200, text = '{"produs":"vertex"}'; const s = http.createServer((q, r) => { assert.equal(q.url, '/__kit/viu'); r.writeHead(cod); r.end(text); }); await new Promise(r => s.listen(0, '127.0.0.1', r)); const a = acces(`http://127.0.0.1:${s.address().port}`);
  a.citesteRute(jurnal('productie.firma.ro', 'http://localhost:9080')); assert.equal(await a.verificaTunel(), '');
  a.ruteTunel = null; cod = 502; text = 'Bad gateway'; assert.match(await a.verificaTunel(), /Verifică în Cloudflare: tipul HTTP/); cod = 200; text = 'alt site'; assert.match(await a.verificaTunel(), /răspunde alt site/); s.closeAllConnections(); s.close();
});
