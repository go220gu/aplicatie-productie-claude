// Pornirea automată pe Windows: sarcină programată la pornirea sistemului, sub contul cu drepturi reduse „Local Service”.
// Este apelat de instalator, cu drepturi de administrator: node serviciu.mjs <pregateste|instaleaza|opreste|porneste|dezinstaleaza>
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const radacina = path.dirname(fileURLToPath(import.meta.url)), SARCINA = 'Craftelis', REGULA = 'Craftelis (retea locala)';
// Până la 1.1 produsul s-a numit „Vertex”; instalatorul preia sarcina, regula de firewall și datele vechi.
const SARCINI = [SARCINA, 'Vertex'], REGULI = [REGULA, 'Vertex (retea locala)'];
const alProgramului = n => path.join(process.env.ProgramData || 'C:\\ProgramData', n), areDate = d => ['config.json', 'mutat.txt'].some(f => fs.existsSync(path.join(d, f)));
let date = process.env.VERTEX_DATE || (!areDate(alProgramului('Craftelis')) && areDate(alProgramului('Vertex')) ? alProgramului('Vertex') : alProgramului('Craftelis'));
for (let i = 0; i < 5; i++) try { date = fs.readFileSync(path.join(date, 'mutat.txt'), 'utf8').trim(); } catch { break; }
const xml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const definitie = (r = radacina) => `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Porneste aplicatia Craftelis odata cu calculatorul.</Description></RegistrationInfo>
  <Triggers><BootTrigger><Enabled>true</Enabled></BootTrigger></Triggers>
  <Principals><Principal id="Author"><UserId>S-1-5-19</UserId><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><AllowHardTerminate>true</AllowHardTerminate><StartWhenAvailable>true</StartWhenAvailable><RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable><Enabled>true</Enabled><ExecutionTimeLimit>PT0S</ExecutionTimeLimit><Priority>5</Priority><RestartOnFailure><Interval>PT1M</Interval><Count>99</Count></RestartOnFailure></Settings>
  <Actions Context="Author"><Exec><Command>${xml(path.win32.join(r, 'node.exe'))}</Command><Arguments>porneste.mjs</Arguments><WorkingDirectory>${xml(r)}</WorkingDirectory></Exec></Actions>
</Task>`;
const cmd = (c, a, optional) => { const r = spawnSync(c, a, { windowsHide: true, encoding: 'utf8' }); if (r.status !== 0 && !optional) throw Error(`${c} ${a[0]}: ${(r.stderr || r.stdout || r.error?.message || '').trim()}`); return r.status === 0; };
const config = () => { try { return JSON.parse(fs.readFileSync(path.join(date, 'config.json'), 'utf8')); } catch { return null; } };
const liber = port => new Promise(r => { const s = net.createServer(); s.once('error', () => r(false)); s.listen(port, () => s.close(() => r(true))); });
const viu = port => fetch(`http://127.0.0.1:${port}/__kit/viu`, { signal: AbortSignal.timeout(2000) }).then(r => r.json()).then(j => j.produs === 'vertex' ? j : null).catch(() => null);
const dorme = ms => new Promise(r => setTimeout(r, ms));
async function opreste() {
  const c = config(); if (c && await viu(c.port)) { await fetch(`http://127.0.0.1:${c.port}/__kit/opreste`, { method: 'POST', headers: { 'x-kit-secret': c.secretProgramator } }).catch(() => {}); for (let i = 0; i < 40 && await viu(c.port); i++) await dorme(500); await dorme(1000); }
  for (const s of SARCINI) cmd('schtasks', ['/End', '/TN', s], true);
}
const ramasa = v => Error(`Craftelis ${v} is still running on this computer, so the new version cannot start. Restart the computer, then run this installer again. Your data is safe.`);
async function instaleaza() {
  // O versiune veche rămasă pornită după dezinstalare ar răspunde în locul celei noi.
  await opreste();
  fs.mkdirSync(date, { recursive: true });
  // Baza de date și secretele sunt citite numai de serviciu și de administratorii calculatorului.
  cmd('icacls', [date, '/inheritance:r', '/grant:r', '*S-1-5-19:(OI)(CI)F', '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F', '/Q']);
  cmd('icacls', [path.join(radacina, 'versiuni'), '/grant', '*S-1-5-19:(OI)(CI)M', '/Q']);
  // Harta României vine în instalator; aplicația o despachetează la pornire. Dacă aceeași versiune este deja pusă, nu se mai copiază.
  const langa = path.join(radacina, 'harta-noua'), harta = fs.existsSync(langa) && fs.readdirSync(langa).filter(n => /\.harta$/i.test(n)).sort().pop();
  if (harta) try {
    let are = ''; try { are = JSON.parse(fs.readFileSync(path.join(date, 'harta', 'harta.json'), 'utf8')).versiune; } catch { /* nu este încă nicio hartă */ }
    if (!are || !harta.endsWith(`-${are}.harta`)) fs.copyFileSync(path.join(langa, harta), path.join(date, 'noua.harta'));
  } catch (e) { console.log(`The map of Romania was not copied (${e.message}). You can add it later from inside the application.`); }
  fs.rmSync(langa, { recursive: true, force: true });
  const fisier = path.join(date, 'config.json');
  if (!fs.existsSync(fisier)) { let port = 8080; const v = await viu(port); if (v) throw ramasa(v.versiune); while (!await liber(port) || !await liber(port + 363)) if (++port > 8180) throw Error('No free port between 8080 and 8180.'); fs.writeFileSync(fisier, JSON.stringify({ port, portSigur: port + 363 }, null, 2)); }
  const c = config(), f = path.join(os.tmpdir(), `craftelis-sarcina-${process.pid}.xml`); fs.writeFileSync(f, `\ufeff${definitie()}`, 'utf16le');
  cmd('schtasks', ['/Delete', '/TN', 'Vertex', '/F'], true);
  try { cmd('schtasks', ['/Create', '/TN', SARCINA, '/XML', f, '/F']); } finally { fs.rmSync(f, { force: true }); }
  for (const n of REGULI) cmd('netsh', ['advfirewall', 'firewall', 'delete', 'rule', `name=${n}`], true);
  cmd('netsh', ['advfirewall', 'firewall', 'add', 'rule', `name=${REGULA}`, 'dir=in', 'action=allow', 'protocol=TCP', `localport=${c.port},${c.portSigur}`, 'profile=private,domain', 'remoteip=localsubnet'], true);
  fs.writeFileSync(path.join(radacina, 'Craftelis.url'), `[InternetShortcut]\r\nURL=http://localhost:${c.port}/\r\nIconFile=${path.join(radacina, 'craftelis.ico')}\r\nIconIndex=0\r\n`);
  await porneste();
}
/** Prima deschidere a paginilor durează; o face instalatorul, nu omul care așteaptă în browser. */
const incalzeste = async port => { for (const cale of ['/api/instalare', '/api/identitate', '/instalare', '/login']) for (let i = 0; i < 5; i++) { if (await fetch(`http://localhost:${port}${cale}`, { signal: AbortSignal.timeout(15e3) }).then(r => r.text().then(() => r.ok), () => false)) break; await dorme(1000); } };
async function porneste() {
  const versiune = JSON.parse(fs.readFileSync(path.join(radacina, 'versiuni', 'curent.json'), 'utf8')).versiune;
  cmd('schtasks', ['/Run', '/TN', SARCINA]);
  for (let i = 0; i < 120; i++) { const c = config(), v = c && await viu(c.port); if (v && v.versiune !== versiune) throw ramasa(v.versiune); if (v?.pregatit) return incalzeste(c.port); await dorme(1000); }
  throw Error(`The application did not start within two minutes. The log is in ${path.join(date, 'jurnale', 'craftelis.log')}`);
}
function pregateste() {
  // Actualizările se fac din aplicație, cu copie automată; instalatorul nu calcă peste altă versiune.
  const nou = process.argv[3]; let vechi = null; try { vechi = JSON.parse(fs.readFileSync(path.join(radacina, 'versiuni', 'curent.json'), 'utf8')).versiune; } catch { /* prima instalare */ }
  if (vechi && vechi !== nou) throw Error(`Version ${vechi} is already installed. Update it from inside the application: Administrare, Instalare și copii. To start over, tick Fresh install.`);
}
const COMENZI = { pregateste, instaleaza, opreste, porneste, async dezinstaleaza() { await opreste(); for (const s of SARCINI) cmd('schtasks', ['/Delete', '/TN', s, '/F'], true); for (const n of REGULI) cmd('netsh', ['advfirewall', 'firewall', 'delete', 'rule', `name=${n}`], true); } };
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { try { await COMENZI[process.argv[2]](); } catch (e) { console.error(e.message); process.exit(1); } }
