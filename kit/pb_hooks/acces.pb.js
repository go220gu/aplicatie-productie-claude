/// <reference path="../pb_data/types.d.ts" />
// Completează regulile de acces acolo unde o regulă nu poate exprima condiția.

// Hala nu vede și nu modifică valori comerciale.
onRecordEnrich((e) => {
  const u = require(`${__hooks}/ajutor.js`);
  if (!u.doarHala(e.requestInfo)) return e.next();
  for (const camp of u.CAMPURI_COMERCIALE[e.record.collection().name] || []) e.record.hide(camp);
  e.next();
}, 'comenzi', 'comenzi_articole', 'materiale', 'formate', 'clienti');

onRecordUpdateRequest((e) => {
  const u = require(`${__hooks}/ajutor.js`);
  if (u.doarHala(e.requestInfo())) {
    const original = e.record.original();
    for (const camp of u.CAMPURI_PROTEJATE_COMANDA) {
      if (JSON.stringify(e.record.get(camp)) !== JSON.stringify(original.get(camp))) throw new ForbiddenError('Rolul tău nu poate modifica datele comerciale ale comenzii.');
    }
    // Operatorul își ordonează lucrul și raportează progresul; zilele le stabilește producția.
    // Excepția este „Împinge”: lucrarea se mută mai târziu numai împreună cu alerta către responsabili.
    const nou = u.json(e.record, 'planificare_resurse'), vechi = u.json(original, 'planificare_resurse');
    for (const cheie of new Set([...Object.keys(nou), ...Object.keys(vechi)])) {
      const a = nou[cheie], b = vechi[cheie], aceleasi = !!a && !!b && (a.start || '') === (b.start || '') && (a.end || '') === (b.end || '');
      const impinsa = !!a && !!b && !!a.pending_postpone_alert && !!a.pending_postpone_alert.senderId && Date.parse(a.start) > Date.parse(b.start || 0);
      if (!aceleasi && !impinsa) throw new ForbiddenError('Zilele lucrării sunt stabilite de producție.');
    }
  }
  e.next();
}, 'comenzi');

// Setările sunt ale firmei; un utilizator obișnuit își poate salva numai propria personalizare.
onRecordUpdateRequest((e) => {
  const u = require(`${__hooks}/ajutor.js`);
  const auth = e.auth;
  if (!e.hasSuperuserAuth() && !u.are(auth, 'admin')) {
    const original = e.record.original();
    const nou = u.json(e.record, 'comenzi_defaults'), vechi = u.json(original, 'comenzi_defaults');
    const alesNou = ((nou.ui_preferences || {}).customization_users || {})[auth.id];
    for (const camp of e.record.collection().fields.fieldNames()) if (camp !== 'updated') e.record.set(camp, original.get(camp));
    if (alesNou) {
      vechi.ui_preferences = vechi.ui_preferences || {};
      vechi.ui_preferences.customization_users = vechi.ui_preferences.customization_users || {};
      vechi.ui_preferences.customization_users[auth.id] = alesNou;
    }
    e.record.set('comenzi_defaults', vechi);
  }
  e.next();
}, 'app_settings');

// Firma nu poate rămâne fără administrator.
onRecordUpdateRequest((e) => {
  require(`${__hooks}/ajutor.js`).pastreazaAdministrator(e, e.record.getStringSlice('roluri').includes('admin') && !e.record.getBool('dezactivat'));
  e.next();
}, 'users');
onRecordDeleteRequest((e) => { require(`${__hooks}/ajutor.js`).pastreazaAdministrator(e, false); e.next(); }, 'users');

// Modificare numai pornind de la ultima revizie: două persoane nu pot prelua sau rescrie același lucru.
// Verificarea se face în tranzacția scrierii, deci este sigură și la cereri simultane.
onRecordUpdateExecute((e) => {
  const rand = new DynamicModel({ revizie: 0 });
  e.app.db().newQuery(`SELECT revizie FROM {{${e.record.collection().name}}} WHERE id = {:id}`).bind({ id: e.record.id }).one(rand);
  // La ștergerea unei înregistrări, baza golește singură legăturile către ea; aceea nu este o modificare făcută între timp.
  if (e.record.getInt('revizie') === rand.revizie && require(`${__hooks}/ajutor.js`).legaturaDisparuta(e.app, e.record)) e.record.set('revizie', rand.revizie + 1);
  if (e.record.getInt('revizie') !== rand.revizie + 1) throw new ApiError(409, 'Datele s-au schimbat între timp.', { revizie: new ValidationError('revizie_veche', 'Datele s-au schimbat între timp.') });
  e.next();
}, 'cereri', 'cereri_departamente', 'comenzi_articole', 'consumuri');
