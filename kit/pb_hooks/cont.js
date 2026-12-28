// Coduri trimise pe e-mail și verificarea în doi pași (TOTP, RFC 6238). Totul se calculează local, fără internet.
const ALFABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', MINUT = 60000;

// ---- Memorie temporară: codurile expiră în câteva minute, deci nu se scriu în bază ----
const citeste = (cheie) => { const v = $app.store().get(cheie); if (!v) return null; const x = JSON.parse(String(v)); if (x.pana < Date.now()) { $app.store().remove(cheie); return null; } return x; };
const scrie = (cheie, x, ms) => $app.store().set(cheie, JSON.stringify(Object.assign({}, x, { pana: Date.now() + ms })));
const sterge = (cheie) => $app.store().remove(cheie);
/** Oprește ghicirea: după `maxim` încercări în intervalul dat, operația așteaptă. */
const limiteaza = (cheie, maxim, minute) => {
  const x = citeste(cheie) || { n: 0 }; if (x.n >= maxim) throw new ApiError(429, 'Prea multe încercări. Așteaptă câteva minute și reia.');
  const rest = x.pana ? x.pana - Date.now() : minute * MINUT; scrie(cheie, { n: x.n + 1 }, rest);
};

// ---- E-mail ----
const activ = (app) => { const s = app.settings(); try { return s.smtp.enabled && app.findCollectionByNameOrId('users').verificationTemplate.body.includes('vertex-account-mail:on') && app.findCollectionByNameOrId('users').verificationTemplate.body.includes('{COD}'); } catch (_) { return false; } };
const trimite = (app, catre, nume, sablon, cod) => {
  const c = app.findCollectionByNameOrId('users'), t = sablon === 'resetare' ? c.resetPasswordTemplate : c.verificationTemplate, m = app.settings().meta, html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  app.newMailClient().send(new MailerMessage({ from: { address: m.senderAddress, name: m.senderName }, to: [{ address: catre }], subject: `${t.subject} · ${cod}`, html: t.body.split('{RECORD:name}').join(html(nume)).split('{COD}').join(cod) }));
};
const codNou = (cheie, date) => { const cod = $security.randomStringWithAlphabet(6, '0123456789'); scrie(cheie, Object.assign({ cod: $security.sha256(cheie + cod), n: 0 }, date), 15 * MINUT); return cod; };
/** Un cod se poate încerca de cinci ori, apoi trebuie cerut altul. */
const verificaCod = (cheie, cod) => {
  const x = citeste(cheie); if (!x) throw new BadRequestError('Codul a expirat. Cere unul nou.');
  if (!$security.equal($security.sha256(cheie + String(cod || '').replace(/\D/g, '')), x.cod)) { if (x.n >= 4) { sterge(cheie); throw new BadRequestError('Codul a fost greșit de prea multe ori. Cere unul nou.'); } scrie(cheie, Object.assign(x, { n: x.n + 1 }), x.pana - Date.now()); throw new BadRequestError('Codul nu este corect.'); }
  sterge(cheie); return x;
};

// ---- TOTP ----
const sha1 = (o) => {
  const m = o.slice(), biti = o.length * 8; m.push(0x80); while (m.length % 64 !== 56) m.push(0); for (let i = 7; i >= 0; i--) m.push(Math.floor(biti / Math.pow(2, 8 * i)) & 255);
  let h = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0]; const rot = (x, n) => (x << n) | (x >>> (32 - n));
  for (let b = 0; b < m.length; b += 64) {
    const w = []; for (let i = 0; i < 16; i++) w.push((m[b + 4 * i] << 24) | (m[b + 4 * i + 1] << 16) | (m[b + 4 * i + 2] << 8) | m[b + 4 * i + 3]); for (let i = 16; i < 80; i++) w.push(rot(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1));
    let [p, q, r, s, t] = h; for (let i = 0; i < 80; i++) { const [f, k] = i < 20 ? [(q & r) | (~q & s), 0x5A827999] : i < 40 ? [q ^ r ^ s, 0x6ED9EBA1] : i < 60 ? [(q & r) | (q & s) | (r & s), 0x8F1BBCDC] : [q ^ r ^ s, 0xCA62C1D6], x = (rot(p, 5) + f + t + k + w[i]) | 0; t = s; s = r; r = rot(q, 30); q = p; p = x; }
    h = [h[0] + p | 0, h[1] + q | 0, h[2] + r | 0, h[3] + s | 0, h[4] + t | 0];
  }
  const e = []; for (const x of h) e.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); return e;
};
const hmac = (cheie, mesaj) => { let k = cheie.length > 64 ? sha1(cheie) : cheie.slice(); while (k.length < 64) k.push(0); return sha1(k.map(x => x ^ 0x5c).concat(sha1(k.map(x => x ^ 0x36).concat(mesaj)))); };
const octeti = (s) => { const r = []; let v = 0, n = 0; for (const c of s) { const i = ALFABET.indexOf(c); if (i < 0) continue; v = (v << 5) | i; n += 5; if (n >= 8) { n -= 8; r.push((v >>> n) & 255); v &= (1 << n) - 1; } } return r; };
const totp = (cheie, pas) => { const m = []; for (let i = 7; i >= 0; i--) m.push(Math.floor(pas / Math.pow(2, 8 * i)) & 255); const h = hmac(octeti(cheie), m), o = h[19] & 15, x = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]; return String(x % 1000000).padStart(6, '0'); };
/** Pasul de 30 de secunde în care codul este valabil, sau 0. Se acceptă un pas înainte și unul după, pentru telefoane cu ceasul puțin decalat. */
const pasValid = (cheie, cod, ultim) => { const acum = Math.floor(Date.now() / 30000); for (const p of [acum, acum - 1, acum + 1]) if (p > ultim && $security.equal(totp(cheie, p), cod)) return p; return 0; };
const amprenta = (id, cod) => $security.sha256(`${id}:${cod}`);
/** Codul din telefon sau unul de rezervă; fiecare se folosește o singură dată. */
const folosesteCod = (app, r, brut) => {
  const cod = String(brut || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^\d{6}$/.test(cod)) { const p = pasValid(r.getString('doi_pasi_cheie'), cod, r.getInt('doi_pasi_ultim')); if (!p) return false; r.set('doi_pasi_ultim', p); app.saveNoValidate(r); return true; }
  let coduri = []; try { coduri = JSON.parse(toString(r.get('doi_pasi_coduri'))) || []; } catch (_) { /* fără coduri */ }
  const a = amprenta(r.id, cod); if (cod.length !== 10 || !coduri.includes(a)) return false; r.set('doi_pasi_coduri', coduri.filter(x => x !== a)); app.saveNoValidate(r); return true;
};
const opreste = (app, r) => { r.set('doi_pasi', false); r.set('doi_pasi_cheie', ''); r.set('doi_pasi_coduri', []); r.set('doi_pasi_ultim', 0); app.saveNoValidate(r); };
// ---- Verificarea cerută de administrator ----
const ceruta = (app) => { const x = citeste('verificare-ceruta'); if (x) return x.v; let v = ''; try { v = app.findRecordsByFilter('app_settings', 'id != ""', '', 1, 0)[0].getString('verificare_ceruta'); } catch (_) { /* bază nouă */ } scrie('verificare-ceruta', { v }, MINUT); return v; };
const indeplineste = (v, u) => !v || (v === 'email' ? u.verified() : v === 'doi_pasi' ? u.getBool('doi_pasi') : u.verified() || u.getBool('doi_pasi'));
/** E-mailul nu se cere cât timp aplicația nu poate trimite coduri; altfel nimeni nu ar mai putea intra. */
const lipseste = (app, u) => { const v = ceruta(app); return !!v && !indeplineste(v, u) && !(v === 'email' && !activ(app)); };
module.exports = { ceruta, indeplineste, lipseste, ALFABET, limiteaza, citeste, scrie, sterge, activ, trimite, codNou, verificaCod, totp, pasValid, folosesteCod, amprenta, opreste };
