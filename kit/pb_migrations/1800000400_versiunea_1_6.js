/// <reference path="../pb_data/types.d.ts" />
// 1.6: facturile de recepție au date proprii și pot exista înainte de a fi legate de o comandă; formatele unui material sunt și formatele lui de achiziție.
migrate((app) => {
  const c = app.findCollectionByNameOrId('procurement_invoices');
  c.fields.getByName('links').required = false;
  for (const f of [
    { name: 'furnizor', type: 'text', max: 200 }, { name: 'numar', type: 'text', max: 80 }, { name: 'data', type: 'text', max: 10 }, { name: 'valoare', type: 'number', min: 0 },
    { name: 'moneda', type: 'text', max: 3 }, { name: 'nota', type: 'text', max: 1000 }, { name: 'verificata', type: 'bool' },
  ]) c.fields.add(new Field(f));
  app.save(c);
  // Formatele luate dintr-un catalog comun devin ale materialului, ca fiecare să aibă prețul și stocul lui.
  const tabel = app.findCollectionByNameOrId('formate'), cheie = (n) => String(n || '').toLowerCase().replace(/×/g, 'x').replace(/\s+/g, '').replace(/mm$/, '');
  for (const m of app.findRecordsByFilter('materiale', 'id != ""', '', 0, 0)) {
    const proprii = app.findRecordsByFilter('formate', 'material_id = {:id}', '', 0, 0, { id: m.id }), nume = proprii.map(f => cheie(f.getString('nume'))), id = proprii.map(f => f.id);
    for (const s of m.getStringSlice('formate_suportate')) {
      if (id.includes(s)) continue;
      let f; try { f = app.findRecordById('formate', s); } catch (_) { continue; }
      if (nume.includes(cheie(f.getString('nume')))) continue;
      const r = new Record(tabel);
      for (const camp of ['nume', 'factor_conversie', 'pret_unitar', 'moneda']) r.set(camp, f.get(camp));
      r.set('material_id', m.id); r.set('stoc', 0); app.save(r); id.push(r.id); nume.push(cheie(f.getString('nume')));
    }
    const vechi = m.getStringSlice('formate_suportate'); if (vechi.length === id.length && id.every(x => vechi.includes(x))) continue;
    m.set('formate_suportate', id); app.save(m);
  }
  // Livrările și programul mașinilor sunt acum în Logistică.
  for (const u of app.findRecordsByFilter('users', "home_page = '/livrari' || home_page = '/transport'", '', 0, 0)) { u.set('home_page', '/logistica'); app.saveNoValidate(u); }
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
