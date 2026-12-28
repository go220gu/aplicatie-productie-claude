/// <reference path="../pb_data/types.d.ts" />
// 1.5: valoarea comenzii cu TVA, agentul și datele fiscale ale clientului, verificarea obligatorie la autentificare.
migrate((app) => {
  const col = (n) => app.findCollectionByNameOrId(n), adauga = (nume, campuri) => { const c = col(nume); for (const f of campuri) c.fields.add(new Field(f)); app.save(c); };
  adauga('comenzi', [{ name: 'valoare_cu_tva', type: 'number' }]);
  adauga('clienti', [{ name: 'agent', type: 'relation', collectionId: col('agenti_vanzari').id, maxSelect: 1, cascadeDelete: false }, { name: 'cont_bancar', type: 'text', max: 200 }, { name: 'nr_reg_com', type: 'text', max: 60 }]);
  adauga('app_settings', [{ name: 'verificare_ceruta', type: 'text', max: 10 }]);

  // Planificarea se face numai în calendar: comenzile cu operații programate sunt „în producție”, iar pagina veche dispare din drepturi, meniu și notificări.
  const sql = (q) => app.db().newQuery(q).execute(), inchise = "('cerere', 'livrat', 'livrata', 'livrate', 'anulata')";
  sql(`UPDATE comenzi SET in_productie = (planificare_resurse IS NOT NULL AND planificare_resurse NOT IN ('', '{}', '[]', 'null') AND status NOT IN ${inchise})`);
  sql("UPDATE users SET home_page = '/calendar' WHERE home_page = '/productie'");
  sql("DELETE FROM notification_rules WHERE slug LIKE 'gantt\\_%' ESCAPE '\\'");
  const citeste = (r, camp) => { try { return JSON.parse(toString(r.get(camp))); } catch (_) { return null; } };
  for (const r of app.findRecordsByFilter('role_permissions', 'id != ""', '', 0, 0)) { const p = citeste(r, 'permissions'); if (p && 'gantt' in p) { delete p.gantt; r.set('permissions', p); app.save(r); } }
  for (const r of app.findRecordsByFilter('app_settings', 'id != ""', '', 0, 0)) {
    const module = citeste(r, 'module'), d = citeste(r, 'comenzi_defaults');
    if (Array.isArray(module)) r.set('module', module.filter(m => m !== 'gantt'));
    if (d) { delete d.in_productie; if (d.ui_preferences) delete d.ui_preferences.gantt_user_ids; r.set('comenzi_defaults', d); }
    app.save(r);
  }
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
