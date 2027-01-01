/// <reference path="../pb_data/types.d.ts" />
// Montajul ia data din calendar și oamenii din departamentul pe care este tras.
onRecordCreateRequest((e) => { const m = require(`${__hooks}/montaje.js`); e.next(); if (m.deOm(e)) m.dinCalendar(e.app, e.auth, e.record.getString('comanda')); }, 'calendar_entries');
onRecordUpdateRequest((e) => { const m = require(`${__hooks}/montaje.js`), veche = e.record.original().getString('comanda'); e.next(); if (!m.deOm(e)) return; const c = e.record.getString('comanda'); m.dinCalendar(e.app, e.auth, c); if (veche && veche !== c) m.dinCalendar(e.app, e.auth, veche); }, 'calendar_entries');
onRecordDeleteRequest((e) => { const m = require(`${__hooks}/montaje.js`), c = e.record.getString('comanda'); e.next(); if (m.deOm(e)) m.dinCalendar(e.app, e.auth, c); }, 'calendar_entries');
onRecordUpdateRequest((e) => {
  const m = require(`${__hooks}/montaje.js`); if (!m.esteMontaj(e.record.id) || !m.deOm(e)) return e.next();
  const inainte = m.planul(e.record.original()), oameni = m.oamenii(e.app, e.record); e.next(); m.dinDepartament(e.app, e.auth, e.record, inainte, oameni);
}, 'comenzi');
