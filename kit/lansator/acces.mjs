// Accesul din afara rețelei: tunel Cloudflare, domeniu propriu cu certificat automat sau VPN (numai detectat).
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import { WINDOWS, salveazaConfig, scrieAtomic } from './config.mjs';
import { obtineCertificat } from './acme.mjs';
import { creeazaPoarta } from './poarta.mjs';

const eroare = (mesaj, cod = 400) => Object.assign(Error(mesaj), { cod });
// Se descarcă numai la cerere, de la producător, și se folosește numai dacă amprenta este cea verificată la publicarea versiunii.
const TUNEL = { versiune: '2026.12.2', 'win32-x64': ['cloudflared-windows-amd64.exe', '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'], 'linux-x64': ['cloudflared-linux-amd64', '758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2'] };
const DOMENIU = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
const PRIVAT = /^(::ffff:)?(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)|^::1$|^f[cd]|^fe80/i;
export const curataDomeniu = v => { const d = String(v || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/:].*$/, ''); if (!DOMENIU.test(d)) throw eroare('Scrie domeniul complet, de exemplu productie.firma.ro.'); return d; };
export const adresaVpn = () => Object.entries(os.networkInterfaces()).flatMap(([nume, l]) => (l || []).map(a => ({ nume, ...a }))).find(a => a.family === 'IPv4' && /tailscale/i.test(a.nume) || a.family === 'IPv4' && /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a.address))?.address || '';

export class Acces {
  constructor(server) { this.server = server; this.provocari = new Map(); this.context = null; this.stareAcces = { eroare: '', la: null }; this.standard = []; }
  get config() { return { gazduire: '', fel: 'fara', domeniu: '', email: '', ...this.server.config.acces }; }
  get dosar() { return path.join(this.server.date, 'certificat', 'public'); }
  salveaza(x) { this.server.config.acces = { ...this.config, ...x }; salveazaConfig(this.server.date, this.server.config); }
  get public() { const c = this.config; return c.fel !== 'fara' && c.domeniu && (c.fel === 'tunel' || this.context) ? `https://${c.domeniu}` : ''; }
  get certificat() { try { return new crypto.X509Certificate(fs.readFileSync(path.join(this.dosar, 'server.crt'))); } catch { return null; } }
  incarcaCertificat() { const c = this.certificat; this.context = null; if (!c || !c.checkHost(this.config.domeniu) || Date.parse(c.validTo) < Date.now()) return false; this.context = tls.createSecureContext({ cert: fs.readFileSync(path.join(this.dosar, 'server.crt')), key: fs.readFileSync(path.join(this.dosar, 'server.key')) }); return true; }
  /** Certificatul public se dă numai pentru domeniul firmei; în rețeaua locală rămâne cel local. */
  sni(nume, raspuns) { raspuns(null, this.context && nume?.toLowerCase() === this.config.domeniu ? this.context : undefined); }

  /** Răspunde înaintea porții: verificarea domeniului și trecerea la conexiunea sigură. */
  inainte(req, res, sigur) {
    const gazda = String(req.headers.host || '').split(':')[0].toLowerCase(), c = this.config;
    if (req.url.startsWith('/.well-known/acme-challenge/')) { const v = this.provocari.get(req.url.slice(28)); res.writeHead(v ? 200 : 404, { 'content-type': 'text/plain' }); res.end(v || ''); return true; }
    if (!sigur && this.context && c.fel === 'domeniu' && (gazda === c.domeniu || !PRIVAT.test(req.socket.remoteAddress || ''))) { res.writeHead(['GET', 'HEAD'].includes(req.method) ? 301 : 308, { location: `https://${c.domeniu}${req.url}`, 'content-length': 0 }); res.end(); return true; }
    return false;
  }
  async porneste(poarta) {
    this.poarta = poarta; const c = this.config; if (c.fel === 'domeniu') this.incarcaCertificat();
    // Tunelul intră pe un port separat, numai local: cererile lui vin din internet și nu primesc drepturile calculatorului-server.
    this.tunelHttp = http.createServer({ maxHeaderSize: 65536, requestTimeout: 0 }, creeazaPoarta({ ...poarta, sigur: true, exterior: true })); await new Promise(ok => { this.tunelHttp.once('error', e => { this.server.jurnal(`Portul tunelului nu este disponibil: ${e.message}`); this.tunelHttp = null; ok(); }); this.tunelHttp.listen(this.portTunel, '127.0.0.1', ok); });
    await this.aplica(); this.ceas = setInterval(() => void this.bate(), 5 * 60e3);
  }
  get portTunel() { return this.server.config.portTunel || this.server.config.port + 1000; }
  async aplica() {
    const c = this.config; await this.opresteTunel();
    if (c.fel === 'domeniu' && c.gazduire === 'propriu' && !this.standard.length) {
      for (const [port, sigur] of [[this.server.config.portPublic || 80, false], [this.server.config.portPublicSigur || 443, true]]) {
        const s = sigur ? https.createServer({ ...this.server.certificatLocal, SNICallback: (n, r) => this.sni(n, r), maxHeaderSize: 65536, requestTimeout: 0 }, creeazaPoarta({ ...this.poarta, sigur })) : http.createServer({ maxHeaderSize: 65536, requestTimeout: 0 }, creeazaPoarta({ ...this.poarta, sigur }));
        await new Promise(ok => { s.once('error', e => { this.eroarePorturi = e.code === 'EADDRINUSE' ? `Portul ${port} este ocupat de alt program.` : `Portul ${port} nu poate fi deschis de aplicație.`; this.server.jurnal(`${this.eroarePorturi} ${e.message}`); ok(); }); s.listen(port, () => { this.standard.push(s); ok(); }); });
      }
    }
    if (c.fel !== 'domeniu') this.inchideStandard();
    if (c.fel === 'tunel') this.pornesteTunel();
  }
  inchideStandard() { for (const s of this.standard) { s.close(); s.closeAllConnections?.(); } this.standard = []; this.eroarePorturi = ''; }

  // ---- Tunel ----
  get executabilTunel() { return path.join(this.server.date, 'unelte', `cloudflared-${TUNEL.versiune}${WINDOWS ? '.exe' : ''}`); }
  async descarcaTunel() {
    const f = this.executabilTunel, [nume, amprenta] = TUNEL[`${process.platform}-${process.arch}`] || []; if (!nume) throw eroare('Tunelul nu este disponibil pentru acest sistem.'); const verifica = b => crypto.createHash('sha256').update(b).digest('hex') === amprenta;
    if (fs.existsSync(f) && verifica(fs.readFileSync(f))) return;
    let b; try { const r = await fetch(this.server.config.sursaTunel || `https://github.com/cloudflare/cloudflared/releases/download/${TUNEL.versiune}/${nume}`, { signal: AbortSignal.timeout(5 * 60e3) }); if (!r.ok) throw Error(String(r.status)); b = Buffer.from(await r.arrayBuffer()); } catch { throw eroare('Programul de tunel nu a putut fi descărcat de la Cloudflare (github.com). Verifică accesul serverului la internet.', 502); }
    if (!verifica(b)) throw eroare('Programul descărcat nu are amprenta așteptată și nu a fost folosit.', 502);
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(`${f}.tmp`, b, { mode: 0o755 }); fs.renameSync(`${f}.tmp`, f);
  }
  /** Rutele alese în Cloudflare ajung la tunel ca o configurație JSON, scrisă în jurnalul lui. */
  citesteRute(l) { if (!/Updated to new configuration/.test(l)) return; const t = l.match(/config="?(\{.*\})"?/)?.[1]; try { this.ruteTunel = JSON.parse(t.replace(/\\"/g, '"')).ingress.filter(r => r.hostname).map(r => ({ gazda: String(r.hostname).toLowerCase(), serviciu: String(r.service) })); } catch { /* alt format de jurnal */ } }
  /** Spune concret ce este greșit în Cloudflare, în loc de „Bad gateway”. */
  async verificaTunel() {
    const d = this.config.domeniu, p = this.portTunel, r = this.ruteTunel?.find(x => x.gazda === d || x.gazda.startsWith('*.') && d.endsWith(x.gazda.slice(1)));
    if (this.ruteTunel && !r) return `Tunelul este conectat, dar în Cloudflare nu are adresa ${d}.${this.ruteTunel.length ? ` Are: ${this.ruteTunel.map(x => x.gazda).join(', ')}.` : ' Adaug-o la adresele publice ale tunelului.'}`;
    if (r) { const s = r.serviciu.match(/^(\w+):\/\/([^/:]+)(?::(\d+))?/); if (s?.[1] === 'https') return `În Cloudflare, tipul serviciului este HTTPS. Schimbă-l în HTTP și păstrează localhost:${p}.`; if (s && (s[1] !== 'http' || !/^(localhost|127\.0\.0\.1)$/.test(s[2]) || Number(s[3] || 80) !== p)) return `În Cloudflare, serviciul este ${r.serviciu}. Trebuie să fie HTTP, cu localhost:${p}.`; }
    const x = await fetch(`${this.server.config.probaTunel || `https://${d}`}/__kit/viu`, { redirect: 'manual', signal: AbortSignal.timeout(10e3) }).then(async y => ({ cod: y.status, t: await y.text() })).catch(e => ({ cod: 0, t: `${e.cause?.code || e.message}` }));
    if (x.cod === 200 && x.t.includes('"vertex"')) return '';
    if (x.cod === 0) return /ENOTFOUND|EAI_AGAIN/.test(x.t) ? `Adresa ${d} nu există încă pe internet. Dacă tocmai ai adăugat-o, așteaptă câteva minute și verifică din nou.` : `Adresa ${d} nu a răspuns la verificare. Serverul poate fi fără internet; încearcă din nou.`;
    if (x.cod === 502) return `Cloudflare ajunge la server, dar nu la aplicație. Verifică în Cloudflare: tipul HTTP, serviciul localhost:${p}.`;
    if ([301, 302, 303, 307, 401, 403].includes(x.cod)) return `Adresa ${d} cere o altă autentificare sau trimite în altă parte. Dacă ai pus o regulă Cloudflare Access pe ea, este în regulă.`;
    if (x.cod === 200) return `La adresa ${d} răspunde alt site, nu Craftelis. Verifică în Cloudflare adresa publică a tunelului.`;
    return `Adresa ${d} răspunde cu eroarea ${x.cod}. Verifică adresa publică a tunelului în Cloudflare.`;
  }
  pornesteTunel() { if (!fs.existsSync(this.executabilTunel) || !this.config.jeton) return; this.tunelConectat = false; this.ruteTunel = null; this.server.lanseaza('tunel', this.executabilTunel, ['tunnel', '--no-autoupdate', 'run'], { env: { ...process.env, TUNNEL_TOKEN: this.config.jeton } }, l => { this.citesteRute(l); if (/Registered tunnel connection/.test(l)) { this.tunelConectat = true; this.stareAcces = { eroare: '', la: new Date().toISOString() }; } else if (/Unauthorized|Invalid tunnel secret|token.*(invalid|not valid)/i.test(l)) this.stareAcces = { eroare: 'Cloudflare a refuzat codul tunelului. Copiază-l din nou.', la: new Date().toISOString() }; }); }
  async opresteTunel() { this.tunelConectat = false; await this.server.opresteCopil('tunel'); }

  // ---- Domeniu ----
  async dns(domeniu) { const { promises } = await import('node:dns'); const r = new promises.Resolver({ timeout: 4000, tries: 2 }); return (await Promise.all([r.resolve4(domeniu).catch(() => []), r.resolve6(domeniu).catch(() => [])])).flat(); }
  async ipPublic() { for (const u of ['https://api.ipify.org', 'https://checkip.amazonaws.com']) { const t = await fetch(u, { signal: AbortSignal.timeout(5000) }).then(r => r.ok ? r.text() : '').catch(() => ''); if (/^\d+\.\d+\.\d+\.\d+$/.test(t.trim())) return t.trim(); } return ''; }
  async duckdns() { const c = this.config; if (!c.duckdns || !c.domeniu.endsWith('.duckdns.org')) return; const r = await fetch(`https://www.duckdns.org/update?domains=${c.domeniu.replace(/\.duckdns\.org$/, '').split('.').pop()}&token=${encodeURIComponent(c.duckdns)}&ip=`, { signal: AbortSignal.timeout(15e3) }).then(x => x.text()).catch(() => ''); if (!r.startsWith('OK')) throw eroare('DuckDNS nu a acceptat actualizarea adresei. Verifică numele și codul (token).', 502); this.dnsActualizat = new Date().toISOString(); }
  async certifica() {
    const c = this.config, f = n => path.join(this.dosar, n); fs.mkdirSync(this.dosar, { recursive: true, mode: 0o700 });
    let cheieCont; try { cheieCont = fs.readFileSync(f('cont.key'), 'utf8'); } catch { /* cont nou */ }
    try {
      const r = await obtineCertificat({ director: this.server.config.directorAcme || 'https://acme-v02.api.letsencrypt.org/directory', domeniu: c.domeniu, email: c.email, cheieCont, provocari: this.provocari });
      scrieAtomic(f('cont.key'), r.cheieCont); scrieAtomic(f('server.key'), r.key); scrieAtomic(f('server.crt'), r.cert); this.incarcaCertificat(); this.server.jurnal(`Certificat obținut pentru ${c.domeniu}.`);
    } catch (e) { this.server.jurnal(`Certificatul pentru ${c.domeniu} nu a fost obținut: ${e.message} ${e.detalii || ''}`); throw e.cod ? e : eroare('Certificatul nu a putut fi obținut. Detaliile sunt în jurnalul tehnic.', 502); }
  }
  async bate() {
    const c = this.config; if (c.fel === 'tunel' && this.tunelConectat && this.stareAcces.eroare) this.stareAcces = { eroare: await this.verificaTunel(), la: new Date().toISOString() };
    if (c.fel !== 'domeniu') return;
    try {
      await this.duckdns(); const x = this.certificat, expira = x && x.checkHost(c.domeniu) ? Date.parse(x.validTo) : 0;
      if (expira - Date.now() < 30 * 864e5 && Date.now() - (this.ultimaIncercare || 0) > 6 * 3600e3) { this.ultimaIncercare = Date.now(); await this.certifica(); }
      this.stareAcces = { eroare: '', la: new Date().toISOString() };
    } catch (e) { this.stareAcces = { eroare: e.message, la: new Date().toISOString() }; }
  }
  async seteaza(x) {
    const vechi = this.server.config.acces, nou = { gazduire: ['local', 'propriu'].includes(x.gazduire) ? x.gazduire : this.config.gazduire };
    if (!['fara', 'vpn', 'tunel', 'domeniu'].includes(x.fel)) throw eroare('Alege felul de acces.'); nou.fel = x.fel;
    if (x.fel === 'tunel') { const j = String(x.jeton || '').trim().match(/eyJ[\w+/=-]{40,}/)?.[0] || (x.jeton ? '' : this.config.jeton); if (!j) throw eroare('Lipește codul tunelului (începe cu „eyJ”) sau toată comanda afișată de Cloudflare.'); await this.descarcaTunel(); Object.assign(nou, { domeniu: curataDomeniu(x.domeniu), jeton: j }); }
    if (x.fel === 'domeniu') { const email = String(x.email || '').trim(); if (email && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(email)) throw eroare('Adresa de e-mail nu este corectă.'); Object.assign(nou, { domeniu: curataDomeniu(x.domeniu), email, duckdns: String(x.duckdns || '').trim() || this.config.duckdns || '' }); }
    this.salveaza(nou); this.stareAcces = { eroare: '', la: null }; await this.aplica();
    if (x.fel === 'domeniu') try { await this.duckdns(); if (!this.incarcaCertificat()) { this.ultimaIncercare = Date.now(); await this.certifica(); } }
    catch (e) { this.server.config.acces = vechi; this.salveaza({ gazduire: nou.gazduire }); this.incarcaCertificat(); await this.aplica(); throw this.eroarePorturi ? eroare(`${this.eroarePorturi} ${e.message}`, 502) : e; }
    if (x.fel === 'tunel') for (let i = 0; i < 40 && !this.tunelConectat && !this.stareAcces.eroare; i++) await new Promise(r => setTimeout(r, 250));
    if (x.fel === 'tunel' && this.tunelConectat) { for (let i = 0; i < 12 && !this.ruteTunel; i++) await new Promise(r => setTimeout(r, 250)); const e = await this.verificaTunel(); this.stareAcces = { eroare: e, la: new Date().toISOString() }; }
  }
  stare() {
    const { jeton, duckdns, ...c } = this.config, x = this.certificat;
    return { ...c, areJeton: !!jeton, areDuckdns: !!duckdns, adresa: this.public, conectat: c.fel === 'tunel' ? !!this.tunelConectat : c.fel === 'domeniu' ? !!this.context : null, ...this.stareAcces, porturi: { http: this.server.config.port, https: this.server.config.portSigur, tunel: this.portTunel }, eroarePorturi: this.eroarePorturi || '', certificatPana: x && c.fel === 'domeniu' ? new Date(x.validTo).toISOString() : null, vpn: adresaVpn(), windows: WINDOWS };
  }
  inchide() { clearInterval(this.ceas); this.inchideStandard(); this.tunelHttp?.close(); this.tunelHttp?.closeAllConnections?.(); }
}
