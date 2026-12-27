// Pornește versiunea curentă și o repornește după actualizare. Fișierul rămâne neschimbat între versiuni.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const radacina = path.dirname(fileURLToPath(import.meta.url)), fisier = path.join(radacina, 'versiuni', 'curent.json');
const argumente = process.argv.slice(2), serveste = !argumente.length || argumente[0] === 'porneste';
let copil, oprire = false;
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { oprire = true; copil?.kill(s); });
for (;;) {
  const curent = JSON.parse(fs.readFileSync(fisier, 'utf8'));
  copil = spawn(process.execPath, [path.join(radacina, 'versiuni', curent.versiune, 'lansator', 'principal.mjs'), ...argumente], { stdio: 'inherit', windowsHide: true });
  const cod = await new Promise(r => { copil.on('exit', c => r(c ?? 1)); copil.on('error', () => r(1)); });
  if (oprire || !serveste) process.exit(cod);
  if (cod === 75) continue;
  const acum = JSON.parse(fs.readFileSync(fisier, 'utf8'));
  // O versiune nouă care nu poate porni nici lansatorul este respinsă aici.
  if (acum.proba) { fs.writeFileSync(fisier, JSON.stringify({ versiune: acum.precedenta, restaureaza: acum.copie, respinsa: acum.versiune })); continue; }
  process.exit(cod);
}
