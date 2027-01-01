// Generatorul local de imagini: descarcă programul și modelul în dosarul ales, îl pornește, îl oprește și îl șterge.
import { spawn, spawnSync, execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { WINDOWS, salveazaConfig } from './config.mjs';
import { extrage } from './zip.mjs';

const eroare = (mesaj, cod = 400) => Object.assign(Error(mesaj), { cod }), dorme = ms => new Promise(r => setTimeout(r, ms));
const PORT = 8368, PROGRAM = 'craftelis-imagini-program', PROGRAM_SURSA = { depozit: 'leejet/stable-diffusion.cpp', versiune: 'master-1352-400a530', amprente: [
  '5418d1f04722f90dcbe6355371769899b677ada42e02af088ad62c6f86093b54', 'fe20366827d357c00797eebb58244dddab7fd9a348d70090c3871004c320f38d', '8deed846e8ca3d3aff009f64bbde37b23719b9484e8fd091382640bfecce694a',
  '371de58a09cde25469771796e8d7fdd49d81d902bd8c722ec7bf110aa2abb4ef', '62a5d3f3913ec80cda499c2d2bd52e6d2e49eff6aa021dfbb2a5aa2bb8193d61',
] };
export const ADRESA = `http://127.0.0.1:${PORT}`;
/** Toate au licență Apache 2.0, deci se pot folosi într-o firmă. Varianta 9B a modelului nu intră aici: licența ei nu permite. */
export const FISIERE = [
  { id: 'model', nume: 'FLUX.2 klein 4B', depozit: 'leejet/FLUX.2-klein-4B-GGUF', revizie: '3b1f5a9dc3abb32238b053aeb3d823c30afdacbd', fisier: 'flux-2-klein-4b-Q8_0.gguf', marime: 4300629440, sha: '0bba6951258ec8f92d51114a8fa13e66828297bfff58a738f52729b3ef66fa28' },
  { id: 'text', nume: 'Qwen3 4B', depozit: 'unsloth/Qwen3-4B-GGUF', revizie: '22c9fc8a8c7700b76a1789366280a6a5a1ad1120', fisier: 'Qwen3-4B-Q8_0.gguf', marime: 4280405792, sha: 'eed555233267a33c7e8ee31682762cc7751b3f6d224039086e0e846f05fffa5d' },
  { id: 'vae', nume: 'FLUX.2 small decoder', depozit: 'black-forest-labs/FLUX.2-small-decoder', revizie: 'a3efc24f613ef42d9428af62fdbd6f5fd8856c4a', fisier: 'full_encoder_small_decoder.safetensors', marime: 249519092, sha: 'ea4273f02d1fafbf8e1d1c2cf6018ed8748652eb0bf34f2dd91171f16f15ab62' },
];
const VARIANTE = WINDOWS
  ? { nvidia: [/^sd-.*-bin-win-cuda\d+-x64\.zip$/, /^cudart-sd-bin-win-.*-x64\.zip$/], orice: [/^sd-.*-bin-win-vulkan-x64\.zip$/] }
  : { nvidia: [/^sd-.*-bin-Linux-.*-x86_64-cuda\d+\.zip$/], orice: [/^sd-.*-bin-Linux-.*-x86_64-vulkan\.zip$/] };
const gb = n => `${(n / 1e9).toFixed(1).replace('.', ',')} GB`;

export class Imagini {
  constructor(server, { fetch = globalThis.fetch, port = PORT, rabdare = 1000, modele = FISIERE, amprente = PROGRAM_SURSA.amprente } = {}) { Object.assign(this, { server, fetch, port, rabdare, modele, amprente }); this.adresa = `http://127.0.0.1:${port}`; this.lucru = null; this.stareProgram = 'oprit'; this.eroare = ''; this.linii = []; this.cadere = []; }
  get conf() { return this.server.config.imagini || null; }
  scrie(c) { if (c) this.server.config.imagini = c; else delete this.server.config.imagini; salveazaConfig(this.server.date, this.server.config); }
  get disponibil() { return process.arch === 'x64' && ['win32', 'linux'].includes(process.platform); }

  /** Placa NVIDIA primește varianta ei de program, mai rapidă; oricare alta merge prin Vulkan. */
  async placa() {
    this.placaCitita ??= new Promise(r => execFile('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 10e3 }, (e, t) => { const [nume, mb] = String(e ? '' : t).split('\n')[0].split(',').map(x => x.trim()); r(nume ? { nume, gb: Math.round(Number(mb) / 1024) || 0 } : null); }));
    return this.placaCitita;
  }
  /** Direct pe discul cu cel mai mult loc; acolo are voie să scrie și serviciul Windows, spre deosebire de Desktop sau Documente. */
  propus() {
    if (!WINDOWS) return path.join(path.dirname(this.server.date), 'craftelis-imagini');
    const d = 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(x => { try { const s = fs.statfsSync(`${x}:\\`); return { x, liber: s.bavail * s.bsize }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.liber - a.liber)[0];
    return `${d?.x || 'C'}:\\Craftelis Imagini AI`;
  }
  liber(dosar) { let d = path.resolve(dosar); while (!fs.existsSync(d) && path.dirname(d) !== d) d = path.dirname(d); try { const s = fs.statfsSync(d); return s.bavail * s.bsize; } catch { return null; } }

  async json(adresa) {
    let r; try { r = await this.fetch(adresa, { headers: { accept: 'application/json', 'user-agent': 'instalare-imagini' }, signal: AbortSignal.timeout(20e3) }); } catch { throw eroare(`Nu pot ajunge la ${new URL(adresa).hostname}. Verifică internetul serverului sau firewallul firmei.`, 502); }
    if (!r.ok) throw Object.assign(eroare(`${new URL(adresa).hostname} a răspuns ${r.status}. Încearcă din nou peste câteva minute.`, 502), { http: r.status }); return r.json();
  }
  /** Modelele sunt fixate la o revizie și o amprentă verificate de noi; programul, la versiunea și amprentele de mai sus. */
  async catalog(varianta) {
    const r = await this.json(`https://api.github.com/repos/${PROGRAM_SURSA.depozit}/releases/tags/${PROGRAM_SURSA.versiune}`);
    const program = VARIANTE[varianta].map(alege => { const a = (r.assets || []).find(x => alege.test(x.name)); if (!a || !this.amprente.includes(String(a.digest || '').replace(/^sha256:/, ''))) throw eroare('Programul de imagini nu mai este publicat în forma cunoscută. Actualizează Craftelis.', 502); return { id: 'program', nume: 'Programul de imagini', fisier: a.name, marime: a.size, sha: a.digest.slice(7), adresa: a.browser_download_url }; });
    const modele = this.modele.map(({ depozit, revizie, ...f }) => ({ ...f, adresa: `https://huggingface.co/${depozit}/resolve/${revizie}/${f.fisier}` }));
    return { versiune: r.tag_name, fisiere: [...program, ...modele] };
  }
  async varianta(ceruta) { return Object.hasOwn(VARIANTE, ceruta || '') ? ceruta : await this.placa() ? 'nvidia' : 'orice'; }
  async pregatire(dosar) {
    const d = dosar || this.propus(), v = await this.varianta(), c = await this.catalog(v), ramas = c.fisiere.filter(f => !this.are(d, f)).reduce((s, f) => s + f.marime, 0);
    return { dosar: d, liber: this.liber(d), total: c.fisiere.reduce((s, f) => s + f.marime, 0), ramas, necesar: this.necesar(c.fisiere, d), placa: await this.placa(), fisiere: c.fisiere.map(({ nume, fisier, marime }) => ({ nume, fisier, marime })) };
  }
  are(dosar, f) { try { return f.id !== 'program' && fs.statSync(path.join(dosar, f.fisier)).size === f.marime; } catch { return false; } }
  necesar(fisiere, dosar) { return Math.ceil(fisiere.reduce((s, f) => { if (f.id === 'program') return s + f.marime * 3; if (this.are(dosar, f)) return s; let am = 0; try { am = fs.statSync(path.join(dosar, `${f.fisier}.partial`)).size; } catch { /* încă nimic */ } return s + Math.max(0, f.marime - am); }, 5e8)); }

  pregatesteDosar(dosar) {
    const t = String(dosar || '').trim(); if (!path.isAbsolute(t)) throw eroare('Alege dosarul în care se descarcă fișierele.'); const d = path.resolve(t); if (/^(\\\\|\/\/)/.test(d)) throw eroare('Alege un disc al serverului, nu unul din rețea.');
    if (path.parse(d).root === d) throw eroare('Alege sau creează un dosar, nu discul întreg.');
    for (const x of [this.server.radacina, this.server.date]) { const r = path.relative(x, d); if (!r || !r.startsWith('..') && !path.isAbsolute(r)) throw eroare('Alege un dosar separat de cel al aplicației și de cel cu datele ei.'); }
    // Treaptă cu treaptă: crearea recursivă din Node se poate bloca pe un disc care nu acceptă dosare.
    try { const lipsa = []; for (let x = d; !fs.existsSync(x); x = path.dirname(x)) { if (path.dirname(x) === x) throw Error('Discul nu există.'); lipsa.unshift(x); } for (const x of lipsa) fs.mkdirSync(x); const p = path.join(d, '.craftelis-proba'); fs.writeFileSync(p, ''); fs.rmSync(p); } catch { throw eroare(`Aplicația nu are voie să scrie în ${d}. Alege un dosar nou direct pe disc${WINDOWS ? `, de exemplu ${this.propus()}` : ''}.`); }
    return d;
  }
  async instaleaza({ dosar, varianta } = {}) {
    if (!this.disponibil) throw eroare('Instalarea automată merge numai pe Windows și Linux pe 64 de biți.'); if (this.lucru && !this.lucru.eroare) throw eroare('Descărcarea este deja pornită.', 409);
    const oprire = new AbortController(), l = this.lucru = { pas: 'pregatire', fisiere: [], gata: 0, total: 0, viteza: 0, eroare: '', oprire };
    try {
      const d = this.pregatesteDosar(dosar || this.conf?.dosar), v = await this.varianta(varianta || this.conf?.varianta), c = await this.catalog(v), liber = this.liber(d), necesar = this.necesar(c.fisiere, d);
      if (liber !== null && liber < necesar) throw eroare(`Pe discul ales sunt liberi ${gb(liber)}, dar este nevoie de ${gb(necesar)}. Eliberează spațiu sau alege alt disc.`);
      if (this.conf && !this.conf.neterminat && this.conf.dosar !== d) throw eroare('Imaginile locale sunt deja instalate în alt dosar. Șterge-le întâi de acolo.', 409);
      await this.opreste(false); this.scrie({ pornit: true, ...this.conf, dosar: d, varianta: v, neterminat: true, pauza: undefined }); this.lucru = l; l.pas = 'descarcare'; l.fisiere = c.fisiere.map(f => ({ ...f, gata: 0, stare: 'asteapta' })); l.total = c.fisiere.reduce((s, f) => s + f.marime, 0);
      l.gataLucru = this.descarcaTot(l, d, v, c.versiune).catch(e => { if (this.lucru !== l) return; if (oprire.signal.aborted) { this.lucru = null; return; } l.eroare = e.cod ? e.message : e.code === 'ENOSPC' ? 'Discul s-a umplut. Eliberează spațiu și continuă descărcarea.' : 'Descărcarea s-a întrerupt. Continuă de unde a rămas.'; this.server.jurnal(`[imagini] ${e.message}`); });
    } catch (e) { this.lucru = null; throw e; }
    return this.stare();
  }
  async descarcaTot(l, dosar, varianta, versiune) {
    const ale = new Set(this.conf.descarcate || []), t0 = { la: Date.now(), gata: 0 }, ceas = setInterval(() => { const acum = Date.now(); l.viteza = Math.max(0, (l.gata - t0.gata) / (acum - t0.la) * 1000); t0.la = acum; t0.gata = l.gata; }, 3000);
    try {
      for (const f of l.fisiere) {
        const tinta = path.join(dosar, f.fisier), inainte = l.gata, spune = n => { f.gata = n; l.gata = inainte + n; };
        if (!fs.existsSync(tinta) || fs.statSync(tinta).size !== f.marime || await this.amprenta(tinta, l) !== f.sha) { if (fs.existsSync(tinta) && !ale.has(f.fisier)) throw eroare(`În dosar există deja un alt fișier numit ${f.fisier}. Mută-l sau alege alt dosar.`, 409); ale.add(f.fisier); this.scrie({ ...this.conf, descarcate: [...ale] }); f.stare = 'descarca'; await this.descarca(f, tinta, l, spune); }
        f.stare = 'gata'; spune(f.marime);
      }
      l.pas = 'despachetare'; const prog = path.join(dosar, PROGRAM), arhive = l.fisiere.filter(f => f.id === 'program'); fs.rmSync(prog, { recursive: true, force: true }); fs.mkdirSync(prog);
      // Fișierele care se execută nu pot fi înlocuite de alte conturi de pe calculator.
      if (WINDOWS) spawnSync('icacls', [prog, '/inheritance:r', '/grant:r', '*S-1-5-19:(OI)(CI)F', '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F', '*S-1-5-32-545:(OI)(CI)RX', '/Q'], { windowsHide: true });
      for (const f of arhive) await extrage(path.join(dosar, f.fisier), prog, { limita: 12e9, legaturi: true });
      for (const f of arhive) { fs.rmSync(path.join(dosar, f.fisier), { force: true }); ale.delete(f.fisier); }
      const exe = this.cauta(prog); if (!exe) throw eroare('Arhiva programului nu conține sd-server. Încearcă din nou.'); if (!WINDOWS) fs.chmodSync(path.join(prog, exe), 0o755);
      l.oprire.signal.throwIfAborted();
      this.scrie({ ...this.conf, neterminat: undefined, versiune, varianta, descarcate: [...ale], exe: path.join(PROGRAM, exe), ...Object.fromEntries(FISIERE.map(f => [f.id, l.fisiere.find(x => x.id === f.id).fisier])) });
      if (WINDOWS) fs.writeFileSync(path.join(dosar, 'porneste-imagini.bat'), ['@echo off', 'title Craftelis - imagini AI', 'cd /d "%~dp0"', `"${this.conf.exe}" ${this.argumente('.').map(a => /^-|^[\d.]+$/.test(a) ? a : `"${a}"`).join(' ')}`, 'pause', ''].join('\r\n'));
      this.server.jurnal(`[imagini] Instalat în ${dosar} (${versiune}, ${varianta}).`); this.lucru = null;
    } finally { clearInterval(ceas); }
    await this.leaga(true).catch(e => this.server.jurnal(`[imagini] Adresa nu a putut fi notată: ${e.message}`)); await this.porneste().catch(() => {});
  }
  cauta(d) { const n = WINDOWS ? 'sd-server.exe' : 'sd-server'; return fs.readdirSync(d, { recursive: true }).map(String).find(x => path.basename(x) === n); }
  async amprenta(fisier, l) { if (l) l.verifica = path.basename(fisier); const h = crypto.createHash('sha256'); try { await pipeline(fs.createReadStream(fisier, { highWaterMark: 4 << 20 }), h, { signal: l?.oprire.signal }); return h.digest('hex'); } finally { if (l) l.verifica = ''; } }
  /** Continuă de unde a rămas, chiar și după repornirea calculatorului; la sfârșit amprenta trebuie să fie cea publicată. */
  async descarca(f, tinta, l, spune) {
    const partial = `${tinta}.partial`, are = () => { try { return fs.statSync(partial).size; } catch { return 0; } }; let greseli = 0;
    for (let de = are(); de < f.marime; de = are()) {
      const ceas = new AbortController(); let t; const viu = () => { clearTimeout(t); t = setTimeout(() => ceas.abort(Error('Nu mai vin date.')), 60e3); }, semnal = AbortSignal.any([ceas.signal, l.oprire.signal]); viu();
      try {
        const r = await this.fetch(f.adresa, { headers: { 'accept-encoding': 'identity', ...(de ? { range: `bytes=${de}-` } : {}) }, signal: semnal }); if (r.status === 416) { fs.rmSync(partial, { force: true }); throw Error('Sursa nu poate continua fișierul.'); } if (!r.ok || !r.body) throw Object.assign(Error(`${new URL(f.adresa).hostname} a răspuns ${r.status}`), { refuz: [401, 403, 404, 410].includes(r.status) });
        let n = r.status === 206 ? de : 0; spune(n);
        await pipeline(Readable.fromWeb(r.body), new Transform({ transform(b, _, gata) { n += b.length; viu(); spune(Math.min(n, f.marime)); gata(n > f.marime ? Error('Fișier mai mare decât cel publicat.') : null, b); } }), fs.createWriteStream(partial, { flags: r.status === 206 ? 'a' : 'w' }), { signal: semnal });
      } catch (e) {
        l.oprire.signal.throwIfAborted(); if (e.code === 'ENOSPC') throw e; if (e.refuz) throw eroare(`${f.nume} nu mai poate fi descărcat de la sursa lui (${e.message}). Actualizează Craftelis.`, 502);
        greseli = are() > de ? 1 : greseli + 1; this.server.jurnal(`[imagini] ${f.fisier}: ${e.message}; reiau de la ${are()}.`); if (greseli > 6) throw eroare('Internetul serverului se întrerupe. Ce s-a descărcat rămâne; apasă „Continuă” când merge din nou.', 502);
        await dorme(Math.min(30, 2 ** greseli) * this.rabdare);
      } finally { clearTimeout(t); }
    }
    if (are() !== f.marime || await this.amprenta(partial, l) !== f.sha) { fs.rmSync(partial, { force: true }); throw eroare(`${f.nume} s-a descărcat greșit și a fost șters. Apasă „Continuă” ca să-l ia din nou.`, 502); }
    fs.renameSync(partial, tinta);
  }
  async intrerupe() { const l = this.lucru; if (!l) return this.stare(); l.oprire.abort(); await l.gataLucru?.catch(() => {}); if (this.lucru === l) this.lucru = null; if (this.conf?.neterminat) this.scrie({ ...this.conf, pauza: true }); return this.stare(); }

  argumente(dosar) { const c = this.conf, f = x => dosar === '.' ? x : path.join(dosar, x); return ['--diffusion-model', f(c.model), '--llm', f(c.text), '--vae', f(c.vae), '--cfg-scale', '1.0', '--steps', '4', '--offload-to-cpu', '--weight-residency-ttl', '300', '--output-dir', dosar === '.' ? '%TEMP%\\craftelis-imagini' : path.join(os.tmpdir(), 'craftelis-imagini'), '--listen-ip', '127.0.0.1', '--listen-port', String(this.port)]; }
  async raspunde() { try { const r = await this.fetch(`${this.adresa}/v1/models`, { signal: AbortSignal.timeout(4000), redirect: 'error' }); return r.ok && Array.isArray((await r.json()).data); } catch { return false; } }
  portOcupat() { return new Promise(r => { const s = net.createServer(); s.once('error', () => r(true)); s.listen(this.port, '127.0.0.1', () => s.close(() => r(false))); }); }
  get instalat() { return !!this.conf && !this.conf.neterminat; }
  async porneste() {
    if (!this.instalat) throw eroare('Instalează întâi generatorul de imagini.', 409); if (this.lucru) throw eroare('Așteaptă să se termine descărcarea.', 409); if (['porneste', 'merge'].includes(this.stareProgram)) return this.stare();
    const c = this.conf; this.eroare = ''; if (!c.pornit) this.scrie({ ...c, pornit: true });
    const lipsa = [c.exe, c.model, c.text, c.vae].filter(f => !fs.existsSync(path.join(c.dosar, f))); if (lipsa.length) { this.stareProgram = 'eroare'; this.eroare = fs.existsSync(c.dosar) ? `Lipsesc fișiere din ${c.dosar}: ${lipsa.map(x => path.basename(x)).join(', ')}. Apasă „Repară”.` : `Dosarul ${c.dosar} nu este disponibil. Conectează discul sau repară instalarea.`; throw eroare(this.eroare, 409); }
    this.stareProgram = 'porneste';
    if (await this.portOcupat()) { if (await this.raspunde()) { this.stareProgram = 'merge'; this.extern = true; return this.stare(); } this.stareProgram = 'eroare'; this.eroare = `Portul ${this.port} este folosit de alt program. Închide-l și pornește din nou.`; throw eroare(this.eroare, 409); }
    if (this.stareProgram !== 'porneste') return this.stare();
    fs.mkdirSync(path.join(os.tmpdir(), 'craftelis-imagini'), { recursive: true });
    this.extern = false; this.linii = []; const exe = path.join(c.dosar, c.exe), p = spawn(exe, this.argumente(c.dosar), { cwd: path.dirname(exe), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }), inceput = Date.now(); this.server.copil.imagini = p; let cazut = null;
    for (const flux of [p.stdout, p.stderr]) flux.on('data', d => { for (const x of String(d).split(/[\r\n]+/)) if (x.trim()) { this.linii.push(x.trim().slice(0, 300)); if (this.linii.length > 60) this.linii.shift(); } });
    p.on('error', e => { cazut = e.message; this.cazut(p, e.message, inceput); }); p.on('exit', (cod, semnal) => { cazut = cod ?? semnal; this.cazut(p, cod ?? semnal, inceput); }); if (p.pid) this.server.notaProcese();
    this.server.jurnal('[imagini] Pornesc programul de imagini.');
    void (async () => { for (const pana = Date.now() + 10 * 60e3; cazut === null && Date.now() < pana; await dorme(500)) if (await this.raspunde()) { if (this.server.copil.imagini === p && this.stareProgram === 'porneste') { this.stareProgram = 'merge'; this.server.jurnal('[imagini] Programul de imagini răspunde.'); } return; } if (cazut === null && this.server.copil.imagini === p) { await this.opreste(false); this.stareProgram = 'eroare'; this.eroare = 'Programul a pornit, dar nu răspunde.'; } })();
    return this.stare();
  }
  cazut(p, cod, inceput) {
    if (this.server.copil.imagini !== p) return; this.server.copil.imagini = null; if (this.server.oprire || p.asteptat) { this.stareProgram = 'oprit'; return; }
    for (const x of this.linii.slice(-8)) this.server.jurnal(`[imagini] ${x}`); this.server.jurnal(`[imagini] s-a oprit neașteptat (${cod}).`);
    // O cădere după ce a mers bine se repară singură; una la pornire s-ar repeta la nesfârșit.
    const acum = Date.now(); this.cadere = [...this.cadere.filter(t => acum - t < 3600e3), acum]; if (acum - inceput > 60e3 && this.cadere.length <= 3) { this.stareProgram = 'oprit'; setTimeout(() => { if (this.stareProgram === 'oprit' && this.conf?.pornit && !this.server.oprire) this.porneste().catch(() => {}); }, 3000); return; }
    const text = this.linii.join('\n'); this.stareProgram = 'eroare';
    this.eroare = [3221225781, -1073741515].includes(cod) ? 'Windows nu are o componentă de care programul are nevoie: „Microsoft Visual C++ Redistributable x64”. Instaleaz-o de pe site-ul Microsoft și pornește din nou.' : /out of memory|alloc.*fail|failed to allocate/i.test(text) ? 'Nu este destulă memorie pentru model. Închide alte programe și pornește din nou.' : /no (cuda|vulkan)|vulkan.*(not found|fail)|cuda.*(not found|fail)/i.test(text) ? 'Programul nu a găsit placa video. Actualizează driverul plăcii sau încearcă cealaltă variantă de program.' : `Programul de imagini s-a oprit la pornire${typeof cod === 'number' ? ` (cod ${cod})` : ''}.`;
  }
  async opreste(deOm = true) {
    if (deOm && this.conf?.pornit) this.scrie({ ...this.conf, pornit: false }); if (deOm && this.extern && this.stareProgram === 'merge') { if (await this.raspunde()) throw eroare('Programul a fost pornit din fereastra lui. Închide fereastra aceea.', 409); this.extern = false; }
    const p = this.server.copil.imagini; this.stareProgram = 'oprit'; this.eroare = ''; if (p) { await this.server.opresteCopil('imagini'); this.server.notaProcese(); this.server.jurnal('[imagini] Programul de imagini a fost oprit.'); } return this.stare();
  }
  /** Notează sau scoate adresa din setările AI, ca asistentul să știe de generator fără alt pas. */
  async leaga(da) {
    const r = (await this.server.cere('GET', '/api/collections/ai_config/records?perPage=1')).items[0], setari = r?.setari || {}, local = setari.local || {}; if (da ? local.imagini === this.adresa : local.imagini !== this.adresa) return; const nou = { setari: { ...setari, local: { ...local, imagini: da ? this.adresa : '' } } };
    await (r ? this.server.cere('PATCH', `/api/collections/ai_config/records/${r.id}`, nou) : this.server.cere('POST', '/api/collections/ai_config/records', nou));
  }
  async sterge() {
    await this.intrerupe(); if (this.extern && this.stareProgram === 'merge' && await this.raspunde()) throw eroare('Programul a fost pornit din fereastra lui. Închide fereastra aceea.', 409); await this.opreste(false); const c = this.conf; if (!c) return this.stare();
    // Se șterge numai ce a descărcat aplicația; fișierele puse de om în același dosar rămân.
    try { for (const f of c.descarcate || []) for (const x of [f, `${f}.partial`]) fs.rmSync(path.join(c.dosar, path.basename(x)), { force: true }); fs.rmSync(path.join(c.dosar, PROGRAM), { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); if (WINDOWS) fs.rmSync(path.join(c.dosar, 'porneste-imagini.bat'), { force: true }); if (fs.existsSync(c.dosar) && !fs.readdirSync(c.dosar).length) fs.rmdirSync(c.dosar); } catch { throw eroare('Unele fișiere sunt folosite de alt program. Închide-l și încearcă din nou.', 409); }
    this.scrie(null); await this.leaga(false); return this.stare();
  }
  /** O imagine mică, ca administratorul să vadă că placa video chiar lucrează. */
  async proba() {
    if (this.stareProgram !== 'merge') throw eroare('Pornește întâi programul de imagini.', 409); const t = Date.now(); let r, d; try { r = await this.fetch(`${this.adresa}/v1/images/generations`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'Photo of a modern shop front at dusk with an illuminated 3D letter sign, realistic', size: '768x512', n: 1, output_format: 'jpeg', output_compression: 88 }), signal: AbortSignal.timeout(10 * 60e3) }); d = await r.json(); } catch { throw eroare('Programul nu a terminat imaginea de probă. Vezi jurnalul instalării.', 502); }
    const b = d?.data?.[0]?.b64_json; if (!r.ok || typeof b !== 'string') throw eroare(`Programul nu a putut face imaginea. ${String(d?.message || d?.error || '').slice(0, 200)}`.trim(), 502); return { imagine: `data:image/jpeg;base64,${b}`, secunde: Math.round((Date.now() - t) / 1000) };
  }
  /** Pentru placa video dintr-un alt calculator: un singur fișier, care descarcă și pornește totul acolo. */
  async altCalculator() {
    const [n, o] = await Promise.all(['nvidia', 'orice'].map(v => this.catalog(v))), ia = f => `call :ia "${f.adresa}" "${f.fisier}" ${f.sha}`, prog = c => c.fisiere.filter(f => f.id === 'program'), dez = f => `tar -xf "${f.fisier}" -C program`, m = Object.fromEntries(n.fisiere.map(f => [f.id, f.fisier]));
    if (!WINDOWS) throw eroare('Fișierul se pregătește numai de pe un server Windows.'); for (const f of [...n.fisiere, ...o.fisiere]) if (!/^[\w.-]+$/.test(f.fisier) || !/^https:\/\/[\w./-]+$/.test(f.adresa)) throw eroare('Lista de fișiere are o formă neașteptată.', 502);
    return ['@echo off', 'setlocal', 'title Craftelis - imagini AI', 'cd /d "%~dp0"', 'if exist program\\sd-server.exe goto modele', 'if not exist program mkdir program', 'where nvidia-smi >nul 2>nul', 'if errorlevel 1 goto vulkan', ...prog(n).map(ia), ...prog(n).map(dez), 'goto modele', ':vulkan', ...prog(o).map(ia), ...prog(o).map(dez), ':modele', ...n.fisiere.filter(f => f.id !== 'program').map(ia),
      'echo.', 'echo Generatorul de imagini porneste. Lasa fereastra deschisa cat lucrezi.', 'echo Daca Windows intreaba, permite accesul numai in retele private.', `program\\sd-server.exe --diffusion-model "${m.model}" --llm "${m.text}" --vae "${m.vae}" --cfg-scale 1.0 --steps 4 --offload-to-cpu --weight-residency-ttl 300 --listen-ip 0.0.0.0 --listen-port ${PORT}`, 'pause', 'exit /b',
      ':ia', 'if exist "%~2" exit /b', 'echo Descarc %~2', 'curl.exe -L --fail --retry 10 --retry-delay 5 -C - -o "%~2.partial" "%~1"', 'if errorlevel 1 goto rau', 'certutil -hashfile "%~2.partial" SHA256 | findstr /i "%~3" >nul', 'if errorlevel 1 goto gresit', 'ren "%~2.partial" "%~2"', 'exit /b', ':gresit', 'del "%~2.partial"', ':rau', 'echo Descarcarea nu a reusit. Deschide din nou fisierul; continua de unde a ramas.', 'pause', 'exit', ''].join('\r\n');
  }
  stare() {
    const c = this.conf, l = this.lucru;
    return { disponibil: this.disponibil, altCalculator: WINDOWS, adresa: this.adresa, instalat: this.instalat, neterminat: !!c?.neterminat, dosar: c?.dosar || '', varianta: c?.varianta || '', singur: !!c?.pornit, stare: this.stareProgram, extern: !!this.extern, eroare: this.eroare, lucru: l && { pas: l.verifica ? 'verificare' : l.pas, gata: l.gata, total: l.total, viteza: Math.round(l.viteza), eroare: l.eroare, fisiere: l.fisiere.map(({ nume, fisier, marime, gata, stare }) => ({ nume, fisier, marime, gata, stare })) } };
  }
  /** Programul pornit din fereastra lui se poate închide fără știrea noastră. */
  async stareProaspata() { if (this.extern && this.stareProgram === 'merge' && !await this.raspunde()) { this.extern = false; this.stareProgram = 'oprit'; } return this.stare(); }
  laPornire() { const c = this.conf; if (!c) return; if (c.neterminat) { if (!c.pauza) this.instaleaza().catch(e => this.server.jurnal(`[imagini] ${e.message}`)); } else if (c.pornit) this.porneste().catch(e => this.server.jurnal(`[imagini] ${e.message}`)); }
  async inchide() { this.lucru?.oprire.abort(); await this.server.opresteCopil('imagini'); }
}
