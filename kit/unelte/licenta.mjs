// Emite o licență care se verifică fără internet.
// Folosire: node kit/unelte/licenta.mjs --cheie <pem> --firma "Nume" [--pana 2027-12-31] [--utilizatori 25] [--iesire licenta.json]
import crypto from 'node:crypto';
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { semneaza } from '../lansator/licenta.mjs';
const { values: v } = parseArgs({ options: { cheie: { type: 'string' }, firma: { type: 'string' }, pana: { type: 'string' }, utilizatori: { type: 'string' }, iesire: { type: 'string', default: 'licenta.json' } } });
if (!v.cheie || !v.firma || (v.pana && !/^\d{4}-\d{2}-\d{2}$/.test(v.pana))) { console.error('Folosire: --cheie <pem> --firma "Nume" [--pana AAAA-LL-ZZ] [--utilizatori N] [--iesire fișier]'); process.exit(2); }
const l = { tip: 'licenta', produs: 'vertex', numar: `L-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`, firma: v.firma, emisaLa: new Date().toISOString().slice(0, 10), ...(v.pana ? { valabilaPana: v.pana } : {}), ...(v.utilizatori ? { utilizatori: Number(v.utilizatori) } : {}) };
fs.writeFileSync(v.iesire, JSON.stringify({ ...l, semnatura: semneaza(l, fs.readFileSync(v.cheie, 'utf8')) }, null, 2)); console.log(`${v.iesire}: ${l.numar} pentru ${l.firma}${l.valabilaPana ? `, până la ${l.valabilaPana}` : ', fără expirare'}`);
