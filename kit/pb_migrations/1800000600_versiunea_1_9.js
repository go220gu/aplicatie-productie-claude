/// <reference path="../pb_data/types.d.ts" />
// 1.9: agenții adăugați din Administrare nu aveau cum să fie legați de contul lor, așa că „Clienții mei” și notificările agentului rămâneau goale.
migrate((app) => {
  const cheie = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).sort().join(' '), una = (l) => l.length === 1 ? l[0].id : '';
  const conturi = app.findRecordsByFilter('users', 'dezactivat != true', '', 0, 0);
  for (const r of app.findRecordsByFilter('agenti_vanzari', 'user_account = ""', '', 0, 0)) {
    const mail = r.getString('email').trim().toLowerCase(), nume = cheie(r.getString('nume'));
    const cont = mail && una(conturi.filter(u => u.email().toLowerCase() === mail)) || nume && una(conturi.filter(u => [u.getString('nume_complet'), u.getString('name'), u.getString('login_name')].some(n => cheie(n) === nume)));
    if (cont) app.db().newQuery('UPDATE agenti_vanzari SET user_account = {:u} WHERE id = {:id}').bind({ u: cont, id: r.id }).execute();
  }
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
