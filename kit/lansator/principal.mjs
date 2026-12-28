// Punctul de intrare al unei versiuni instalate. Este pornit de ../porneste.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dosarDate, incarcaConfig, salveazaConfig } from './config.mjs';
import { Server, creeazaJurnal } from './server.mjs';
import { citesteCurent, scrieCurent, REPORNESTE } from './actualizare.mjs';
import { inlocuiesteBaza, pregatesteBaza, verificaCopie } from './copii.mjs';

// Închiderea ferestrei în care se afișează mesajele nu oprește aplicația; jurnalul rămâne în fișier.
for (const f of [process.stdout, process.stderr]) f.on('error', () => {});
const dosar = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), radacina = path.resolve(dosar, '..', '..');
const produs = JSON.parse(fs.readFileSync(path.join(dosar, 'produs.json'), 'utf8')), versiune = path.basename(dosar);
const date = dosarDate(radacina), [comanda = 'porneste', ...argumente] = process.argv.slice(2);
const config = incarcaConfig(date, produs), adresa = `http://127.0.0.1:${config.port}`;
const cere = async (metoda, cale, corp) => { const r = await fetch(`${adresa}/__kit/${cale}`, { method: metoda, headers: { 'x-kit-secret': config.secretProgramator }, body: corp }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || `Serverul a răspuns ${r.status}.`); return j; };
const ruleaza = () => fetch(`${adresa}/__kit/viu`, { signal: AbortSignal.timeout(3000) }).then(r => r.json()).then(j => j.produs === 'vertex' ? j : null).catch(() => null);

async function porneste() {
  const jurnal = creeazaJurnal(date), server = new Server({ radacina, versiune, date, config, produs, jurnal });
  const curent = citesteCurent(radacina);
  jurnal(`${produs.nume} ${versiune} pornește. Date: ${date}`);
  if (await ruleaza()) { jurnal('Aplicația este deja pornită.'); process.exit(0); }
  let inchide = false; const oprire = async () => { if (inchide) return; inchide = true; jurnal('Se închide.'); await server.inchide(); process.exit(0); };
  process.on('SIGTERM', oprire); process.on('SIGINT', oprire);
  try { await server.asculta(); }
  catch (e) { jurnal(e.code === 'EADDRINUSE' ? `Portul ${config.port} este folosit de alt program. Schimbă „port” în ${path.join(date, 'config.json')} și pornește din nou.` : e.message); process.exit(1); }
  if (curent.restaureaza) {
    jurnal(`Versiunea ${curent.respinsa} nu a pornit. Revin la ${versiune} și la datele dinainte de actualizare.`);
    (await inlocuiesteBaza(date, await pregatesteBaza(date, path.join(date, 'copii', curent.restaureaza)))).confirma();
    config.ultimaActualizare = { versiune: curent.respinsa, reusita: false, la: new Date().toISOString() }; salveazaConfig(date, config);
    scrieCurent(radacina, { versiune });
  }
  try { await server.pornesteServicii(); }
  catch (e) {
    jurnal(`Pornirea nu a reușit: ${e.message}`); await server.inchide();
    if (curent.proba) { scrieCurent(radacina, { versiune: curent.precedenta, restaureaza: curent.copie, respinsa: versiune }); process.exit(REPORNESTE); }
    process.exit(1);
  }
  if (curent.proba) {
    config.ultimaActualizare = { versiune, din: curent.precedenta, reusita: true, la: new Date().toISOString() }; salveazaConfig(date, config);
    scrieCurent(radacina, { versiune, precedenta: curent.precedenta }); jurnal(`Actualizare confirmată: ${versiune}.`);
    for (const v of fs.readdirSync(path.join(radacina, 'versiuni'), { withFileTypes: true })) if (v.isDirectory() && ![versiune, curent.precedenta].includes(v.name)) fs.rmSync(path.join(radacina, 'versiuni', v.name), { recursive: true, force: true });
  }
  server.programeaza();
}
const COMENZI = {
  porneste,
  async stare() { const s = await ruleaza(); if (!s) { console.log('Oprită.'); process.exitCode = 3; return; } const d = await cere('GET', 'stare'); console.log(`${d.produs} ${d.versiune} pornită\nAdrese: ${d.adrese.map(a => a.adresa).join(', ')}\nLicență: ${d.licenta.tip}\nCopii: ${d.copii.length}${d.copii[0] ? `, ultima ${d.copii[0].creata}` : ''}`); },
  async opreste() { if (!await ruleaza()) return console.log('Aplicația era oprită.'); await cere('POST', 'opreste'); for (let i = 0; i < 60 && await ruleaza(); i++) await new Promise(r => setTimeout(r, 500)); console.log('Oprită.'); },
  async copie() { console.log((await cere('POST', 'copie')).nume); },
  async restaureaza() {
    const f = argumente[0] && path.resolve(argumente[0]); if (!f || !fs.existsSync(f)) throw Error('Folosire: restaureaza <copie.zip>');
    if (await ruleaza()) await cere('POST', 'restaureaza', fs.readFileSync(f));
    else { verificaCopie(f, versiune); (await inlocuiesteBaza(date, await pregatesteBaza(date, f))).confirma(); }
    console.log('Datele au fost restaurate.');
  },
  async parola() {
    const [nume, parola] = argumente; if (!nume || !parola) throw Error('Folosire: parola <nume utilizator> <parola nouă>');
    const jurnal = creeazaJurnal(date, false), s = new Server({ radacina, versiune, date, config, produs, jurnal }), pornita = await ruleaza();
    if (pornita) throw Error('Oprește întâi aplicația (comanda „opreste”).');
    await s.pornesteBaza();
    try {
      const r = await s.cere('GET', `/api/collections/users/records?filter=${encodeURIComponent(`login_name=${JSON.stringify(nume)} || email=${JSON.stringify(nume)}`)}`);
      if (!r.items[0]) throw Error('Utilizatorul nu există.');
      await s.cere('PATCH', `/api/collections/users/records/${r.items[0].id}`, { password: parola, passwordConfirm: parola, dezactivat: false, doi_pasi: false, doi_pasi_cheie: '', doi_pasi_coduri: [], doi_pasi_ultim: 0 }); console.log('Parola a fost schimbată. Verificarea în doi pași este oprită pentru acest cont.');
    } finally { await s.inchide(); }
  },
};
if (!Object.hasOwn(COMENZI, comanda)) { console.error(`Comenzi: ${Object.keys(COMENZI).join(', ')}`); process.exit(2); }
COMENZI[comanda]().catch(e => { console.error(e.message); process.exit(1); });
