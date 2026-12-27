// Serii de numere pentru comenzi și cereri. Toate operațiile se fac în tranzacția bazei, deci două persoane nu pot primi același număr.
const IMPLICIT = { comenzi: { model: 'CMD-{AN}-{NR}', cifre: 4, start: 1 }, cereri: { model: 'C-{AN}-{NR}', cifre: 4, start: 1 } };
const MINUTE = 15;
const citeste = (app) => { try { const s = app.findRecordsByFilter('app_settings', 'id != ""', '', 1, 0)[0]; return JSON.parse(toString(s.get('serii'))) || {}; } catch (_) { return {}; } };
const setare = (app, tip) => {
  const s = citeste(app)[tip] || {}, d = IMPLICIT[tip], an = String(new Date().getFullYear()), model = typeof s.model === 'string' && /^[^{}]*(\{AN\}[^{}]*)?\{NR\}$/.test(s.model) ? s.model : d.model;
  return { prefix: model.replace('{AN}', an).replace('{NR}', ''), cifre: Math.min(10, Math.max(1, Number(s.cifre) || d.cifre)), start: !model.includes('{AN}') || !s.an || String(s.an) === an ? Math.max(1, Number(s.start) || 1) : 1 };
};
const scrie = (s, n) => s.prefix + String(n).padStart(s.cifre, '0');
const pozitie = (s, numar) => { const r = numar.slice(s.prefix.length); return numar.startsWith(s.prefix) && /^\d+(-A\d*)?$/.test(r) ? parseInt(r, 10) : 0; };
// SQLite numără direct: prefixul este fix, iar restul începe cu cifrele numărului.
const maxim = (app, tip, s) => {
  const r = new DynamicModel({ n: 0 }), rest = 'SUBSTR(numar, {:l} + 1)';
  app.db().newQuery(`SELECT COALESCE(MAX(n), 0) AS n FROM (
    SELECT CAST(${rest} AS INTEGER) AS n FROM ${tip} WHERE SUBSTR(numar, 1, {:l}) = {:p} AND ${rest} GLOB '[0-9]*' AND ${rest} NOT GLOB '*[^0-9A-]*'
    UNION ALL SELECT CAST(${rest} AS INTEGER) AS n FROM numere WHERE tip = {:t} AND stare = 'rezervat' AND SUBSTR(numar, 1, {:l}) = {:p} AND ${rest} GLOB '[0-9]*' AND ${rest} NOT GLOB '*[^0-9A-]*')`).bind({ l: s.prefix.length, p: s.prefix, t: tip }).one(r);
  return r.n;
};
const folosit = (app, tip, numar) => app.countRecords(tip, $dbx.hashExp({ numar })) > 0;
const rand = (app, tip, numar) => { try { return app.findFirstRecordByFilter('numere', 'tip = {:t} && numar = {:n}', { t: tip, n: numar }); } catch (_) { return null; } };
const elibereaza = (app, tip, numar) => {
  const s = setare(app, tip), n = pozitie(s, numar), r = rand(app, tip, numar);
  if (r) app.delete(r);
  // Ultimul număr al seriei nu are nevoie de listă: următorul formular îl primește oricum.
  if (!n || folosit(app, tip, numar) || n > maxim(app, tip, s)) return curata(app, tip, s);
  app.save(new Record(app.findCollectionByNameOrId('numere'), { tip, numar, stare: 'liber' }));
};
const curata = (app, tip, s) => { const m = maxim(app, tip, s); for (const r of app.findRecordsByFilter('numere', 'tip = {:t} && stare = "liber"', '', 0, 0, { t: tip })) { const n = pozitie(s, r.getString('numar')); if (n > m || folosit(app, tip, r.getString('numar'))) app.delete(r); } };
const expirate = (app, tip) => { const acum = new DateTime().string(); for (const r of app.findRecordsByFilter('numere', 'tip = {:t} && stare = "rezervat" && expira < {:a}', 'numar', 0, 0, { t: tip, a: acum })) elibereaza(app, tip, r.getString('numar')); };
const libere = (app, tip, s) => app.findRecordsByFilter('numere', 'tip = {:t} && stare = "liber"', 'numar', 20, 0, { t: tip }).map(r => r.getString('numar')).filter(n => pozitie(s, n) > 0);
const pana = () => new DateTime(new Date(Date.now() + MINUTE * 60000).toISOString().replace('T', ' '));
module.exports = {
  IMPLICIT, setare, scrie, elibereaza, folosit,
  rezerva: (app, tip, user, cheie) => {
    expirate(app, tip); const s = setare(app, tip); let r = null;
    try { r = app.findFirstRecordByFilter('numere', 'tip = {:t} && user = {:u} && cheie = {:c} && stare = "rezervat"', { t: tip, u: user, c: cheie }); } catch (_) { /* prima rezervare */ }
    if (r && !pozitie(s, r.getString('numar'))) { app.delete(r); r = null; }
    if (r) { r.set('expira', pana()); app.save(r); return { numar: r.getString('numar'), libere: [] }; }
    const alte = libere(app, tip, s), numar = scrie(s, Math.max(maxim(app, tip, s) + 1, s.start));
    const vechi = rand(app, tip, numar); if (vechi) app.delete(vechi);
    app.save(new Record(app.findCollectionByNameOrId('numere'), { tip, numar, stare: 'rezervat', user, cheie, expira: pana() })); return { numar, libere: alte };
  },
  alege: (app, tip, user, cheie, numar) => {
    const r = rand(app, tip, numar); if (!r || r.getString('stare') !== 'liber' || folosit(app, tip, numar)) throw new ApiError(409, 'Numărul a fost folosit între timp de un coleg.');
    for (const x of app.findRecordsByFilter('numere', 'tip = {:t} && user = {:u} && cheie = {:c} && stare = "rezervat"', '', 0, 0, { t: tip, u: user, c: cheie })) app.delete(x);
    r.set('stare', 'rezervat'); r.set('user', user); r.set('cheie', cheie); r.set('expira', pana()); app.save(r); curata(app, tip, setare(app, tip)); return { numar, libere: [] };
  },
  renunta: (app, tip, user, cheie) => { for (const r of app.findRecordsByFilter('numere', 'tip = {:t} && user = {:u} && cheie = {:c} && stare = "rezervat"', '', 0, 0, { t: tip, u: user, c: cheie })) elibereaza(app, tip, r.getString('numar')); return { ok: true }; },
  /** Numărul unui document nou: cel rezervat de formular, dacă mai este al lui, altfel următorul. */
  atribuie: (app, tip, record, user) => {
    const cerut = record.getString('numar'), s = setare(app, tip); let numar = cerut;
    if (cerut) { const r = rand(app, tip, cerut); if (folosit(app, tip, cerut) || r && r.getString('stare') === 'rezervat' && user && r.getString('user') !== user) numar = ''; else if (r) app.delete(r); }
    if (!numar) { expirate(app, tip); numar = scrie(s, Math.max(maxim(app, tip, s) + 1, s.start)); const r = rand(app, tip, numar); if (r) app.delete(r); }
    record.set('numar', numar); return numar;
  },
  /** Comanda anulată păstrează numărul cu „-A”, iar numărul devine liber. Dacă are livrări sau avize, numărul rămâne al ei. */
  anuleaza: (app, record) => {
    const numar = record.getString('numar'), id = record.id; if (!numar || /-A\d*$/.test(numar) || !pozitie(setare(app, 'comenzi'), numar)) return;
    if (app.countRecords('livrari', $dbx.exp("comanda = {:id} AND stare != 'anulata'", { id })) + app.countRecords('avize', $dbx.hashExp({ comanda: id })) > 0) return;
    let k = 1, nou = `${numar}-A`; while (folosit(app, 'comenzi', nou)) nou = `${numar}-A${++k}`;
    record.set('numar', nou); return numar;
  },
  readu: (app, record) => {
    const m = record.getString('numar').match(/^(.*)-A\d*$/); if (!m) return; const r = rand(app, 'comenzi', m[1]);
    if (!folosit(app, 'comenzi', m[1]) && (!r || r.getString('stare') === 'liber')) { if (r) app.delete(r); record.set('numar', m[1]); } else { record.set('numar', ''); module.exports.atribuie(app, 'comenzi', record, ''); }
  },
};
