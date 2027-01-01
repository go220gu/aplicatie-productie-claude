// Supraveghează baza de date și aplicația, face copii automate, restaurează și actualizează.
import { dosarHarta, preiaHartaNoua } from './harta.mjs';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { WINDOWS, scrieAtomic, salveazaConfig } from './config.mjs';
import { creeazaPoarta } from './poarta.mjs';
import { creeazaCopie, inlocuiesteBaza, pregatesteBaza, listaCopii, verificaCopie } from './copii.mjs';
import { stareLicenta } from './licenta.mjs';
import { certificat, adreseRetea } from './certificat.mjs';
import { administrareInstalare } from './administrare.mjs';
import { Stocare } from './stocare.mjs';
import { Acces } from './acces.mjs';
import { Imagini } from './imagini.mjs';

const dorme = ms => new Promise(r => setTimeout(r, ms));
const portLiber = () => new Promise((ok, nu) => { const s = net.createServer(); s.on('error', nu); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

export function creeazaJurnal(date, ecou = true) {
  const scrie = mesaj => {
    const fisier = path.join(scrie.date, 'jurnale', 'craftelis.log');
    const linie = `${new Date().toISOString()} ${String(mesaj).trimEnd()}\n`;
    if (ecou) process.stdout.write(linie);
    try { if (fs.existsSync(fisier) && fs.statSync(fisier).size > 5e6) { fs.rmSync(`${fisier}.1`, { force: true }); fs.renameSync(fisier, `${fisier}.1`); } fs.appendFileSync(fisier, linie); } catch { /* jurnalul nu oprește aplicația */ }
  };
  scrie.date = date; return scrie;
}

export class Server {
  constructor({ radacina, versiune, date, config, produs, jurnal }) {
    Object.assign(this, { radacina, date, config, produs, jurnal });
    this.dosar = path.join(radacina, 'versiuni', versiune); this.versiune = versiune;
    this.porturi = { baza: 0, aplicatie: 0 }; this.procese = {}; this.oprire = false; this.ocupat = ''; this.copil = {}; this.rulari = {};
    this.fisierProcese = path.join(date, 'procese.json'); this.stocare = new Stocare(this); this.acces = new Acces(this); this.imagini = new Imagini(this);
  }
  schimbaDosar(date) { this.date = date; this.fisierProcese = path.join(date, 'procese.json'); this.jurnal.date = date; if (this.autoritate) this.autoritate = path.join(date, 'certificat', 'autoritate.crt'); }
  async asculta() {
    const poarta = { inainte: (...a) => this.acces.inainte(...a), jurnal: this.jurnal, porturi: () => this.porturi, adresaPublica: () => this.acces.public, adresaRetea: () => { const a = adreseRetea()[0]; return a ? `http://${a}:${this.config.port}` : ''; }, administrare: administrareInstalare(this) };
    this.http = http.createServer({ maxHeaderSize: 65536, requestTimeout: 0, headersTimeout: 60e3, keepAliveTimeout: 65e3 }, creeazaPoarta(poarta));
    await new Promise((ok, nu) => { this.http.once('error', nu); this.http.listen(this.config.port, () => ok()); });
    try {
      const c = certificat(this.date);
      if (c) {
        this.autoritate = c.autoritate; this.certificatLocal = { key: c.key, cert: c.cert };
        this.https = https.createServer({ ...this.certificatLocal, SNICallback: (n, r) => this.acces.sni(n, r), maxHeaderSize: 65536, requestTimeout: 0 }, creeazaPoarta({ ...poarta, sigur: true }));
        await new Promise((ok, nu) => { this.https.once('error', nu); this.https.listen(this.config.portSigur, () => ok()); });
      }
    } catch (e) { this.https = null; this.jurnal(`Conexiunea sigură nu este disponibilă: ${e.message}`); }
    await this.acces.porneste(poarta);
  }
  adrese() { return ['localhost', ...adreseRetea()].map(a => ({ adresa: `http://${a}:${this.config.port}`, sigura: this.https ? `https://${a}:${this.config.portSigur}` : null })); }

  executabil(nume) { return path.join(this.dosar, 'baza', WINDOWS ? `${nume}.exe` : nume); }
  optiuniBaza() { return ['--dev=false', '--dir', path.join(this.date, 'pb_data'), '--migrationsDir', path.join(this.dosar, 'baza', 'migrari')]; }
  ruleazaBaza(...argumente) {
    return new Promise((ok, nu) => {
      const p = spawn(this.executabil('pocketbase'), [...this.optiuniBaza(), ...argumente], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); let text = '';
      p.stdout.on('data', d => { text += d; }); p.stderr.on('data', d => { text += d; }); p.on('error', nu);
      p.on('close', cod => cod === 0 && !/failed to apply migration/i.test(text) ? ok(text) : nu(Error(text.slice(-1500) || `Baza de date s-a oprit cu codul ${cod}`)));
    });
  }
  opresteResturi() {
    // După o cădere bruscă a lansatorului pot rămâne procese care țin baza deschisă.
    try { for (const { pid, executabil } of JSON.parse(fs.readFileSync(this.fisierProcese, 'utf8'))) if (this.esteProcesul(pid, executabil)) { process.kill(pid); this.jurnal(`Am oprit un proces rămas dintr-o rulare anterioară (${pid}).`); } } catch { /* nimic rămas */ }
  }
  esteProcesul(pid, executabil) {
    if (WINDOWS) {
      const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${Number(pid)} -ErrorAction Stop).Path`], { encoding: 'utf8', windowsHide: true, timeout: 15e3 });
      return r.status === 0 && r.stdout.trim().toLowerCase() === String(executabil).toLowerCase();
    }
    try { return fs.readlinkSync(`/proc/${pid}/exe`) === executabil; } catch { return false; }
  }
  notaProcese() { scrieAtomic(this.fisierProcese, JSON.stringify(Object.values(this.copil).filter(p => p?.pid).map(p => ({ pid: p.pid, executabil: p.spawnfile === process.execPath ? process.execPath : p.spawnfile })))); }

  lanseaza(nume, comanda, argumente, optiuni, laLinie) {
    const rulare = this.rulari[nume] = (this.rulari[nume] || 0) + 1;
    const porneste = () => {
      const p = spawn(comanda, argumente, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...optiuni }); this.copil[nume] = p; const inceput = Date.now();
      for (const flux of [p.stdout, p.stderr]) flux.on('data', d => { for (const l of String(d).split('\n')) if (l.trim()) { this.jurnal(`[${nume}] ${l.slice(0, 1500)}`); laLinie?.(l); } });
      p.on('error', e => this.jurnal(`[${nume}] ${e.message}`));
      p.on('exit', cod => {
        if (this.copil[nume] !== p) return; this.copil[nume] = null;
        if (this.oprire || p.asteptat) return;
        this.jurnal(`[${nume}] s-a oprit neașteptat (${cod}); repornesc.`);
        this.reporniri = (this.reporniri || 0) + 1;
        setTimeout(() => { if (!this.oprire && !this.copil[nume] && this.rulari[nume] === rulare) porneste(); }, Date.now() - inceput > 60e3 ? 1000 : 5000);
      });
      this.notaProcese();
    };
    porneste();
  }
  async opresteCopil(nume) {
    this.rulari[nume] = (this.rulari[nume] || 0) + 1;
    const p = this.copil[nume]; if (!p) return; p.asteptat = true;
    const gata = new Promise(r => p.once('exit', r)); p.kill();
    const forteaza = setTimeout(() => p.kill('SIGKILL'), 15e3);
    await gata; clearTimeout(forteaza);
    this.copil[nume] = null;
  }
  async asteapta(nume, url, secunde) {
    const pana = Date.now() + secunde * 1000;
    for (;;) {
      try { if ((await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'manual' })).status < 500) return; } catch { /* încă pornește */ }
      if (!this.copil[nume] && Date.now() > pana - secunde * 700) throw Error(`Componenta „${nume}” nu a pornit. Vezi jurnalul.`);
      if (Date.now() > pana) throw Error(`Componenta „${nume}” nu răspunde. Vezi jurnalul.`);
      await dorme(250);
    }
  }
  async pornesteBaza() {
    this.jurnal('Pregătesc baza de date.');
    await this.ruleazaBaza('migrate', 'up');
    // Contul serverului există înainte de pornire; altfel baza de date ar scrie în jurnal un link public de instalare.
    { const { email, parola } = this.config.administratorBaza; await this.ruleazaBaza('superuser', 'upsert', '--', email, parola); }
    const port = await portLiber();
    this.lanseaza('baza', this.executabil('pocketbase'), ['serve', '--http', `127.0.0.1:${port}`, '--hooksDir', path.join(this.dosar, 'baza', 'reguli'), '--automigrate=false', '--hooksWatch=false', ...this.optiuniBaza()], {});
    await this.asteapta('baza', `http://127.0.0.1:${port}/api/health`, 60);
    this.portBaza = port; this.token = null;
    await this.autentificare();
    this.porturi.baza = port;
  }
  async autentificare() {
    const { email, parola } = this.config.administratorBaza;
    const r = await fetch(`http://127.0.0.1:${this.portBaza}/api/collections/_superusers/auth-with-password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identity: email, password: parola }) });
    if (!r.ok) throw Error('Autentificarea serverului în baza de date nu a reușit.');
    this.token = { valoare: (await r.json()).token, pana: Date.now() + 6 * 3600e3 };
  }
  async cere(metoda, cale, corp, timp = 30e3) {
    if (!this.token || this.token.pana < Date.now()) await this.autentificare();
    return new Promise((ok, nu) => {
      const r = http.request({ host: '127.0.0.1', port: this.portBaza, method: metoda, path: cale, headers: { authorization: this.token.valoare, ...(corp ? { 'content-type': 'application/json' } : {}) }, timeout: timp }, res => {
        let t = ''; res.setEncoding('utf8'); res.on('data', d => { t += d; }); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch { /* fără corp */ } if (res.statusCode < 300) ok(j); else nu(Object.assign(Error(j?.message || `Baza de date a răspuns ${res.statusCode}.`), { raspuns: j, cod: res.statusCode })); });
      });
      r.on('timeout', () => r.destroy(Error('Baza de date nu a răspuns la timp.'))); r.on('error', nu); r.end(corp ? JSON.stringify(corp) : undefined);
    });
  }
  async pornesteAplicatia() {
    const port = await portLiber(), { email, parola } = this.config.administratorBaza;
    const mediu = {
      ...process.env, ...this.config.mediu, NODE_ENV: 'production', PORT: String(port), HOSTNAME: '127.0.0.1',
      POCKETBASE_URL: `http://127.0.0.1:${this.portBaza}`, NEXT_PUBLIC_POCKETBASE_URL: `http://127.0.0.1:${this.portBaza}`, ALLOW_AUTH_SETUP: 'true', ALLOW_MAIL_SETUP: 'true', POCKETBASE_ADMIN_EMAIL: email, POCKETBASE_ADMIN_PASSWORD: parola,
      CRON_SECRET: this.config.secretProgramator, WORKFLOW_ISSUES_ENABLED: 'true', NOTIFICATIONS_V2_ENABLED: 'true', VAPID_PUBLIC_KEY: this.config.cheiTelefon.publica, VAPID_PRIVATE_KEY: this.config.cheiTelefon.privata, VAPID_SUBJECT: 'https://craftelis.app', NEXT_TELEMETRY_DISABLED: '1',
      VERTEX_VERSIUNE: this.versiune, VERTEX_HARTA: dosarHarta(this.date), VERTEX_COD_INSTALARE: this.config.codInstalare, ...(this.config.fusOrar ? { TZ: this.config.fusOrar } : {}),
    };
    const dosar = path.join(this.dosar, 'aplicatie');
    this.lanseaza('aplicatie', process.execPath, ['--max-http-header-size=65536', 'server.js'], { cwd: dosar, env: mediu });
    await this.asteapta('aplicatie', `http://127.0.0.1:${port}/login`, 90);
    this.porturi.aplicatie = port;
  }
  async pornesteServicii() { this.opresteResturi(); await preiaHartaNoua(this.date, this.jurnal); await this.pornesteBaza(); await this.pornesteAplicatia(); this.jurnal(`Aplicația este pornită: ${this.adrese()[0].adresa}`); }
  async opresteServicii() { this.porturi.aplicatie = 0; this.porturi.baza = 0; await this.opresteCopil('aplicatie'); await this.opresteCopil('baza'); }
  async inchide() { this.oprire = true; clearInterval(this.ceas); clearInterval(this.ceasStocare); this.stocare.inchide(); this.acces.inchide(); await this.acces.opresteTunel(); await this.imagini.inchide(); await this.opresteServicii(); this.http?.close(); this.https?.close(); fs.rmSync(this.fisierProcese, { force: true }); }

  async exclusiv(nume, f) {
    if (this.ocupat) throw Object.assign(Error(`Se lucrează deja: ${this.ocupat}. Așteaptă să se termine.`), { cod: 409 });
    this.ocupat = nume; try { return await f(); } finally { this.ocupat = ''; }
  }
  async copie(motiv = 'manual') {
    const r = await creeazaCopie({ date: this.date, baza: this, versiune: this.versiune, config: this.config, jurnal: this.jurnal, motiv });
    // Trimiterea în afara serverului poate dura; copia locală este deja gata și lucrul continuă.
    this.duplicare = (this.duplicare || Promise.resolve()).then(() => this.stocare.duplica(r.nume)).catch(e => this.jurnal(e.message)); return r;
  }
  async restaureaza(fisier) {
    verificaCopie(fisier, this.versiune);
    if (this.porturi.baza) await this.copie('inainte');
    // Arhiva se verifică și se despachetează cu aplicația pornită: o copie deteriorată nu oprește lucrul.
    const pregatita = await pregatesteBaza(this.date, fisier);
    await this.opresteServicii();
    let schimb;
    try { schimb = await inlocuiesteBaza(this.date, pregatita); } catch (e) { await this.pornesteServicii(); throw e; }
    try { await this.pornesteServicii(); schimb.confirma(); this.jurnal(`Datele au fost restaurate din ${path.basename(fisier)}.`); }
    catch (e) { this.jurnal(`Restaurarea nu a reușit, revin la datele anterioare: ${e.message}`); await this.opresteServicii(); await schimb.anuleaza(); await this.pornesteServicii(); throw Object.assign(Error('Copia nu a putut fi folosită. Am revenit la datele dinainte.'), { cod: 422 }); }
  }
  programeaza() {
    const bate = async () => {
      if (this.ocupat || !this.porturi.aplicatie) return;
      for (const c of ['workflow-issues', 'notification-center']) fetch(`http://127.0.0.1:${this.porturi.aplicatie}/api/${c}/cron`, { headers: { authorization: `Bearer ${this.config.secretProgramator}` }, signal: AbortSignal.timeout(50e3) }).then(r => r.body?.cancel()).catch(() => {});
      const acum = new Date(), [h, m] = this.config.copii.ora.split(':').map(Number), azi = new Date(acum); azi.setHours(h, m, 0, 0);
      const ultima = this.config.ultimaCopieAutomata ? Date.parse(this.config.ultimaCopieAutomata) : 0;
      // Dacă serverul era închis la ora stabilită, copia se face după pornire.
      const scadenta = acum >= azi ? azi.getTime() : azi.getTime() - 864e5;
      if (ultima < scadenta && Date.now() - this.pornitLa > 5 * 60e3 && Date.now() - (this.ultimaIncercare || 0) > 30 * 60e3) {
        this.ultimaIncercare = Date.now();
        try { await this.exclusiv('copia automată', () => this.copie('automata')); this.config.ultimaCopieAutomata = new Date().toISOString(); this.eroareCopie = ''; salveazaConfig(this.date, this.config); }
        catch (e) { this.eroareCopie = e.message; this.jurnal(`Copia automată nu a reușit: ${e.message}`); }
      }
    };
    this.pornitLa = Date.now(); this.imagini.laPornire(); this.ceas = setInterval(() => void bate(), 60e3);
    this.ceasStocare = setInterval(() => { if (!this.ocupat && this.porturi.baza && this.porturi.aplicatie) void this.stocare.teren.bate(); if (!this.ocupat && this.porturi.baza && Date.now() > (this.stocare.oglindaDupa || 0)) void this.stocare.oglindeste(); if (!this.ocupat && this.porturi.baza && Date.now() > (this.stocareDupa || 0)) void this.stocare.completeaza().then(r => { this.stocareDupa = r.create || !r.ramase ? 0 : Date.now() + 2 * 60e3; }); }, 10e3);
  }
  stare() {
    const copii = listaCopii(this.date); let liber = null; try { const s = fs.statfsSync(this.date); liber = s.bavail * s.bsize; } catch { /* necunoscut */ }
    return { produs: this.produs.nume, versiune: this.versiune, calculator: os.hostname(), sistem: `${os.type()} ${os.release()}`, pornitLa: new Date(this.pornitLa || Date.now()).toISOString(), ocupat: this.ocupat, reporniri: this.reporniri || 0,
      adrese: this.adrese(), licenta: stareLicenta(this.date, this.config, this.produs), idInstalare: this.config.idInstalare, copii, setariCopii: this.config.copii, ultimaCopieAutomata: this.config.ultimaCopieAutomata || null, eroareCopie: this.eroareCopie || '', spatiuLiber: liber, dosarDate: this.date, actualizare: this.config.ultimaActualizare || null };
  }
}
