/// <reference path="../pb_data/types.d.ts" />
// Notificările pe e-mail pleacă din contul firmei, numai către adrese verificate. Le cere serverul aplicației, nu browserul.
routerAdd('POST', '/api/craftelis/notificari/email', (e) => {
  const c = require(`${__hooks}/cont.js`), b = e.requestInfo().body, scurt = (v, n) => String(v || '').replace(/\s*[\r\n]+\s*/g, ' ').slice(0, n), html = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  if (!c.activ(e.app)) return e.json(200, { motiv: 'Trimiterea de e-mailuri este oprită' });
  const u = e.app.findRecordById('users', String(b.user || '')); if (!u.verified() || !u.email() || u.getBool('dezactivat')) return e.json(200, { motiv: 'Colegul nu are adresa de e-mail verificată' });
  const m = e.app.settings().meta, titlu = scurt(b.titlu, 200), text = String(b.text || '').slice(0, 2000);
  e.app.newMailClient().send(new MailerMessage({ from: { address: m.senderAddress, name: m.senderName }, to: [{ address: u.email() }], subject: titlu, text: `${titlu}\n\n${text}`, html: `<div style="font-family:Arial,sans-serif;max-width:560px;color:#0f172a"><h2 style="font-size:18px;margin:0 0 8px">${html(titlu)}</h2><p style="font-size:14px;line-height:1.5;white-space:pre-line;margin:0">${html(text)}</p></div>` }));
  return e.json(200, {});
}, $apis.requireSuperuserAuth());
