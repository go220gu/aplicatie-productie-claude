// Generatorul local de imagini: descărcare reluată, verificare, pornire, cădere, oprire și ștergere, cu surse false.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Imagini, FISIERE } from '../../kit/lansator/imagini.mjs';
import { ScrieZip } from '../../kit/lansator/zip.mjs';

const sha = b => crypto.createHash('sha256').update(b).digest('hex'), dorme = ms => new Promise(r => setTimeout(r, ms));
const pana = async (f, ms = 15000) => { for (const t = Date.now() + ms; Date.now() < t; await dorme(40)) if (await f()) return; assert.fail(`Nu s-a întâmplat: ${f}`); };
const PROGRAM = `#!${process.execPath}
const http=require('http'),fs=require('fs'),a=process.argv,v=n=>a[a.indexOf(n)+1];for(const f of ['--diffusion-model','--llm','--vae'])if(!fs.existsSync(v(f)))process.exit(4);
if(fs.existsSync(__dirname+'/cade')){console.error('ggml_vulkan: failed to allocate memory');process.exit(1);}
http.createServer((q,r)=>{r.setHeader('content-type','application/json');r.end(q.url==='/v1/models'?'{"data":[]}':'{"data":[{"b64_json":"AAAA"}]}')}).listen(+v('--listen-port'),v('--listen-ip'));`;
async function lume(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'craftelis-imagini-')), date = path.join(d, 'date'), zip = path.join(d, 'p.zip'); fs.mkdirSync(date); { const z = new ScrieZip(zip); z.adauga('sd-server', Buffer.from(PROGRAM)); z.gata(); }
  const corp = { program: fs.readFileSync(zip) }; for (const f of FISIERE) corp[f.id] = crypto.randomBytes(300000);
  const modele = FISIERE.map(f => ({ ...f, marime: corp[f.id].length, sha: sha(corp[f.id]) })), nume = { program: 'sd-master-400a530-bin-Linux-Ubuntu-24.04-x86_64-vulkan.zip', model: 'flux-2-klein-4b-Q8_0.gguf', text: 'Qwen3-4B-Q8_0.gguf', vae: 'full_encoder_small_decoder.safetensors' }, cereri = [], s = { taie: 0, strica: '', amana: 0 };
  const srv = http.createServer(async (q, r) => {
    const u = q.url; cereri.push([u, q.headers.range || '']); const json = x => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(x)); };
    if (u.includes('/releases/tags/')) return json({ tag_name: 'proba', assets: [{ name: nume.program, size: corp.program.length, digest: `sha256:${sha(corp.program)}`, browser_download_url: 'https://github.com/f/program' }] });
    const id = u === '/f/program' ? 'program' : FISIERE.find(x => u === `/${x.depozit}/resolve/${x.revizie}/${nume[x.id]}`)?.id; if (!id) { r.statusCode = 404; return r.end(); }
    const de = Number(/bytes=(\d+)-/.exec(q.headers.range || '')?.[1] || 0); let b = corp[id].subarray(de); if (s.strica === id) b = Buffer.alloc(b.length); r.writeHead(de ? 206 : 200, { 'content-length': b.length });
    if (s.taie > 0 && id === 'model') { s.taie--; r.write(b.subarray(0, 100000), () => setTimeout(() => r.destroy(), 50)); return; } if (s.amana) { r.write(b.subarray(0, 1000)); await dorme(s.amana); return r.end(b.subarray(1000)); } r.end(b);
  }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const fals = (a, o) => { const u = new URL(a); return fetch(u.hostname === '127.0.0.1' ? a : `http://127.0.0.1:${srv.address().port}${u.pathname}${u.search}`, o); };
  const port = await new Promise(r => { const x = net.createServer().listen(0, '127.0.0.1', () => { const p = x.address().port; x.close(() => r(p)); }); });
  const scris = [], jurnal = [], server = { radacina: path.join(d, 'app'), date, config: {}, copil: {}, oprire: false, jurnal: m => jurnal.push(m), notaProcese() {}, async cere(m, c, x) { if (m === 'GET') return { items: scris.length ? [{ id: 'r1', setari: scris.at(-1).setari }] : [] }; scris.push(x); }, async opresteCopil(n) { const p = this.copil[n]; if (!p) return; p.asteptat = true; const g = new Promise(r => p.once('exit', r)); p.kill(); await g; this.copil[n] = null; } };
  const nou = () => new Imagini(server, { fetch: fals, port, rabdare: 1, modele, amprente: [sha(corp.program)] }), g = nou(); g.placaCitita = Promise.resolve(null); t.after(async () => { server.oprire = true; await server.opresteCopil('imagini'); srv.closeAllConnections(); srv.close(); fs.rmSync(d, { recursive: true, force: true }); });
  return { d, g, nou, s, cereri, corp, nume, server, scris, jurnal, dosar: path.join(d, 'AI', 'Imagini noi') };
}
test('instalarea reia descărcarea întreruptă, pornește programul și notează adresa', async t => {
  const { g, s, cereri, corp, nume, scris, dosar, server } = await lume(t); s.taie = 2;
  const p = await g.pregatire(dosar); assert.equal(p.fisiere.length, 4); assert.equal(p.ramas, p.total); assert(p.liber > 0);
  const r = await g.instaleaza({ dosar }); assert.equal(r.neterminat, true); assert.equal(r.lucru.fisiere.length, 4); await assert.rejects(g.instaleaza({ dosar }), /deja pornită/);
  await pana(() => g.stareProgram === 'merge'); assert.equal(g.stare().instalat, true); assert.equal(g.lucru, null);
  for (const id of ['model', 'text', 'vae']) assert(fs.readFileSync(path.join(dosar, nume[id])).equals(corp[id]), id); assert.deepEqual(fs.readdirSync(dosar).sort(), ['craftelis-imagini-program', nume.vae, nume.model, nume.text].sort());
  assert.deepEqual(cereri.filter(c => c[0].endsWith(nume.model)).map(c => c[1]).map(x => x !== ''), [false, true, true]); assert.equal(scris.at(-1).setari.local.imagini, g.adresa);
  assert.deepEqual([(await g.proba()).imagine], ['data:image/jpeg;base64,AAAA']);
  await g.opreste(); assert.equal(g.stare().stare, 'oprit'); assert.equal(g.stare().singur, false); assert.equal(server.copil.imagini, null); await g.porneste(); await pana(() => g.stareProgram === 'merge'); assert.equal(g.stare().singur, true);
  fs.writeFileSync(path.join(dosar, 'ale-mele.txt'), 'x'); await g.sterge(); assert.deepEqual(fs.readdirSync(dosar), ['ale-mele.txt']); assert.equal(server.config.imagini, undefined); assert.equal(scris.at(-1).setari.local.imagini, '');
});
test('un fișier stricat nu se folosește, iar continuarea îl ia din nou', async t => {
  const { g, s, nume, dosar } = await lume(t); s.strica = 'text'; await g.instaleaza({ dosar }); await pana(() => g.lucru?.eroare); assert.match(g.lucru.eroare, /descărcat greșit/); assert.equal(fs.existsSync(path.join(dosar, nume.text)), false); assert.equal(g.stareProgram, 'oprit');
  s.strica = ''; await g.instaleaza(); await pana(() => g.stareProgram === 'merge');
});
test('oprirea descărcării păstrează ce s-a luat; repornirea serverului o continuă numai dacă nu a oprit-o omul', async t => {
  const { g, nou, s, server, dosar } = await lume(t); s.amana = 400; await g.instaleaza({ dosar }); await dorme(100); await g.intrerupe(); assert.equal(g.lucru, null); assert.deepEqual([g.stare().neterminat, g.stare().instalat], [true, false]);
  const h = nou(); h.placaCitita = Promise.resolve(null); h.laPornire(); await dorme(50); assert.equal(h.lucru, null); s.amana = 0; server.config.imagini.pauza = undefined; h.laPornire(); await pana(() => h.stareProgram === 'merge');
});
test('fișierele deja descărcate de om se folosesc și nu se șterg', async t => {
  const { g, cereri, corp, nume, dosar } = await lume(t); fs.mkdirSync(dosar, { recursive: true }); fs.writeFileSync(path.join(dosar, nume.model), corp.model); await g.instaleaza({ dosar }); await pana(() => g.stareProgram === 'merge'); assert.equal(cereri.some(c => c[0].endsWith(nume.model)), false); await g.sterge(); assert.deepEqual(fs.readdirSync(dosar), [nume.model]);
  fs.writeFileSync(path.join(dosar, nume.model), 'altceva'); await g.instaleaza({ dosar }); await pana(() => g.lucru?.eroare); assert.match(g.lucru.eroare, /alt fișier/); assert.equal(fs.readFileSync(path.join(dosar, nume.model), 'utf8'), 'altceva');
});
test('o cădere la pornire se explică și nu se repetă la nesfârșit; dosarele nepotrivite se refuză', async t => {
  const { g, d, dosar, server } = await lume(t); for (const [x, m] of [['', /Alege dosarul/], ['/', /discul întreg/], [server.date, /separat/], ['relativ', /Alege dosarul/], ['/proc/craftelis', /nu are voie/]]) await assert.rejects(g.instaleaza({ dosar: x }), m, x);
  await g.instaleaza({ dosar }); await pana(() => g.stareProgram === 'merge'); await g.opreste(); const cade = path.join(dosar, 'craftelis-imagini-program', 'cade'); fs.writeFileSync(cade, ''); await g.porneste(); await pana(() => g.stareProgram === 'eroare'); assert.match(g.eroare, /memorie/); await dorme(200); assert.equal(g.stareProgram, 'eroare');
  fs.rmSync(cade); await g.porneste(); await pana(() => g.stareProgram === 'merge'); await g.opreste(); fs.renameSync(dosar, path.join(d, 'mutat')); await assert.rejects(g.porneste(), /nu este disponibil/);
});
test('un program pornit din fereastra lui se recunoaște și nu se oprește de aici', async t => {
  const { g, dosar } = await lume(t); await g.instaleaza({ dosar }); await pana(() => g.stareProgram === 'merge'); await g.opreste();
  const alt = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end('{"data":[]}'); }); await new Promise(r => alt.listen(g.port, '127.0.0.1', r)); await g.porneste(); assert.deepEqual([g.stare().stare, g.stare().extern], ['merge', true]); await assert.rejects(g.opreste(), /fereastra/); alt.closeAllConnections(); await new Promise(r => alt.close(r)); assert.equal((await g.stareProaspata()).stare, 'oprit');
});
