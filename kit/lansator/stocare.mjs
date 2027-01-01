// Locurile de stocare ale firmei: dosar pe server, NAS, Google Drive, OneDrive/SharePoint, Nextcloud, S3.
// Toate trec prin rclone, inclusiv NAS-ul: contul restrâns al serviciului Windows nu vede unitățile de rețea mapate.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { WINDOWS, salveazaConfig, scrieAtomic } from './config.mjs';
import { NUME, depasite } from './copii.mjs';
import { Teren, felTeren } from './teren.mjs';

const eroare = (mesaj, cod = 400) => Object.assign(Error(mesaj), { cod });
const curat = (v, max = 300) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
export const TIPURI = ['dosar', 'nas', 'google', 'microsoft', 'webdav', 's3'];
export const SABLON = { nume: '{numar} {client} - {titlu}', dosare: [{ nume: '1 De la client' }, { nume: '2 Grafica' }, { nume: '3 Print', rol: 'print' }, { nume: '4 Taiere si prelucrare', rol: 'productie' }, { nume: '5 Montaj si livrare' }, { nume: '6 Oferte si facturi', birou: true }] };

/** Nume acceptat de Windows, NAS și cloud; fără diacritice, pe care programele de print le citesc greșit. */
export function numeSigur(v, max = 80) {
  const t = curat(v, 400).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[<>:"/\\|?*]/g, ' ').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).replace(/[. ]+$/, '').replace(/^[. ]+/, '');
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(t) ? `_${t}` : t;
}
export function caleSigura(v) {
  const p = String(v ?? '').replaceAll('\\', '/').split('/').filter(Boolean);
  if (p.some(x => x === '.' || x === '..' || /[\u0000-\u001f<>:"|?*]/.test(x)) || p.join('/').length > 600) throw eroare('Cale invalidă.');
  return p.join('/');
}
export function numeDosar(sablon, c, acum = new Date()) {
  const d = new Date(String(c.created || '').replace(' ', 'T')), z = Number.isNaN(d.getTime()) ? acum : d;
  const v = { numar: c.ibee_id || c.numar || c.id, client: c.client || 'Fara client', titlu: c.titlu || 'Fara titlu', an: String(z.getFullYear()), luna: String(z.getMonth() + 1).padStart(2, '0') };
  return sablon.nume.split('/').map(s => numeSigur(s.replace(/\{(\w+)\}/g, (_, k) => numeSigur(v[k] ?? '', k === 'titlu' ? 50 : 40)), 120)).filter(Boolean).join('/');
}
export function verificaSablon(x) {
  const nume = curat(x?.nume, 160).replaceAll('\\', '/');
  if (!nume.split('/').pop().includes('{numar}')) throw eroare('Numele dosarului trebuie să conțină {numar}, ca două comenzi să nu ajungă în același loc.');
  const necunoscut = [...nume.matchAll(/\{(\w*)\}/g)].find(m => !['numar', 'client', 'titlu', 'an', 'luna'].includes(m[1])); if (necunoscut) throw eroare(`Câmp necunoscut în nume: ${necunoscut[0]}`);
  const dosare = [];
  for (const d of Array.isArray(x.dosare) ? x.dosare.slice(0, 40) : []) { const n = caleSigura(d?.nume).split('/').map(p => numeSigur(p)).filter(Boolean).join('/'); if (n && !dosare.some(y => y.nume.toLowerCase() === n.toLowerCase())) dosare.push({ nume: n, ...(d.birou ? { birou: true } : {}), ...(['print', 'productie'].includes(d.rol) ? { rol: d.rol } : {}) }); }
  return { nume, dosare };
}
export const mesaj = text => {
  const t = String(text);
  const r = [[/access is denied/i, 'Windows nu lasă Craftelis să folosească dosarul; se întâmplă după partajarea lui. În fereastra de partajare, la „Choose people to share with”, adaugă și LOCAL SERVICE cu Read/Write.'], [/used by another process|source file is being updated|locked a portion/i, 'Un fișier era deschis sau încă se scria. Se reia singur.'], [/storageQuota|no space|disk full/i, 'Nu mai este loc liber în stocarea aleasă.'], [/logon|authentication|access.?denied|STATUS_ACCESS|401|403|InvalidAccessKey|SignatureDoesNotMatch/i, 'Accesul a fost refuzat. Verifică utilizatorul, parola și dreptul de scriere în dosarul ales.'], [/bad network name|share|not find the network/i, 'Dosarul partajat nu există pe NAS. Verifică numele lui.'], [/no such host|lookup|i\/o timeout|refused|unreachable|no route|deadline|timed out/i, 'Serverul de stocare nu răspunde. Verifică adresa și dacă este pornit.'], [/token|oauth|invalid_grant/i, 'Conectarea la cont a expirat. Reconectează contul.'], [/quota|insufficient|no space|disk full/i, 'Nu mai este loc liber în stocarea aleasă.'], [/permission denied|operation not permitted/i, 'Serverul nu are drept de scriere în dosarul ales.'], [/not found|no such file/i, 'Dosarul nu a fost găsit.']].find(([x]) => x.test(t));
  return r ? r[1] : 'Operația cu stocarea nu a reușit. Detaliile sunt în jurnalul tehnic.';
};

/** Numele sub care un dosar local este partajat din Windows, citit din registru; partajările ascunse (cu $) nu sunt pentru colegi. */
export function adresaPartajata(registru, cale, calculator) {
  const curata = c => c.replaceAll('/', '\\').replace(/\\+$/, ''), tinta = curata(cale); let ales = null;
  for (const rand of String(registru).split(/\r?\n/)) {
    const m = /^\s+(.+?)\s+REG_MULTI_SZ\s+(.*)$/.exec(rand), p = m && /(?:^|\\0)Path=(.*?)(?:\\0(?:[A-Z][A-Za-z]*=|\\0|$)|$)/.exec(m[2]); if (!p || m[1].endsWith('$')) continue;
    const baza = curata(p[1]), mic = baza.toLowerCase(); if (tinta.toLowerCase() !== mic && !tinta.toLowerCase().startsWith(`${mic}\\`)) continue;
    if (!ales || baza.length > ales.baza.length) ales = { nume: m[1], baza };
  }
  return ales ? `\\\\${calculator}\\${ales.nume}${tinta.slice(ales.baza.length)}` : '';
}

export class Stocare {
  constructor(server) { this.server = server; this.conectari = new Map(); this.stari = {}; this.lucru = false; this.config = { locuri: [], sablon: SABLON, automat: true, deCand: '', ...server.config.stocare }; this.teren = new Teren(this); }
  get dosar() { return path.join(this.server.date, 'stocare'); }
  get fisier() { return path.join(this.dosar, 'rclone.conf'); }
  executabil() { return process.env.VERTEX_RCLONE || path.join(this.server.dosar, 'unelte', WINDOWS ? 'rclone.exe' : 'rclone'); }
  salveaza() { this.server.config.stocare = this.config; salveazaConfig(this.server.date, this.server.config); }
  loc(id) { const l = this.config.locuri.find(x => x.id === id); if (!l) throw eroare('Locul de stocare nu mai există.', 404); return l; }
  get locComenzi() { return this.config.locuri.find(l => l.comenzi); }

  proces(argumente, { stdio = ['ignore', 'pipe', 'pipe'] } = {}) {
    fs.mkdirSync(this.dosar, { recursive: true, mode: 0o700 }); if (!fs.existsSync(this.fisier)) fs.writeFileSync(this.fisier, '', { mode: 0o600 });
    const env = { ...process.env, RCLONE_CONFIG: this.fisier }; return spawn(this.executabil(), [...argumente, '--contimeout', '10s', '--timeout', '60s', '--retries', '2', '--low-level-retries', '2', '--ask-password=false'], { windowsHide: true, stdio, env });
  }
  /** Partajarea din Windows poate scoate serviciul din drepturile dosarului. Proprietarul și le poate reda; pentru dosarul creat de altcineva este nevoie de administrator. */
  redaDreptul(cale) { return WINDOWS && spawnSync('icacls', [cale, '/grant', '*S-1-5-19:(OI)(CI)M', '/C', '/Q'], { windowsHide: true, timeout: 60e3 }).status === 0; }
  async rclone(argumente, o = {}) {
    try { return await this.executa(argumente, o); }
    catch (e) {
      if (!e.interzis) throw e; const redate = this.config.locuri.filter(l => l.tip === 'dosar' && argumente.some(a => String(a).startsWith(l.cale)) && this.redaDreptul(l.cale)); if (!redate.length) throw e;
      this.server.jurnal(`[stocare] drept refăcut pentru ${redate.map(l => l.cale).join(', ')}`); return this.executa(argumente, o);
    }
  }
  executa(argumente, { intrare, timp = 60e3, laPornire } = {}) {
    return new Promise((ok, nu) => {
      const p = this.proces(argumente, { stdio: ['pipe', 'pipe', 'pipe'] }); laPornire?.(p); let iesire = '', erori = '';
      const ceas = setTimeout(() => { erori += ' timed out'; p.kill('SIGKILL'); }, timp);
      p.stdout.on('data', d => { if (iesire.length < 2e7) iesire += d; }); p.stderr.on('data', d => { erori = (erori + d).slice(-4000); });
      p.on('error', e => { clearTimeout(ceas); nu(eroare(e.code === 'ENOENT' ? 'Componenta de stocare lipsește din instalare.' : 'Componenta de stocare nu a pornit.', 500)); });
      p.on('close', cod => { clearTimeout(ceas); if (cod === 0) return ok(iesire); this.server.jurnal(`[stocare] ${argumente[0]}: ${erori.replace(/\s+/g, ' ').slice(-600)}`); nu(Object.assign(eroare(mesaj(erori), 502), { lipsa: cod === 3, interzis: /access is denied/i.test(erori) })); });
      p.stdin.on('error', () => {}); p.stdin.end(intrare);
    });
  }
  tinta(l, ...parti) {
    const rel = parti.map(caleSigura).filter(Boolean).join('/');
    if (l.tip === 'dosar') return rel ? path.join(l.cale, ...rel.split('/')) : l.cale;
    return `${l.id}:${[l.cale, rel].filter(Boolean).join('/')}`;
  }
  partajata(l) {
    if (l.tip !== 'dosar' || !WINDOWS) return '';
    if (Date.now() > (this.partajariPana || 0)) { const r = spawnSync('reg', ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\LanmanServer\\Shares'], { windowsHide: true, encoding: 'utf8', timeout: 5000 }); this.partajari = r.status === 0 ? r.stdout : ''; this.partajariPana = Date.now() + 60e3; }
    return adresaPartajata(this.partajari, l.cale, os.hostname());
  }
  /** Dosar de pe un server Windows, încă nepartajat: calea lui se deschide numai pe calculatorul-server. */
  numaiServer(l) { return WINDOWS && l.tip === 'dosar' && !l.adresaColegi && !this.partajata(l); }
  bazaAdresei(l) { return l.adresaColegi || (l.tip === 'nas' ? `\\\\${l.gazda}\\${(l.cale || '').replaceAll('/', '\\')}` : this.partajata(l) || (WINDOWS && l.tip === 'dosar' ? l.cale : '')); }
  /** Adresa pe care o deschid colegii în Explorer; pentru cloud nu există una. */
  adresa(l, rel = '', baza = this.bazaAdresei(l)) {
    if (!baza) return '';
    const s = baza.includes('\\') ? '\\' : '/'; return [baza.replace(/[\\/]+$/, ''), ...rel.split('/').filter(Boolean)].join(s);
  }
  // Configurația rclone este scrisă direct: parolele nu trec prin linia de comandă, vizibilă altor programe.
  citesteConf() { const r = {}; let s; try { for (const l of fs.readFileSync(this.fisier, 'utf8').split('\n')) { const a = l.match(/^\[(.+)\]$/), b = l.match(/^(\w+) = (.*)$/); if (a) s = r[a[1]] = {}; else if (b && s) s[b[1]] = b[2]; } } catch { /* prima folosire */ } return r; }
  scrieConf(id, valori) { const c = this.citesteConf(); if (valori) c[id] = valori; else delete c[id]; fs.mkdirSync(this.dosar, { recursive: true, mode: 0o700 }); scrieAtomic(this.fisier, Object.entries(c).map(([n, v]) => `[${n}]\n${Object.entries(v).filter(([, y]) => y !== undefined && y !== '').map(([k, y]) => `${k} = ${String(y).replace(/[\r\n]/g, '')}`).join('\n')}\n`).join('\n')); }
  async ascunde(parola) { return (await this.rclone(['obscure', '-'], { intrare: parola })).trim(); }

  async valori(x, vechi = {}) {
    const parola = String(x.parola || '');
    if (x.tip === 'dosar') return null;
    if (x.tip === 'nas') {
      const host = curat(x.gazda, 120).replace(/^[\\/]+/, '').split(/[\\/]/)[0]; if (!/^[\w.-]+$/.test(host)) throw eroare('Scrie numele sau adresa IP a NAS-ului, de exemplu 192.168.1.10.');
      if (!parola && !vechi.pass && curat(x.utilizator)) throw eroare('Scrie parola utilizatorului de pe NAS.');
      return { type: 'smb', host, port: x.port ? String(Number(x.port) || 445) : '', user: curat(x.utilizator, 120) || 'guest', domain: curat(x.domeniu, 80), pass: parola ? await this.ascunde(parola) : vechi.pass };
    }
    if (x.tip === 'webdav') { let u; try { u = new URL(curat(x.url, 500)); } catch { /* mai jos */ } if (!u || !/^https?:$/.test(u.protocol)) throw eroare('Scrie adresa WebDAV completă, cu https://.'); return { type: 'webdav', url: u.href, vendor: /nextcloud|remote\.php/.test(u.href) ? 'nextcloud' : 'other', user: curat(x.utilizator, 200), pass: parola ? await this.ascunde(parola) : vechi.pass }; }
    if (x.tip === 's3') { let u; try { u = new URL(curat(x.url, 500)); } catch { /* mai jos */ } if (!u) throw eroare('Scrie adresa serviciului S3, cu https://.'); if (!curat(x.utilizator) || (!parola && !vechi.secret_access_key)) throw eroare('Completează cheia de acces și cheia secretă.'); return { type: 's3', provider: 'Other', endpoint: u.href.replace(/\/$/, ''), region: curat(x.regiune, 60), access_key_id: curat(x.utilizator, 200), secret_access_key: parola ? curat(parola, 300) : vechi.secret_access_key, no_check_bucket: 'true' }; }
    if (!vechi.token) throw eroare('Conectează întâi contul.'); return vechi;
  }
  async salveazaLoc(x) {
    if (!TIPURI.includes(x.tip)) throw eroare('Tip de stocare necunoscut.');
    const existent = x.id ? this.config.locuri.find(l => l.id === x.id) : null, id = existent?.id || (/^loc[a-f0-9]{8}$/.test(x.id || '') && this.citesteConf()[x.id] ? x.id : `loc${crypto.randomBytes(4).toString('hex')}`);
    const vechi = this.citesteConf()[id], valori = await this.valori(x, vechi || {});
    let cale = curat(x.cale, 500);
    if (x.tip === 'dosar') { if (/^(\\\\|\/\/)/.test(cale)) throw eroare('Pentru un dosar din rețea alege varianta NAS sau server de fișiere.'); if (!path.isAbsolute(cale)) throw eroare(WINDOWS ? 'Scrie calea completă, de exemplu D:\\Comenzi.' : 'Scrie calea completă, de exemplu /srv/comenzi.'); cale = path.resolve(cale); const d = path.resolve(this.server.date), r = path.relative(d, cale); if (!r || (!r.startsWith('..') && !path.isAbsolute(r))) throw eroare('Alege un dosar în afara celui cu datele aplicației.'); }
    else { cale = caleSigura(cale); if (x.tip === 'nas' && !cale) throw eroare('Alege dosarul partajat de pe NAS.'); if (x.tip === 's3' && !cale) throw eroare('Scrie numele spațiului (bucket).'); if (['google', 'microsoft'].includes(x.tip) && !cale) cale = 'Craftelis'; }
    const l = { id, tip: x.tip, nume: curat(x.nume, 80) || { dosar: 'Dosar pe server', nas: 'NAS', google: 'Google Drive', microsoft: 'OneDrive / SharePoint', webdav: 'Nextcloud', s3: 'Stocare S3' }[x.tip], cale, comenzi: !!x.comenzi, oglinda: !!x.oglinda && !x.comenzi, faraDosare: (Array.isArray(x.faraDosare) ? x.faraDosare : []).map(caleSigura).filter(Boolean).slice(0, 40), copii: !!x.copii, dosarCopii: existent ? existent.dosarCopii : 'Copii Craftelis', adresaColegi: curat(x.adresaColegi, 300), ...(existent?.adresaScrisa ? { adresaScrisa: existent.adresaScrisa } : {}), ...(valori?.host ? { gazda: valori.host, utilizator: valori.user, domeniu: valori.domain, port: valori.port } : valori?.url || valori?.endpoint ? { url: valori.url || valori.endpoint, utilizator: valori.user || valori.access_key_id, regiune: valori.region } : {}), ...(existent?.cont || x.cont ? { cont: curat(x.cont || existent?.cont, 200) } : {}) };
    if (l.oglinda && l.tip === 'dosar') for (const y of this.config.locuri) if (y.id !== id && y.comenzi && y.tip === 'dosar' && [path.relative(y.cale, l.cale), path.relative(l.cale, y.cale)].some(r => !r || (!r.startsWith('..') && !path.isAbsolute(r)))) throw eroare('Alege pentru copie un dosar separat de cel în care lucrați.');
    if (valori) this.scrieConf(id, valori);
    try { await this.proba(l); } catch (e) { if (valori) this.scrieConf(id, vechi); throw e; }
    if (l.tip === 'dosar') this.redaDreptul(l.cale); // drept propriu, nu doar moștenit de la disc
    if (l.comenzi) for (const y of this.config.locuri) y.comenzi = false;
    this.config.locuri = [...this.config.locuri.filter(y => y.id !== id), l];
    if (l.comenzi && !this.config.deCand) this.config.deCand = new Date().toISOString();
    this.stari[id] = { la: new Date().toISOString(), eroare: '' }; this.oglindaDupa = 0; this.salveaza(); return l;
  }
  sterge(id) { const l = this.loc(id); this.config.locuri = this.config.locuri.filter(x => x !== l); this.scrieConf(id, null); delete this.stari[id]; this.salveaza(); return l; }
  /** Proba este reală: creează dosarul, scrie, citește înapoi și șterge. */
  async proba(l) {
    const nume = `.vertex-proba-${crypto.randomBytes(4).toString('hex')}`, continut = crypto.randomBytes(8).toString('hex');
    await this.rclone(['mkdir', this.tinta(l)]); await this.rclone(['rcat', this.tinta(l, nume)], { intrare: continut });
    const citit = await this.rclone(['cat', this.tinta(l, nume)]); await this.rclone(['deletefile', this.tinta(l, nume)]);
    if (citit !== continut) throw eroare('Fișierul de probă nu a putut fi citit înapoi.', 502);
  }
  /** Dosarele dintr-un loc încă nesalvat, pentru alegere în interfață. */
  async rasfoieste(x) {
    if (x.tip === 'dosar') return rasfoiesteServer(x.cale);
    const id = `proba${crypto.randomBytes(4).toString('hex')}`, vechi = x.id ? this.citesteConf()[x.id] : {}; this.scrieConf(id, await this.valori(x, vechi || {}));
    try { const cale = caleSigura(x.cale), r = JSON.parse(await this.rclone(['lsjson', `${id}:${cale}`, '--dirs-only', '--no-modtime'], { timp: 30e3 })); return { cale, parinte: cale ? cale.split('/').slice(0, -1).join('/') : null, dosare: r.map(d => d.Name).filter(n => !/\$$|^[.#@]/.test(n)).sort((a, b) => a.localeCompare(b)).slice(0, 500) }; }
    finally { this.scrieConf(id, null); }
  }

  // ---- Conturi cloud ----
  async conecteaza(tip, x) {
    const produs = this.server.produs.conectare?.[tip] || {}, id = curat(x.clientId, 300) || produs.id || '', secret = curat(x.clientSecret, 300) || produs.secret || '';
    if (!['google', 'microsoft'].includes(tip)) throw eroare('Tip de cont necunoscut.');
    if (tip === 'google' && (!id || !secret)) throw eroare('Completează codul și secretul aplicației Google.');
    for (const [k, c] of this.conectari) { c.proces.kill(); this.conectari.delete(k); } // portul de întoarcere este unul singur
    const fel = tip === 'google' ? 'drive' : 'onedrive', extra = { ...(id ? { client_id: id, client_secret: secret } : {}), ...(tip === 'google' ? { scope: 'drive.file' } : {}) };
    const blob = Buffer.from(JSON.stringify(extra)).toString('base64').replace(/=+$/, ''), p = this.proces(['authorize', fel, blob, '--auth-no-open-browser']), c = { tip, extra, proces: p, iesire: '', token: null, eroare: '' }, cheie = crypto.randomBytes(9).toString('hex');
    this.conectari.set(cheie, c); setTimeout(() => { p.kill(); this.conectari.delete(cheie); }, 15 * 60e3).unref();
    for (const f of [p.stdout, p.stderr]) f.on('data', d => { c.iesire += d; }); p.on('error', () => { c.eroare = 'Componenta de stocare nu a pornit.'; });
    p.on('close', cod => {
      const b = c.iesire.match(/--->\s*([\s\S]+?)\s*<---/)?.[1]; let j; try { j = JSON.parse(b); } catch { try { j = JSON.parse(Buffer.from(b || '', 'base64').toString()); } catch { /* fără rezultat */ } }
      c.token = j?.token ? (typeof j.token === 'string' ? j.token : JSON.stringify(j.token)) : j?.access_token ? JSON.stringify(j) : null; if (!c.token) { c.eroare ||= 'Contul nu a fost conectat. Încearcă din nou.'; this.server.jurnal(`[stocare] conectare ${tip}: cod ${cod}`); }
    });
    for (let i = 0; i < 60; i++) { const u = c.iesire.match(/http:\/\/127\.0\.0\.1:\d+\/auth\?state=[\w-]+/)?.[0]; if (u) { const r = await fetch(u, { redirect: 'manual' }); const adresa = r.headers.get('location'); if (!adresa) break; return { cheie, adresa }; } if (c.eroare) break; await new Promise(r => setTimeout(r, 150)); }
    p.kill(); this.conectari.delete(cheie); throw eroare('Conectarea nu a putut fi pornită. Verifică dacă portul 53682 este liber pe server.', 502);
  }
  /** Când administratorul lucrează de pe alt calculator, revenirea la „localhost” nu ajunge la server; adresa se lipește în aplicație. */
  async continua(cheie, adresa) {
    const c = this.conectari.get(cheie); if (!c) throw eroare('Conectarea a expirat. Pornește-o din nou.', 410);
    if (adresa && !c.token) { let u; try { u = new URL(curat(adresa, 6000)); } catch { throw eroare('Lipește adresa completă din browser, care începe cu http://localhost:53682.'); } if (!['localhost', '127.0.0.1'].includes(u.hostname) || u.port !== '53682') throw eroare('Lipește adresa completă din browser, care începe cu http://localhost:53682.'); await fetch(`http://127.0.0.1:53682/${u.search}`).then(r => r.text()).catch(() => ''); for (let i = 0; i < 80 && !c.token && !c.eroare; i++) await new Promise(r => setTimeout(r, 150)); }
    if (c.eroare) { this.conectari.delete(cheie); throw eroare(c.eroare, 502); }
    if (!c.token) return { gata: false };
    const id = `loc${crypto.randomBytes(4).toString('hex')}`; this.scrieConf(id, { type: c.tip === 'google' ? 'drive' : 'onedrive', ...c.extra, token: c.token }); this.conectari.delete(cheie);
    return { gata: true, id, ...(c.tip === 'microsoft' ? { biblioteci: await this.biblioteci(id, '').catch(() => []) } : {}) };
  }
  async biblioteci(id, cauta) {
    const conf = this.citesteConf()[id]; if (!conf?.token) throw eroare('Conectează întâi contul.');
    const g = async p => { const r = await fetch(`https://graph.microsoft.com/v1.0${p}`, { headers: { authorization: `Bearer ${JSON.parse(conf.token).access_token}` }, signal: AbortSignal.timeout(20e3) }); if (!r.ok) throw eroare('Microsoft a refuzat citirea bibliotecilor. Pentru SharePoint poate fi nevoie de acordul administratorului Microsoft 365.', 502); return r.json(); };
    if (!cauta) { const d = await g('/me/drive'); return [{ id: d.id, fel: d.driveType, nume: 'OneDrive-ul meu' }]; }
    const r = [];
    for (const s of ((await g(`/sites?search=${encodeURIComponent(curat(cauta, 80))}`)).value || []).slice(0, 10)) for (const d of (await g(`/sites/${s.id}/drives`)).value || []) r.push({ id: d.id, fel: d.driveType, nume: `${s.displayName || s.name} / ${d.name}` });
    return r;
  }
  alegeBiblioteca(id, b) { const c = this.citesteConf()[id]; if (!c?.token || c.type !== 'onedrive') throw eroare('Conectează întâi contul.'); if (!/^[\w!.-]{5,200}$/.test(b?.id || '') || !['personal', 'business', 'documentLibrary'].includes(b?.fel)) throw eroare('Bibliotecă invalidă.'); this.scrieConf(id, { ...c, drive_id: b.id, drive_type: b.fel }); }

  // ---- Dosarele comenzilor ----
  async dosarComanda(id) { return (await this.server.cere('GET', `/api/collections/dosare_comenzi/records?perPage=1&filter=${encodeURIComponent(`comanda='${id}'`)}`)).items[0] || null; }
  async creeaza(c) {
    const l = this.locComenzi; if (!l) throw eroare('Nu este ales un loc pentru dosarele comenzilor.');
    const existent = await this.dosarComanda(c.id); if (existent) return existent;
    const cale = numeDosar(this.config.sablon, c), dosare = this.config.sablon.dosare; await this.rclone(['mkdir', this.tinta(l, cale)]);
    for (const d of dosare) await this.rclone(['mkdir', this.tinta(l, cale, d.nume)]);
    const r = await this.server.cere('POST', '/api/collections/dosare_comenzi/records', { comanda: c.id, loc: l.id, cale }); this.oglindaDupa = 0;
    // Adresele folosite deja în fișă, calendar și Mod Operator se completează numai dacă sunt goale.
    await this.scrieAdresele(l, c, cale, l.adresaScrisa);
    return r;
  }
  /** O adresă scrisă de om nu se atinge; cele puse de aplicație urmează mutarea sau partajarea dosarului. */
  async scrieAdresele(l, c, cale, veche = '') {
    const completare = {}, fara = p => String(p || '').toLowerCase();
    for (const [rol, camp] of [['productie', 'manual_path'], ['print', 'path_nas_print']]) {
      const d = this.config.sablon.dosare.find(x => x.rol === rol), rel = d ? `${cale}/${d.nume}` : rol === 'productie' ? cale : ''; if (!rel) continue;
      const inainte = veche && this.adresa(l, cale, veche), noua = this.adresa(l, rel), acum = c[camp] || '';
      if (!acum) { if (noua && !felTeren(c.id)) completare[camp] = noua; } // montajele și releveele nu trec prin print și producție
      else if (noua && inainte && (fara(acum) === fara(inainte) || fara(acum).startsWith(fara(inainte) + (inainte.includes('\\') ? '\\' : '/')))) { const x = this.adresa(l, cale) + acum.slice(inainte.length); if (x !== acum) completare[camp] = x; }
    }
    if (Object.keys(completare).length) await this.server.cere('PATCH', `/api/collections/comenzi/records/${c.id}`, completare);
  }
  /** Când dosarul primește altă adresă (partajat, mutat, completată de administrator), comenzile nelivrate o află singure. */
  async actualizeazaAdresele() {
    const l = this.locComenzi, baza = l && this.bazaAdresei(l); if (!baza || l.adresaScrisa === baza || this.scriuAdrese) return 0; this.scriuAdrese = true; let n = 0;
    try {
      for (let pagina = 1; ; pagina++) {
        const f = encodeURIComponent(`loc='${l.id}'&&comanda.status!='livrat'&&comanda.status!='anulata'`), r = await this.server.cere('GET', `/api/collections/dosare_comenzi/records?perPage=200&page=${pagina}&sort=id&expand=comanda&filter=${f}`);
        for (const d of r.items) if (d.expand?.comanda) { await this.scrieAdresele(l, d.expand.comanda, d.cale, l.adresaScrisa); n++; }
        if (pagina >= r.totalPages) break;
      }
      l.adresaScrisa = baza; this.salveaza(); return n;
    } catch (e) { this.server.jurnal(`[stocare] adresele comenzilor: ${e.message}`); return n; } finally { this.scriuAdrese = false; }
  }
  /** Reia singură comenzile rămase fără dosar, de exemplu cât NAS-ul a fost oprit. */
  async completeaza({ toate = false, limita = 25 } = {}) {
    await this.actualizeazaAdresele();
    const l = this.locComenzi; if (!l || this.lucru || (!toate && !this.config.automat)) return { create: 0, ramase: 0 }; this.lucru = true; let create = 0;
    try {
      const f = ["este_ferma=true", "id!~'rv2%'", "id!~'mtj%'", "status!='anulata'", "status!='livrat'", 'dosare_comenzi_via_comanda.id=null', ...(toate ? [] : [`created>='${this.config.deCand.replace('T', ' ')}'`])].join('&&');
      const r = await this.server.cere('GET', `/api/collections/comenzi/records?perPage=${limita}&sort=created&fields=id,numar,ibee_id,client,titlu,created,manual_path,path_nas_print&filter=${encodeURIComponent(f)}`);
      for (const c of r.items) { await this.creeaza(c); create++; }
      if (create) this.stari[l.id] = { la: new Date().toISOString(), eroare: '' };
      return { create, ramase: Math.max(0, r.totalItems - create) };
    } catch (e) { this.stari[l.id] = { la: new Date().toISOString(), eroare: e.cod ? e.message : 'Dosarele comenzilor nu au putut fi create.' }; if (!e.cod) this.server.jurnal(`[stocare] ${e.message}`); if (toate) throw e; return { create, ramase: 1 }; }
    finally { this.lucru = false; }
  }
  deBirou(cale) { return this.config.sablon.dosare.some(d => d.birou && (`${cale}/`.toLowerCase()).startsWith(`${d.nume.toLowerCase()}/`)); }
  async lista(d, cale, birou) {
    cale = caleSigura(cale); if (!birou && this.deBirou(cale)) throw eroare('Dosarul este rezervat biroului.', 403);
    const l = this.loc(d.loc), r = JSON.parse(await this.rclone(['lsjson', this.tinta(l, d.cale, cale)], { timp: 40e3 }));
    return r.filter(f => !f.Name.startsWith('.') && (birou || !this.deBirou(cale ? `${cale}/${f.Name}` : f.Name))).map(f => ({ nume: f.Name, dosar: f.IsDir, marime: f.Size, modificat: f.ModTime })).sort((a, b) => b.dosar - a.dosar || a.nume.localeCompare(b.nume, 'ro', { numeric: true })).slice(0, 1000);
  }
  async trimite(d, cale, birou, res) {
    cale = caleSigura(cale); if (!cale || (!birou && this.deBirou(cale))) throw eroare('Fișier indisponibil.', 403); const l = this.loc(d.loc), t = this.tinta(l, d.cale, cale);
    const f = JSON.parse(await this.rclone(['lsjson', '--stat', t]))  ; if (!f || f.IsDir) throw eroare('Fișierul nu mai există.', 404);
    const nume = cale.split('/').pop(), p = this.proces(['cat', t]); p.stderr.resume(); p.on('error', () => res.destroy()); res.on('close', () => p.kill());
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', ...(f.Size >= 0 ? { 'content-length': f.Size } : {}), 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(nume)}` }); await pipeline(p.stdout, res).catch(() => {});
  }
  async primeste(d, cale, nume, birou, fisier) {
    cale = caleSigura(cale); if (!birou && this.deBirou(cale)) throw eroare('Dosarul este rezervat biroului.', 403);
    const m = curat(nume, 200).match(/^(.*?)(\.[A-Za-z0-9]{1,8})?$/), baza = numeSigur(m[1], 120), ext = m[2] || ''; if (!baza) throw eroare('Nume de fișier invalid.'); const l = this.loc(d.loc), ocupate = new Set((await this.lista(d, cale, true)).map(f => f.nume.toLowerCase()));
    let n = `${baza}${ext}`; for (let i = 2; ocupate.has(n.toLowerCase()); i++) n = `${baza} (${i})${ext}`; // nimic nu se suprascrie
    await this.rclone(['copyto', fisier, this.tinta(l, d.cale, cale, n)], { timp: 60 * 60e3 }); this.oglindaDupa = 0; return n;
  }
  /** Copierea rămâne în dosarul aceleiași comenzi și nu trece peste nimic: numele ocupat primește „(2)”. */
  async copiaza(d, surse, catre, birou) {
    catre = caleSigura(catre); const l = this.loc(d.loc); surse = this.alese(surse, birou); if (!birou && this.deBirou(catre)) throw eroare('Dosarul este rezervat biroului.', 403);
    const ocupate = new Set((await this.lista(d, catre, true)).map(f => f.nume.toLowerCase())), nume = [];
    for (const s of surse) {
      if (`${catre}/`.startsWith(`${s}/`)) throw eroare('Un dosar nu poate fi copiat în el însuși.'); const f = await this.unul(l, d, s), m = f.IsDir ? [0, f.Name, ''] : f.Name.match(/^(.+?)(\.[^.]{1,8})?$/); let n = f.Name; for (let i = 2; ocupate.has(n.toLowerCase()); i++) n = `${m[1]} (${i})${m[2] || ''}`;
      await this.rclone([f.IsDir ? 'copy' : 'copyto', this.tinta(l, d.cale, s), this.tinta(l, d.cale, catre, n), ...(f.IsDir ? ['--create-empty-src-dirs'] : [])], { timp: 60 * 60e3 }); ocupate.add(n.toLowerCase()); nume.push(n);
    }
    this.oglindaDupa = 0; return nume;
  }
  /** Dosarele din structură nu se șterg din fișă; altfel lucrarea ar rămâne fără structura de lucru. */
  async stergeDin(d, surse, birou) {
    const l = this.loc(d.loc); surse = this.alese(surse, birou); const structura = d.comanda && !felTeren(d.comanda) ? this.config.sablon.dosare : d.copiate?.dosare || []; const fix = surse.find(s => structura.some(x => `${x.nume.toLowerCase()}/`.startsWith(`${s.toLowerCase()}/`))); if (fix) throw eroare(`„${fix}” face parte din structura dosarului și nu se șterge. Poți șterge ce conține.`, 409);
    for (const s of surse) { const f = await this.unul(l, d, s); await this.rclone([f.IsDir ? 'purge' : 'deletefile', this.tinta(l, d.cale, s)], { timp: 10 * 60e3 }); }
    return surse;
  }
  alese(surse, birou) { const s = (Array.isArray(surse) ? surse : []).map(caleSigura).filter(Boolean); if (!s.length || s.length > 100) throw eroare('Alege cel puțin un fișier.'); if (!birou && s.some(x => this.deBirou(x))) throw eroare('Dosarul este rezervat biroului.', 403); return s; }
  async unul(l, d, s) { const f = JSON.parse(await this.rclone(['lsjson', '--stat', this.tinta(l, d.cale, s)])); if (!f) throw eroare('Fișierul nu mai există.', 404); return { ...f, Name: s.split('/').pop() }; }

  // ---- Copia dosarelor în al doilea loc ----
  /** Trimite într-un singur sens fișierele noi și modificate. Nu șterge nimic și nu trece peste un fișier mai nou din copie. */
  async oglindeste() {
    const tinte = this.config.locuri.filter(l => l.oglinda); if (!tinte.length || this.oglindire) return; this.oglindire = true; this.oglindaDupa = Date.now() + 10 * 60e3;
    try {
      const recent = new Date(Date.now() - 30 * 864e5).toISOString().replace('T', ' '), filtru = encodeURIComponent(`(comanda.status!='livrat'&&comanda.status!='anulata')||comanda.updated>='${recent}'`), dosare = [];
      for (let pagina = 1; ; pagina++) { const r = await this.server.cere('GET', `/api/collections/dosare_comenzi/records?perPage=500&skipTotal=1&sort=id&page=${pagina}&filter=${filtru}`); dosare.push(...r.items); if (r.items.length < 500) break; }
      for (let pagina = 1; ; pagina++) { const r = await this.server.cere('GET', `/api/collections/dosare_campanii/records?perPage=500&skipTotal=1&sort=id&page=${pagina}&filter=${encodeURIComponent(`campanie.stare!='incheiata'||campanie.updated>='${recent}'`)}`); dosare.push(...r.items); if (r.items.length < 500) break; }
      for (const l of tinte) {
        const spune = x => { this.stari[l.id] = { ...this.stari[l.id], oglinda: { ...this.stari[l.id]?.oglinda, ...x } }; }; let gresit = ''; spune({ inCurs: true });
        for (const sursa of this.config.locuri) {
          const cai = dosare.filter(d => d.loc === sursa.id).map(d => d.cale); if (sursa === l || !cai.length || this.oprit) continue;
          const x = t => t.replace(/[\\*?[\]{}]/g, '\\$&'), reguli = cai.flatMap(c => [...(l.faraDosare || []).map(f => `- /${x(c)}/${x(f)}/**`), `+ /${x(c)}/**`]);
          try { await this.rclone(['copy', this.tinta(sursa), this.tinta(l), '--filter-from', '-', '--create-empty-src-dirs', '--update', ...(l.tip === 'google' ? ['--fast-list'] : []), ...(l.tip === 'microsoft' ? ['--ignore-size', '--ignore-checksum'] : [])], { intrare: `${[...reguli, '- *'].join('\n')}\n`, timp: 12 * 3600e3, laPornire: p => { this.copiere = p; } }); }
          catch (e) { gresit = e.message; }
        }
        spune({ inCurs: false, eroare: gresit, ...(gresit ? {} : { la: new Date().toISOString() }) });
      }
    } catch (e) { this.server.jurnal(`[stocare] copia dosarelor: ${e.message}`); for (const l of tinte) this.stari[l.id] = { ...this.stari[l.id], oglinda: { ...this.stari[l.id]?.oglinda, inCurs: false, eroare: 'Copierea dosarelor nu a pornit. Se reia singură.' } }; }
    finally { this.oglindire = false; this.copiere = null; }
  }

  // ---- Copii de siguranță în afara serverului ----
  async duplica(nume) {
    for (const l of this.config.locuri.filter(x => x.copii)) {
      try {
        const copii = l.dosarCopii || 'Copii Vertex', dosar = this.tinta(l, copii); await this.rclone(['copyto', path.join(this.server.date, 'copii', nume), this.tinta(l, copii, nume)], { timp: 6 * 3600e3 });
        const lista = JSON.parse(await this.rclone(['lsjson', dosar, '--files-only', '--no-modtime'])).map(f => f.Name).filter(n => NUME.test(n)); if (!lista.includes(nume)) throw eroare('Copia nu a fost găsită după trimitere.', 502);
        for (const n of depasite(lista, this.server.config.copii)) await this.rclone(['deletefile', this.tinta(l, copii, n)]);
        this.stari[l.id] = { ...this.stari[l.id], copie: { nume, la: new Date().toISOString(), eroare: '' } }; this.server.jurnal(`Copia ${nume} a fost trimisă în ${l.nume}.`);
      } catch (e) { this.stari[l.id] = { ...this.stari[l.id], copie: { nume, la: new Date().toISOString(), eroare: e.message } }; this.server.jurnal(`Copia nu a ajuns în ${l.nume}: ${e.message}`); }
    }
  }
  stare() { return { ...this.config, locuri: this.config.locuri.map(l => ({ ...l, adresa: this.adresa(l), stare: this.stari[l.id] || null })), google: !!this.server.produs.conectare?.google?.id, windows: WINDOWS }; }
  inchide() { this.oprit = true; this.teren.inchide(); this.copiere?.kill(); for (const c of this.conectari.values()) c.proces.kill(); this.conectari.clear(); }
}
export function rasfoiesteServer(cale) {
  if (!cale && WINDOWS) return { cale: '', parinte: null, dosare: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(x => `${x}:\\`).filter(x => { try { return fs.existsSync(x); } catch { return false; } }) };
  const d = path.resolve(cale || '/'); if (/^(\\\\|\/\/)/.test(d)) throw eroare('Alege un disc al serverului.'); let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { throw eroare('Dosarul nu poate fi citit de aplicație.'); }
  const sus = path.dirname(d); return { cale: d, parinte: sus === d ? (WINDOWS ? '' : null) : sus, dosare: l.filter(x => x.isDirectory() && !/^[.$]/.test(x.name)).map(x => x.name).sort((a, b) => a.localeCompare(b)).slice(0, 500) };
}
