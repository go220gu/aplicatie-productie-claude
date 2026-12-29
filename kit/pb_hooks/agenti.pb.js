/// <reference path="../pb_data/types.d.ts" />
// Agentul și contul lui se leagă singure când e-mailul sau numele se potrivesc cu un singur cont; legătura se poate schimba din Administrare, Agenți.
onRecordCreateExecute((e) => { if (!e.record.getString('user_account')) e.record.set('user_account', require(`${__hooks}/ajutor.js`).contulAgentului(e.app, e.record)); e.next(); }, 'agenti_vanzari');
onRecordAfterCreateSuccess((e) => {
  const a = require(`${__hooks}/ajutor.js`);
  try { for (const r of e.app.findRecordsByFilter('agenti_vanzari', 'user_account = ""', '', 0, 0)) if (a.contulAgentului(e.app, r) === e.record.id) { r.set('user_account', e.record.id); e.app.save(r); } } catch (x) { console.error('agenti', x); }
  e.next();
}, 'users');
