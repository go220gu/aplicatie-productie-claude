// Certificat public gratuit (Let's Encrypt, protocolul ACME, verificare HTTP-01) pentru domeniul firmei.
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const b64 = v => Buffer.from(typeof v === 'string' ? v : v instanceof Uint8Array ? v : JSON.stringify(v)).toString('base64url');
const eroare = (mesaj, detalii) => Object.assign(Error(mesaj), { cod: 502, detalii });
const EXPLICATII = { dns: 'Domeniul nu duce încă la acest server. Verifică înregistrarea DNS și așteaptă câteva minute după modificare.', connection: 'Serverul nu poate fi atins din internet pe portul 80. Verifică redirecționarea porturilor din router și firewall-ul.', unauthorized: 'La adresa domeniului răspunde alt server. Verifică înregistrarea DNS și redirecționarea portului 80.', caa: 'Domeniul nu permite certificate Let’s Encrypt (înregistrarea CAA).', rateLimited: 'Prea multe încercări pentru acest domeniu. Încearcă din nou peste câteva ore.', rejectedIdentifier: 'Domeniul nu este acceptat de Let’s Encrypt.' };
const explica = p => eroare(EXPLICATII[String(p?.type || '').split(':').pop()] || 'Certificatul nu a putut fi obținut. Detaliile sunt în jurnalul tehnic.', `${p?.type || ''} ${p?.detail || ''}`);

export async function obtineCertificat({ director, domeniu, email, cheieCont, provocari, cere = fetch, asteptare = 1500 }) {
  const cont = cheieCont || crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }), privata = crypto.createPrivateKey(cont), { crv, kty, x, y } = crypto.createPublicKey(privata).export({ format: 'jwk' }), jwk = { crv, kty, x, y };
  const amprenta = crypto.createHash('sha256').update(JSON.stringify(jwk)).digest('base64url'); let nonce, kid;
  const d = await cere(director, { signal: AbortSignal.timeout(20e3) }).then(r => r.json()).catch(() => { throw eroare('Serviciul Let’s Encrypt nu poate fi contactat. Verifică accesul serverului la internet.'); });
  async function post(url, corp, incercare = 0) {
    nonce ??= (await cere(d.newNonce, { method: 'HEAD' })).headers.get('replay-nonce');
    const antet = b64({ alg: 'ES256', nonce, url, ...(kid ? { kid } : { jwk }) }), date = corp === null ? '' : b64(corp), semnatura = crypto.sign('sha256', Buffer.from(`${antet}.${date}`), { key: privata, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    const r = await cere(url, { method: 'POST', headers: { 'content-type': 'application/jose+json' }, body: JSON.stringify({ protected: antet, payload: date, signature: semnatura }), signal: AbortSignal.timeout(30e3) }); nonce = r.headers.get('replay-nonce') || undefined;
    const tip = r.headers.get('content-type') || '', continut = tip.includes('json') ? await r.json() : await r.text();
    if (!r.ok) { if (/badNonce/.test(continut?.type) && incercare < 4) return post(url, corp, incercare + 1); throw explica(continut); }
    return { continut, adresa: r.headers.get('location') };
  }
  kid = (await post(d.newAccount, { termsOfServiceAgreed: true, ...(email ? { contact: [`mailto:${email}`] } : {}) })).adresa;
  const comanda = await post(d.newOrder, { identifiers: [{ type: 'dns', value: domeniu }] }), adresaComanda = comanda.adresa;
  const asteapta = async (url, gata) => { for (let i = 0; i < 40; i++) { const { continut } = await post(url, null); if (continut.status === 'invalid') throw explica(continut.challenges?.find(c => c.error)?.error || continut.error); if (gata.includes(continut.status)) return continut; await new Promise(r => setTimeout(r, asteptare)); } throw eroare('Verificarea domeniului durează prea mult. Încearcă din nou.'); };
  for (const url of comanda.continut.authorizations) {
    const a = (await post(url, null)).continut; if (a.status === 'valid') continue;
    const c = a.challenges.find(z => z.type === 'http-01'); if (!c) throw eroare('Domeniul nu poate fi verificat prin portul 80.');
    provocari.set(c.token, `${c.token}.${amprenta}`); try { await post(c.url, {}); await asteapta(url, ['valid']); } finally { provocari.delete(c.token); }
  }
  const forge = createRequire(import.meta.url)('node-forge'), k = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs1', format: 'pem' } }), csr = forge.pki.createCertificationRequest();
  csr.publicKey = forge.pki.publicKeyFromPem(k.publicKey); csr.setSubject([{ name: 'commonName', value: domeniu }]); csr.setAttributes([{ name: 'extensionRequest', extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: domeniu }] }] }]); csr.sign(forge.pki.privateKeyFromPem(k.privateKey), forge.md.sha256.create());
  await post(comanda.continut.finalize, { csr: Buffer.from(forge.asn1.toDer(forge.pki.certificationRequestToAsn1(csr)).getBytes(), 'binary').toString('base64url') });
  const gata = await asteapta(adresaComanda, ['valid']), cert = (await post(gata.certificate, null)).continut;
  return { cert, key: k.privateKey, cheieCont: cont };
}
