/// <reference path="../pb_data/types.d.ts" />
// 1.4: serii de numere cu rezervare, avize, istoricul cursului, estimarea în cerere, setări pe tip de utilizator, verificare în doi pași.
migrate((app) => {
  const U = '@request.auth.collectionName = "users" && @request.auth.dezactivat != true';
  const rol = (...r) => `${U} && (${r.map(x => `@request.auth.roluri:each ?= "${x}"`).join(' || ')})`, BIROU = rol('admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'aprovizionare');
  const col = (n) => app.findCollectionByNameOrId(n), legat = (name, catre, extra) => Object.assign({ name, type: 'relation', collectionId: col(catre).id, maxSelect: 1, cascadeDelete: false }, extra || {});
  const cand = [{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }];
  const inchisa = { type: 'base', createRule: null, updateRule: null, deleteRule: null };
  const adauga = (nume, campuri) => { const c = col(nume); for (const f of campuri) c.fields.add(new Field(f)); app.save(c); };

  // Un rând înseamnă un număr rezervat de un formular deschis sau un număr eliberat, care poate fi refolosit.
  app.save(new Collection(Object.assign({}, inchisa, { name: 'numere', listRule: null, viewRule: null, fields: [
    { name: 'tip', type: 'select', values: ['comenzi', 'cereri'], maxSelect: 1, required: true }, { name: 'numar', type: 'text', required: true, max: 60 }, { name: 'stare', type: 'select', values: ['rezervat', 'liber'], maxSelect: 1, required: true },
    legat('user', 'users', { cascadeDelete: true }), { name: 'cheie', type: 'text', max: 60 }, { name: 'expira', type: 'date' }, ...cand,
  ], indexes: ['CREATE UNIQUE INDEX idx_numere ON numere (tip, numar)'] })));
  app.save(new Collection(Object.assign({}, inchisa, { name: 'avize', listRule: U, viewRule: U, fields: [
    { name: 'numar', type: 'text', required: true, max: 60 }, legat('comanda', 'comenzi'), legat('livrare', 'livrari'), { name: 'data', type: 'date' },
    { name: 'linii', type: 'json', maxSize: 2000000 }, { name: 'firma', type: 'json', maxSize: 200000 }, { name: 'client', type: 'json', maxSize: 200000 },
    { name: 'adresa', type: 'text', max: 1000 }, { name: 'delegat', type: 'text', max: 200 }, { name: 'act', type: 'text', max: 100 }, { name: 'masina', type: 'text', max: 60 }, { name: 'nota', type: 'text', max: 2000 }, { name: 'referinta', type: 'text', max: 200 },
    { name: 'stare', type: 'select', values: ['emis', 'anulat'], maxSelect: 1 }, legat('autor', 'users'), ...cand,
  ], indexes: ['CREATE UNIQUE INDEX idx_avize_numar ON avize (numar)', 'CREATE INDEX idx_avize_comanda ON avize (comanda)'] })));
  app.save(new Collection(Object.assign({}, inchisa, { name: 'curs_istoric', listRule: BIROU, viewRule: BIROU, fields: [
    { name: 'eveniment', type: 'select', values: ['cerere_devizata', 'oferta_trimisa', 'necesar_trimis'], maxSelect: 1, required: true }, legat('comanda', 'comenzi', { cascadeDelete: true }), legat('cerere', 'cereri', { cascadeDelete: true }),
    { name: 'curs', type: 'number', required: true }, { name: 'data_curs', type: 'text', max: 10 }, { name: 'sursa', type: 'text', max: 20 }, { name: 'descriere', type: 'text', max: 300 }, legat('autor', 'users'), ...cand,
  ], indexes: ['CREATE INDEX idx_curs_istoric_cerere ON curs_istoric (cerere, created)', 'CREATE INDEX idx_curs_istoric_comanda ON curs_istoric (comanda, created)'] })));

  adauga('app_settings', ['curs_zi', 'serii', 'tipologii', 'setari_roluri', 'ramase'].map(name => ({ name, type: 'json', maxSize: 500000 })).concat([{ name: 'limba', type: 'text', max: 5 }]));
  adauga('comenzi', [{ name: 'postcalcul_cerut', type: 'bool' }, legat('postcalcul_cerut_de', 'users'), { name: 'postcalcul_cerut_la', type: 'date' }]);
  adauga('users', [{ name: 'doi_pasi', type: 'bool' }, { name: 'doi_pasi_cheie', type: 'text', hidden: true, max: 100 }, { name: 'doi_pasi_coduri', type: 'json', hidden: true, maxSize: 20000 }, { name: 'doi_pasi_ultim', type: 'number', hidden: true }]);

  // Dreptul de a schimba serviciile, workflow-urile și statusurile se alege în Administrare; verificarea este în pb_hooks.
  for (const nume of ['procese_definitii', 'configuratii_productie', 'workflow_statuses', 'workflow_priorities']) { const c = col(nume); c.createRule = U; c.updateRule = U; c.deleteRule = U; app.save(c); }
  const comenzi = col('comenzi'), vede = `${U} && (status != "cerere" || (${BIROU}))`; comenzi.listRule = vede; comenzi.viewRule = vede;
  comenzi.indexes = [...comenzi.indexes, "CREATE UNIQUE INDEX idx_comenzi_numar ON comenzi (numar) WHERE numar != ''", "CREATE UNIQUE INDEX idx_comenzi_cerere ON comenzi (cerere_ref) WHERE cerere_ref != ''"];
  // Numerele repetate nu ar trebui să existe; dacă există, a doua comandă primește un sufix, ca indexul să poată fi creat.
  const repetate = arrayOf(new DynamicModel({ id: '', numar: '' }));
  app.db().newQuery("SELECT id, numar FROM comenzi WHERE numar != '' AND numar IN (SELECT numar FROM comenzi WHERE numar != '' GROUP BY numar HAVING COUNT(*) > 1) ORDER BY numar, created").all(repetate);
  let vechi = '', k = 1; for (const r of repetate) { if (r.numar !== vechi) { vechi = r.numar; k = 1; continue; } app.db().newQuery('UPDATE comenzi SET numar = {:n} WHERE id = {:id}').bind({ n: `${r.numar}/${++k}`, id: r.id }).execute(); }
  app.db().newQuery("UPDATE comenzi SET cerere_ref = '' WHERE cerere_ref != '' AND id NOT IN (SELECT MIN(id) FROM comenzi WHERE cerere_ref != '' GROUP BY cerere_ref)").execute();
  app.save(comenzi);

  // Cererile deschise primesc fișa de estimare, din care va deveni comanda.
  for (const c of app.findRecordsByFilter('cereri', 'stare != "acceptata" && stare != "refuzata" && stare != "anulata"', '', 0, 0)) {
    if (app.countRecords('comenzi', $dbx.hashExp({ cerere_ref: c.id })) > 0) continue;
    const r = new Record(comenzi); r.load({ titlu: c.getString('titlu'), client: c.getString('client'), client_ref: c.getString('client_ref'), descriere: c.getString('detalii'), status: 'cerere', prioritate: 'normala', este_ferma: false, cerere_ref: c.id, tip_deadline: 'tbd', tags_utilaje: [], tags_persoane: [], planificare_resurse: {}, elemente_oferta: [], status_flux: {} });
    try { r.set('agent_vanzari_ref', app.findFirstRecordByFilter('agenti_vanzari', 'user_account = {:u}', { u: c.getString('agent') }).id); } catch (_) { /* agentul nu are fișă încă */ }
    app.save(r);
  }
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
