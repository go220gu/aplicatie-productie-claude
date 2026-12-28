/// <reference path="../pb_data/types.d.ts" />
// 1.7: comenzile scoase din „Livrată” înainte de această versiune păstrau data livrării și rămâneau în vânzări; culorile cartonașelor din calendar aparțin firmei.
migrate((app) => {
  const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[\s-]+/g, '_'), livrata = (v) => /^(livrat|livrata|livrate|delivered)$/.test(norm(v));
  const stari = app.findRecordsByFilter('workflow_statuses', 'id != ""', 'ordine', 0, 0), dupa = stari.filter(s => livrata(s.getString('slug')) || livrata(s.getString('nume'))), prag = dupa.length ? dupa[0].getInt('ordine') : 1e9;
  const pastreaza = stari.filter(s => s.getString('slug') !== 'anulata' && s.getInt('ordine') >= prag).map(s => s.getString('slug')).concat(dupa.map(s => s.getString('slug')));
  for (const c of app.findRecordsByFilter('comenzi', 'livrata_la != ""', '', 0, 0)) if (!livrata(c.getString('status')) && !pastreaza.includes(c.getString('status'))) app.db().newQuery("UPDATE comenzi SET livrata_la = '' WHERE id = {:id}").bind({ id: c.id }).execute();
  const s = app.findCollectionByNameOrId('app_settings'); s.fields.add(new Field({ name: 'calendar_legenda', type: 'json', maxSize: 20000 })); app.save(s);
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
