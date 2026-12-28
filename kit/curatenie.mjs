// Datele unei instalări anterioare: „Fresh install” le pune deoparte, iar dezinstalarea completă, cerută explicit, le șterge.
// Este apelat de instalatoare, după oprirea aplicației: node curatenie.mjs <pune-deoparte|sterge-tot>. Mesajele se văd în instalator, care este în engleză.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const baze = () => ['Craftelis', 'Vertex'].map(n => process.platform === 'win32' ? path.join(process.env.ProgramData || 'C:\\ProgramData', n) : path.join('/var/lib', n.toLowerCase()));
export function puneDeoparte(lista = baze(), acum = new Date()) {
  const s = acum.toISOString().replace(/[-:T]/g, '').slice(0, 14), puse = [];
  for (const d of lista) if (fs.existsSync(d) && fs.readdirSync(d).length) { let nou = `${d}-old-${s}`; for (let i = 2; fs.existsSync(nou); i++) nou = `${d}-old-${s}-${i}`; fs.renameSync(d, nou); puse.push(nou); }
  return puse;
}

// Numai ce scrie aplicația în dosarul ei de date. Orice altceva pus acolo de cineva rămâne pe loc.
const ALE_APLICATIEI = /^(pb_data|pb_data-inainte-de-mutare-\d+|copii|harta|jurnale|temporar|certificat|stocare|unelte|config\.json|licenta\.json|procese\.json|noua\.harta)$/;
const inauntru = (parinte, x) => { const r = path.relative(parinte, x); return !r || (!r.startsWith('..') && !path.isAbsolute(r)); };
/** Dosarele alese de firmă (comenzi, al doilea loc pentru copii) scrise în configurare. */
const caiAlese = (x, r = []) => { if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (typeof v === 'string') { if (['cale', 'dosarSuplimentar'].includes(k) && path.isAbsolute(v)) r.push(path.resolve(v)); } else caiAlese(v, r); return r; };
const citesteJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
/**
 * Șterge definitiv baza de date, setările și copiile locale, inclusiv datele puse deoparte de „Fresh install” și cele mutate pe alt disc.
 * Nu șterge dosarele comenzilor, al doilea loc pentru copii sau ce este în cloud.
 */
export function stergeTot(lista = baze()) {
  const dosare = [], ramase = [], pastrate = new Set();
  const adauga = (d, alNostru) => {
    d = path.resolve(d); if (dosare.includes(d) || !fs.existsSync(d)) return;
    // La un dosar ales de administrator se cere dovada că este al aplicației.
    if (!alNostru && (d === path.parse(d).root || !fs.existsSync(path.join(d, 'pb_data')) || !citesteJson(path.join(d, 'config.json'))?.port)) { ramase.push(d); return; } dosare.push(d);
    const t = path.join(d, 'mutat.txt'); if (!fs.existsSync(t)) return; const nou = fs.readFileSync(t, 'utf8').trim(); if (!path.isAbsolute(nou) || !fs.existsSync(nou)) ramase.push(nou); else adauga(nou, false);
  };
  for (const b of lista) { adauga(b, true); const p = path.dirname(b), n = `${path.basename(b)}-old-`; for (const x of fs.existsSync(p) ? fs.readdirSync(p) : []) if (x.startsWith(n) && /^\d{14}(-\d+)?$/.test(x.slice(n.length))) adauga(path.join(p, x), true); }
  // Se citesc toate configurările înainte de prima ștergere.
  const gata = []; for (const d of dosare) { const f = path.join(d, 'config.json'); if (!fs.existsSync(f)) continue; const c = citesteJson(f); if (!c) { ramase.push(d); continue; } for (const x of caiAlese(c)) pastrate.add(x); }
  for (const d of dosare.reverse()) {
    if (ramase.includes(d)) continue; let greseala = false;
    // Configurarea și trimiterea spre dosarul mutat se șterg ultimele, ca o ștergere întreruptă să poată fi reluată.
    for (const n of fs.readdirSync(d)) { const x = path.join(d, n); if (n === 'config.json' || !ALE_APLICATIEI.test(n) || [...pastrate].some(p => inauntru(x, p) || inauntru(p, x))) continue; try { fs.rmSync(x, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { greseala = true; } }
    if (greseala) { ramase.push(d); continue; }
    if (!ramase.length || !fs.existsSync(path.join(d, 'mutat.txt'))) for (const n of ['config.json', 'mutat.txt']) fs.rmSync(path.join(d, n), { force: true });
    // Dacă au rămas numai dosarele alese de firmă, ștergerea este completă.
    const rest = fs.readdirSync(d).map(n => path.join(d, n)); if (rest.length) { if (rest.every(x => [...pastrate].some(p => inauntru(x, p) || inauntru(p, x)))) gata.push(d); else ramase.push(d); continue; }
    try { fs.rmdirSync(d); gata.push(d); } catch { ramase.push(d); }
  }
  return { sterse: gata, ramase: [...new Set(ramase)], pastrate: [...pastrate].filter(p => fs.existsSync(p)) };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) try {
  if (process.argv[2] === 'pune-deoparte') { const p = puneDeoparte(); console.log(p.length ? `Earlier data was kept in: ${p.join(', ')}` : 'No earlier data found.'); }
  else if (process.argv[2] === 'sterge-tot') {
    const r = stergeTot(); if (r.sterse.length) console.log(`Deleted: ${r.sterse.join(', ')}`); if (r.pastrate.length) console.log(`Not touched, chosen by you: ${r.pastrate.join(', ')}`);
    if (r.ramase.length) { console.log(`Still on this computer, please check: ${r.ramase.join(', ')}`); process.exitCode = 3; }
  } else throw Error('Unknown command.');
} catch (e) { console.error(e.message); process.exit(1); }
