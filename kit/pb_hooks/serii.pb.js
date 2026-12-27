/// <reference path="../pb_data/types.d.ts" />
// Rezervarea numerelor cât timp formularul este deschis: rezerva (și prelungește), alege un număr eliberat, renunta.
routerAdd('POST', '/api/craftelis/serii/{tip}/{actiune}', (e) => {
  const u = require(`${__hooks}/ajutor.js`), s = require(`${__hooks}/serii.js`), tip = e.request.pathValue('tip'), actiune = e.request.pathValue('actiune'), i = e.requestInfo().body, cheie = String(i.cheie || '');
  if (!e.auth || u.doarHala({ auth: e.auth }) || e.auth.getBool('dezactivat')) throw new ForbiddenError('Nu ai dreptul la această operație.');
  if (!s.IMPLICIT[tip] || !/^[\w-]{8,60}$/.test(cheie)) throw new BadRequestError('Cerere invalidă.');
  let r; $app.runInTransaction((tx) => {
    if (actiune === 'rezerva') r = s.rezerva(tx, tip, e.auth.id, cheie); else if (actiune === 'alege') r = s.alege(tx, tip, e.auth.id, cheie, String(i.numar || '')); else if (actiune === 'renunta') r = s.renunta(tx, tip, e.auth.id, cheie); else throw new NotFoundError('Acțiune necunoscută.');
  });
  return e.json(200, r);
}, $apis.requireAuth('users'));

// Fiecare comandă și fiecare cerere primește automat un număr. Fișa de estimare a unei cereri nu este încă o comandă.
onRecordCreateRequest((e) => { if (e.auth && e.auth.collection().name === 'users') e.record.set('@autor', e.auth.id); e.next(); }, 'comenzi');
onRecordCreateExecute((e) => {
  const tip = e.record.collection().name; if (tip === 'comenzi' && e.record.getString('status') === 'cerere') e.record.set('numar', ''); else require(`${__hooks}/serii.js`).atribuie(e.app, tip, e.record, e.record.getString('@autor') || (tip === 'cereri' ? e.record.getString('agent') : ''));
  e.next();
}, 'comenzi', 'cereri');
onRecordUpdateExecute((e) => {
  const s = require(`${__hooks}/serii.js`), vechi = e.record.original().getString('status'), nou = e.record.getString('status'); let eliberat = '';
  if (vechi !== nou && e.record.original().getString('numar')) {
    if (nou === 'anulata') eliberat = s.anuleaza(e.app, e.record) || ''; else if (vechi === 'anulata') s.readu(e.app, e.record);
  } else if (vechi !== nou && !e.record.getString('numar') && !['', 'cerere', 'anulata'].includes(nou)) s.atribuie(e.app, 'comenzi', e.record, '');
  e.next();
  if (eliberat) s.elibereaza(e.app, 'comenzi', eliberat);
}, 'comenzi');
onRecordDeleteExecute((e) => { const numar = e.record.getString('numar'), tip = e.record.collection().name; e.next(); if (numar && !/-A\d*$/.test(numar)) require(`${__hooks}/serii.js`).elibereaza(e.app, tip, numar); }, 'comenzi', 'cereri');
