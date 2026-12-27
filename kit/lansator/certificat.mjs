// Certificat local pentru acces HTTPS în rețea (camera telefonului funcționează numai pe conexiune sigură).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

export function adreseRetea() {
  // Întâi plăcile de rețea reale; adaptoarele mașinilor virtuale și VPN-urile nu sunt adresa căutată de colegi.
  const virtual = /virtual|vethernet|vbox|vmware|hyper-v|docker|wsl|^br-|^veth|tailscale|zerotier|^tun|^tap|loopback/i, rang = a => (virtual.test(a.nume) ? 10 : 0) + (a.address.startsWith('192.168.') ? 0 : a.address.startsWith('10.') ? 1 : 2);
  return Object.entries(os.networkInterfaces()).flatMap(([nume, l]) => (l || []).map(a => ({ ...a, nume }))).filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).sort((a, b) => rang(a) - rang(b)).map(a => a.address);
}
export function certificat(date) {
  let forge; try { forge = createRequire(import.meta.url)('node-forge'); } catch { return null; }
  const dosar = path.join(date, 'certificat'), f = n => path.join(dosar, n); fs.mkdirSync(dosar, { recursive: true, mode: 0o700 });
  const { pki } = forge, zi = 864e5;
  const chei = () => { const k = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs1', format: 'pem' } }); return { publica: pki.publicKeyFromPem(k.publicKey), privata: pki.privateKeyFromPem(k.privateKey), pem: k.privateKey }; };
  const nou = (cheie, zile) => { const c = pki.createCertificate(); c.publicKey = cheie; c.serialNumber = '00' + crypto.randomBytes(15).toString('hex'); c.validity.notBefore = new Date(Date.now() - zi); c.validity.notAfter = new Date(Date.now() + zile * zi); return c; };
  if (!fs.existsSync(f('autoritate.crt')) || !fs.existsSync(f('autoritate.key'))) {
    const k = chei(), c = nou(k.publica, 3650), nume = [{ name: 'commonName', value: `Craftelis - ${os.hostname()}`.slice(0, 60) }];
    c.setSubject(nume); c.setIssuer(nume); c.setExtensions([{ name: 'basicConstraints', cA: true, critical: true }, { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true }, { name: 'subjectKeyIdentifier' }]);
    c.sign(k.privata, forge.md.sha256.create());
    fs.writeFileSync(f('autoritate.key'), k.pem, { mode: 0o600 }); fs.writeFileSync(f('autoritate.crt'), pki.certificateToPem(c)); fs.rmSync(f('server.crt'), { force: true });
  }
  const nume = [...new Set(['localhost', os.hostname().toLowerCase(), '127.0.0.1', ...adreseRetea()])], semn = nume.join(' ');
  let valabil = false;
  try { const x = new crypto.X509Certificate(fs.readFileSync(f('server.crt'))); valabil = Date.parse(x.validTo) > Date.now() + 30 * zi && fs.readFileSync(f('nume.txt'), 'utf8') === semn; } catch { /* se generează */ }
  if (!valabil) {
    const ca = pki.certificateFromPem(fs.readFileSync(f('autoritate.crt'), 'utf8')), cheieCa = pki.privateKeyFromPem(fs.readFileSync(f('autoritate.key'), 'utf8')), k = chei(), c = nou(k.publica, 390);
    c.setSubject([{ name: 'commonName', value: nume[1].slice(0, 60) }]); c.setIssuer(ca.subject.attributes);
    c.setExtensions([{ name: 'basicConstraints', cA: false }, { name: 'keyUsage', digitalSignature: true, keyEncipherment: true }, { name: 'extKeyUsage', serverAuth: true }, { name: 'subjectAltName', altNames: nume.map(n => /^\d+\.\d+\.\d+\.\d+$/.test(n) ? { type: 7, ip: n } : { type: 2, value: n }) }]);
    c.sign(cheieCa, forge.md.sha256.create());
    fs.writeFileSync(f('server.key'), k.pem, { mode: 0o600 }); fs.writeFileSync(f('server.crt'), pki.certificateToPem(c)); fs.writeFileSync(f('nume.txt'), semn);
  }
  return { key: fs.readFileSync(f('server.key')), cert: fs.readFileSync(f('server.crt')), autoritate: f('autoritate.crt') };
}
