// Construiește kiturile de instalare și pachetele de actualizare.
// Folosire: node kit/unelte/construieste.mjs --cheie <pem> [--platforma win32-x64] [--iesire dosar] [--binare dosar] [--versiune 1.0.1] [--harta fisier.harta] [--fara-build] [--fara-instalator]
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { toateFisierele } from '../lansator/actualizare.mjs';
import { semneaza, semnaturaValida } from '../lansator/licenta.mjs';

const kit = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), proiect = path.dirname(kit), frontend = path.join(proiect, 'frontend');
const { values: v } = parseArgs({ options: { platforma: { type: 'string', multiple: true }, iesire: { type: 'string', default: path.join(proiect, 'livrare') }, binare: { type: 'string', default: path.join(proiect, 'livrare', 'binare') }, cheie: { type: 'string', default: process.env.VERTEX_CHEIE_PRIVATA }, versiune: { type: 'string' }, harta: { type: 'string' }, 'fara-build': { type: 'boolean' }, 'fara-instalator': { type: 'boolean' } } });
const platforme = v.platforma || ['win32-x64', 'linux-x64'], iesire = path.resolve(v.iesire), binare = path.resolve(v.binare), surse = JSON.parse(fs.readFileSync(path.join(kit, 'unelte/binare.json'), 'utf8'));
const produs = JSON.parse(fs.readFileSync(path.join(kit, 'produs.json'), 'utf8')), versiune = v.versiune || produs.versiune; produs.versiune = versiune;
// Înregistrările produsului la Google și Microsoft vin din mediu: depozitul este public, iar valorile nu se scriu în el.
for (const [tip, nume] of [['google', 'GOOGLE'], ['microsoft', 'MICROSOFT']]) {
  const id = (process.env[`CRAFTELIS_${nume}_ID`] || '').trim(), secret = (process.env[`CRAFTELIS_${nume}_SECRET`] || '').trim(); if (!id && !secret) continue;
  if (tip === 'google' && (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id) || !secret)) throw Error('CRAFTELIS_GOOGLE_ID sau CRAFTELIS_GOOGLE_SECRET lipsește ori este greșit.');
  produs.conectare[tip] = { id, secret };
}
if (!produs.conectare.google.id) console.warn('Atenție: kitul se construiește fără înregistrarea Google a produsului; clienții vor completa propriul Client ID.');
if (!v.cheie || !produs.cheiePublica) throw Error('Lipsește cheia producătorului. Rulează întâi kit/unelte/chei.mjs și transmite --cheie.');
const cheie = fs.readFileSync(v.cheie, 'utf8'); { const x = { proba: 1 }; if (!semnaturaValida({ ...x, semnatura: semneaza(x, cheie) }, produs.cheiePublica)) throw Error('Cheia privată nu corespunde cu cea publică din kit/produs.json.'); }
const ruleaza = (c, a, o = {}) => execFileSync(c, a, { stdio: ['ignore', 'inherit', 'inherit'], ...o }), amprenta = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const copiaza = (a, b, filter) => fs.cpSync(a, b, { recursive: true, dereference: true, filter });

async function binar(p, nume) {
  const b = surse[p][nume], f = path.join(binare, b.fisier);
  if (!fs.existsSync(f)) { fs.mkdirSync(binare, { recursive: true }); const r = await fetch(b.url); if (!r.ok) throw Error(`${b.url}: ${r.status}`); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
  if (amprenta(f) !== b.sha256) throw Error(`Amprentă greșită pentru ${f}. Șterge fișierul și descarcă-l din nou.`);
  return f;
}
function aplicatia() {
  // Adresa bazei nu se fixează la construire: browserul folosește adresa de la care a fost deschisă aplicația.
  if (!v['fara-build']) { const env = { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', VERTEX_BUILD_ID: `${versiune}-${Date.now().toString(36)}` }; for (const k of Object.keys(env)) if (/^NEXT_PUBLIC_|^POCKETBASE_|^CRAFTELIS_/.test(k)) delete env[k]; ruleaza(process.execPath, [path.join(frontend, 'node_modules/next/dist/bin/next'), 'build'], { cwd: frontend, env }); }
  const s = path.join(frontend, '.next/standalone'); if (!fs.existsSync(path.join(s, 'server.js'))) throw Error('Lipsește .next/standalone. Rulează fără --fara-build.'); return s;
}
function licente() {
  const text = ['Craftelis include componentele de mai jos, fiecare sub licența ei.', `\nNode.js ${surse.node} - licența MIT și licențele componentelor incluse (vezi LICENTA-NODE.txt)`, `PocketBase ${surse.pocketbase} - MIT, © Gani Georgiev`, `rclone ${surse.rclone} - MIT, © Nick Craig-Wood\n`], blocat = JSON.parse(fs.readFileSync(path.join(frontend, 'package-lock.json'), 'utf8')).packages;
  for (const [cale, x] of Object.entries(blocat)) { if (!cale || x.dev || x.optional) continue; const d = path.join(frontend, cale); if (!fs.existsSync(d)) continue; const f = fs.readdirSync(d).find(n => /^licen[cs]e/i.test(n) && fs.statSync(path.join(d, n)).isFile()); text.push(`${'-'.repeat(70)}\n${cale.replace(/^.*node_modules\//, '')} ${x.version} (${x.license || 'vezi pachetul'})\n${f ? fs.readFileSync(path.join(d, f), 'utf8').trim() : ''}`); }
  return text.join('\n');
}
/** Programul pentru butoanele „Explorer”: colegii îl descarcă din aplicație, oricare ar fi serverul. */
function explorer() { const f = path.join(iesire, '.explorer.exe'); if (!fs.existsSync(f)) ruleaza('makensis', ['-V2', `-DVERSIUNE=${versiune}`, `-DIESIRE=${f}`, `-DICON=${path.join(kit, 'windows/craftelis.ico')}`, path.join(kit, 'windows/explorer.nsi')]); return f; }
const harta = v.harta && path.resolve(v.harta); if (harta && !fs.existsSync(harta)) throw Error(`Lipsește harta: ${harta}`);
const sursa = aplicatia(), textLicente = licente(); fs.mkdirSync(iesire, { recursive: true });
const livrate = [];
for (const p of platforme) {
  const win = p.startsWith('win32'), lucru = path.join(iesire, `.lucru-${p}`), radacina = path.join(lucru, 'craftelis'), d = path.join(radacina, 'versiuni', versiune); fs.rmSync(lucru, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
  // Fișierele native ale mașinii de construcție nu au ce căuta în pachetul altei platforme; imaginile se servesc neprocesate.
  copiaza(sursa, path.join(d, 'aplicatie'), f => { const r = path.relative(sursa, f).replaceAll('\\', '/'); return !r || (/^(\.next|node_modules|server\.js|package\.json)(\/|$)/.test(r) && !/(^|\/)node_modules\/(@img|sharp|typescript)(\/|$)/.test(r)); });
  copiaza(path.join(frontend, '.next/static'), path.join(d, 'aplicatie/.next/static')); copiaza(path.join(frontend, 'public'), path.join(d, 'aplicatie/public'));
  fs.copyFileSync(explorer(), path.join(d, 'aplicatie/public/downloads/Craftelis-Explorer.exe'));
  const nativ = toateFisierele(d).filter(f => f.endsWith('.node')); if (nativ.length) throw Error(`Module native neașteptate: ${nativ.join(', ')}`);
  copiaza(path.join(kit, 'lansator'), path.join(d, 'lansator')); copiaza(path.join(frontend, 'node_modules/node-forge'), path.join(d, 'lansator/node_modules/node-forge'), f => !/[\\/](dist|flash)([\\/]|$)/.test(f.split('node-forge')[1] || ''));
  copiaza(path.join(kit, 'pb_migrations'), path.join(d, 'baza/migrari')); copiaza(path.join(kit, 'pb_hooks'), path.join(d, 'baza/reguli'));
  ruleaza('unzip', ['-q', '-o', await binar(p, 'pocketbase'), win ? 'pocketbase.exe' : 'pocketbase', '-d', path.join(d, 'baza')]);
  { const rc = await binar(p, 'rclone'), n = surse[p].rclone.fisier.replace(/\.zip$/, ''); fs.mkdirSync(path.join(d, 'unelte')); ruleaza('unzip', ['-q', '-o', '-j', rc, `${n}/${win ? 'rclone.exe' : 'rclone'}`, '-d', path.join(d, 'unelte')]); }
  fs.writeFileSync(path.join(d, 'produs.json'), JSON.stringify(produs, null, 2)); fs.writeFileSync(path.join(d, 'LICENTE-COMPONENTE.txt'), textLicente);
  const m = { tip: 'actualizare', produs: 'vertex', versiune, platforma: p, publicataLa: new Date().toISOString().slice(0, 10), fisiere: Object.fromEntries(toateFisierele(d).sort().map(f => [f, amprenta(path.join(d, f))])) };
  fs.writeFileSync(path.join(d, 'pachet.json'), JSON.stringify({ ...m, semnatura: semneaza(m, cheie) }));
  // Extensia „.vertex” rămâne cât timp există instalări 1.0 și 1.1: acelea arată în fereastra de alegere numai fișierele cu ea.
  const pachet = path.join(iesire, `Craftelis-${versiune}-actualizare-${win ? 'windows' : 'linux'}.vertex`); fs.rmSync(pachet, { force: true }); ruleaza('zip', ['-q', '-r', '-X', pachet, '.'], { cwd: d }); livrate.push(pachet);

  const n = await binar(p, 'node'), nd = surse[p].node.fisier.replace(/\.(zip|tar\.xz)$/, ''), dn = path.join(lucru, 'node'); fs.mkdirSync(dn);
  if (win) ruleaza('unzip', ['-q', n, `${nd}/node.exe`, `${nd}/LICENSE`, '-d', dn]); else ruleaza('tar', ['-xJf', n, '-C', dn, `${nd}/bin/node`, `${nd}/LICENSE`]);
  fs.copyFileSync(path.join(dn, nd, win ? 'node.exe' : 'bin/node'), path.join(radacina, win ? 'node.exe' : 'node')); if (!win) fs.chmodSync(path.join(radacina, 'node'), 0o755); fs.copyFileSync(path.join(dn, nd, 'LICENSE'), path.join(radacina, 'LICENTA-NODE.txt'));
  fs.copyFileSync(path.join(kit, 'porneste.mjs'), path.join(radacina, 'porneste.mjs')); fs.copyFileSync(path.join(kit, 'curatenie.mjs'), path.join(radacina, 'curatenie.mjs')); fs.writeFileSync(path.join(radacina, 'versiuni/curent.json'), JSON.stringify({ versiune }, null, 2));
  copiaza(path.join(kit, win ? 'windows' : 'linux'), radacina, f => !/\.ns[ih]$/.test(f)); fs.copyFileSync(path.join(kit, 'GHID-INSTALARE.md'), path.join(radacina, 'GHID-INSTALARE.md'));
  const lung = Math.max(...toateFisierele(radacina).map(f => f.length)); if (win && lung > 215) throw Error(`Cale prea lungă pentru Windows: ${lung} caractere.`);
  if (!v['fara-instalator']) {
    if (win) { const f = path.join(iesire, `Craftelis-${versiune}-Setup.exe`); ruleaza('makensis', ['-V2', `-DVERSIUNE=${versiune}`, `-DSURSA=${radacina}`, `-DIESIRE=${f}`, `-DICON=${path.join(kit, 'windows/craftelis.ico')}`, ...(harta ? [`-DHARTA=${harta}`] : []), path.join(kit, 'windows/instalator.nsi')]); livrate.push(f); }
    else { const f = path.join(iesire, `Craftelis-${versiune}-linux-x64.tar.gz`); ruleaza('tar', ['--owner=0', '--group=0', '-czf', f, '-C', lucru, 'craftelis']); livrate.push(f); }
  }
}
fs.rmSync(path.join(iesire, '.explorer.exe'), { force: true });
fs.writeFileSync(path.join(iesire, 'SHA256SUMS.txt'), livrate.map(f => `${amprenta(f)}  ${path.basename(f)}`).join('\n') + '\n');
for (const f of livrate) console.log(`${path.basename(f)}  ${(fs.statSync(f).size / 1e6).toFixed(1)} MB`);
