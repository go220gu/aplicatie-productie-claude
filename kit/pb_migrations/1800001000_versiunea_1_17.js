/// <reference path="../pb_data/types.d.ts" />
// 1.17: campanii. Locațiile, echipele și traseele se citesc numai prin serverul aplicației.
migrate((app) => {
  const inchis = { type: 'base', listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null }, timp = [{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }], id = (n) => app.findCollectionByNameOrId(n).id, cont = (name) => ({ name, type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1, cascadeDelete: false });
  app.save(new Collection({
    ...inchis, name: 'campanii', fields: [
      { name: 'titlu', type: 'text', max: 200, required: true }, { name: 'client', type: 'text', max: 200 }, { name: 'client_ref', type: 'relation', collectionId: id('clienti'), maxSelect: 1, cascadeDelete: false },
      { name: 'feluri', type: 'json', maxSize: 2000 }, { name: 'note', type: 'text', max: 12000 }, { name: 'stare', type: 'text', max: 20, required: true },
      { name: 'optiuni', type: 'json', maxSize: 20000 }, { name: 'plan', type: 'json', maxSize: 8000000 }, { name: 'acceptat_la', type: 'date' }, cont('acceptat_de'), cont('autor'), { name: 'revizie', type: 'number' }, ...timp,
    ],
    indexes: ['CREATE INDEX idx_campanii_stare ON campanii (stare, updated)'],
  }));
  const campanie = { name: 'campanie', type: 'relation', required: true, collectionId: id('campanii'), maxSelect: 1, cascadeDelete: true };
  app.save(new Collection({
    ...inchis, name: 'campanii_echipe', fields: [
      campanie, { name: 'semn', type: 'text', max: 3, required: true }, { name: 'culoare', type: 'text', max: 9 }, { name: 'nume', type: 'text', max: 150 }, { name: 'externa', type: 'bool' }, { name: 'persoane', type: 'json', maxSize: 20000 }, { name: 'oameni', type: 'number' },
      { name: 'sef', type: 'text', max: 200 }, { name: 'telefon', type: 'text', max: 60 }, { name: 'baza', type: 'text', max: 500 }, { name: 'pozata', type: 'bool' }, { name: 'lat', type: 'number' }, { name: 'lon', type: 'number' }, { name: 'raza', type: 'number' }, ...timp,
    ],
    indexes: ['CREATE INDEX idx_campanii_echipe ON campanii_echipe (campanie, created)'],
  }));
  app.save(new Collection({
    ...inchis, name: 'campanii_locatii', fields: [
      campanie, { name: 'ordine', type: 'number' }, { name: 'denumire', type: 'text', max: 200, required: true }, { name: 'adresa', type: 'text', max: 600 }, { name: 'contact', type: 'text', max: 200 }, { name: 'telefon', type: 'text', max: 60 },
      { name: 'precizie', type: 'text', max: 20 }, { name: 'lat', type: 'number' }, { name: 'lon', type: 'number' }, { name: 'de_la', type: 'text', max: 5 }, { name: 'pana_la', type: 'text', max: 5 }, { name: 'durata', type: 'number' }, { name: 'note', type: 'text', max: 4000 },
      { name: 'echipa', type: 'relation', collectionId: id('campanii_echipe'), maxSelect: 1, cascadeDelete: false }, ...timp,
    ],
    indexes: ['CREATE INDEX idx_campanii_locatii ON campanii_locatii (campanie, ordine)'],
  }));
  const citeste = (r, camp) => { try { return JSON.parse(toString(r.get(camp))); } catch (_) { return null; } }, NIVEL = { admin: 'edit', vanzari: 'edit', productie: 'view' };
  for (const r of app.findRecordsByFilter('role_permissions', 'id != ""', '', 0, 0)) { const p = citeste(r, 'permissions') || {}, n = NIVEL[r.getString('role_id')]; if (!n || p.campanii) continue; p.campanii = n; r.set('permissions', p); app.save(r); }
  for (const r of app.findRecordsByFilter('app_settings', 'id != ""', '', 0, 0)) { const m = citeste(r, 'module'); if (Array.isArray(m) && !m.includes('campanii')) { r.set('module', [...m, 'campanii']); app.save(r); } }
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
