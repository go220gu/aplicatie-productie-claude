// Creează o singură dată perechea de chei a producătorului.
// Folosire: node kit/unelte/chei.mjs <dosar din afara proiectului>
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const aici = path.dirname(fileURLToPath(import.meta.url)), proiect = path.resolve(aici, '../..'), dosar = process.argv[2] && path.resolve(process.argv[2]);
if (!dosar) { console.error('Folosire: node kit/unelte/chei.mjs <dosar din afara proiectului>'); process.exit(2); }
if ((dosar + path.sep).startsWith(proiect + path.sep)) { console.error('Cheia privată nu se păstrează în proiect: oricine ar vedea codul ar putea emite licențe.'); process.exit(2); }
const privata = path.join(dosar, 'vertex-cheie-privata.pem'), produs = path.join(aici, '../produs.json');
if (fs.existsSync(privata)) { console.error(`Există deja ${privata}. O cheie nouă ar invalida toate licențele emise.`); process.exit(1); }
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
fs.mkdirSync(dosar, { recursive: true }); fs.writeFileSync(privata, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
const p = JSON.parse(fs.readFileSync(produs, 'utf8')); p.cheiePublica = publicKey.export({ type: 'spki', format: 'der' }).toString('base64'); fs.writeFileSync(produs, `${JSON.stringify(p, null, 2)}\n`);
console.log(`Cheia privată: ${privata}\nCheia publică a fost scrisă în kit/produs.json.`);
