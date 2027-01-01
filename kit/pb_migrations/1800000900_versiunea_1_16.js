/// <reference path="../pb_data/types.d.ts" />
// 1.16: montaje. Fiecare montaj are un rând în `comenzi` (id `mtj…`), ca să apară în listă, în calendar și în Logistică; restul datelor se citesc numai prin serverul aplicației.
migrate((app) => {
  const inchis = { type: 'base', listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null }, timp = [{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }], id = (n) => app.findCollectionByNameOrId(n).id, cont = (name) => ({ name, type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1, cascadeDelete: false }), imagini = ['image/jpeg', 'image/png', 'image/webp'];
  app.save(new Collection({
    ...inchis, name: 'montaje', fields: [
      { name: 'comanda', type: 'relation', required: true, collectionId: id('comenzi'), maxSelect: 1, cascadeDelete: true }, { name: 'comanda_mama', type: 'relation', collectionId: id('comenzi'), maxSelect: 1, cascadeDelete: false },
      { name: 'fel', type: 'text', max: 30 }, { name: 'adresa', type: 'text', max: 1000 }, { name: 'contact_nume', type: 'text', max: 200 }, { name: 'contact_telefon', type: 'text', max: 60 },
      { name: 'data', type: 'text', max: 10 }, { name: 'pana_la', type: 'text', max: 10 }, { name: 'ora_start', type: 'text', max: 5 }, { name: 'ora_stop', type: 'text', max: 5 }, { name: 'in_calendar', type: 'bool' },
      { name: 'masina', type: 'relation', collectionId: id('transport_vehicles'), maxSelect: 1, cascadeDelete: false }, { name: 'responsabil', type: 'text', max: 200 },
      { name: 'lucrari', type: 'json', maxSize: 200000 }, { name: 'scule', type: 'json', maxSize: 100000 }, { name: 'materiale', type: 'json', maxSize: 100000 }, { name: 'detalii', type: 'text', max: 12000 }, { name: 'observatii', type: 'text', max: 12000 },
      { name: 'stare', type: 'text', max: 20, required: true }, { name: 'pornit_la', type: 'date' }, cont('pornit_de'), { name: 'terminat_la', type: 'date' }, cont('terminat_de'),
      { name: 'semnatura', type: 'file', maxSelect: 1, maxSize: 1048576, mimeTypes: imagini, protected: true }, { name: 'semnatar', type: 'text', max: 200 }, { name: 'semnat_la', type: 'date' },
      cont('autor'), { name: 'revizie', type: 'number' }, ...timp,
    ],
    indexes: ['CREATE UNIQUE INDEX idx_montaje_comanda ON montaje (comanda)', 'CREATE INDEX idx_montaje_mama ON montaje (comanda_mama)', 'CREATE INDEX idx_montaje_stare ON montaje (stare, data)'],
  }));
  app.save(new Collection({
    ...inchis, name: 'montaje_poze', fields: [
      { name: 'montaj', type: 'relation', required: true, collectionId: id('montaje'), maxSelect: 1, cascadeDelete: true }, { name: 'faza', type: 'text', max: 20, required: true }, { name: 'foto', type: 'file', maxSelect: 1, maxSize: 5242880, mimeTypes: imagini, protected: true },
      { name: 'nota', type: 'text', max: 2000 }, { name: 'problema', type: 'text', max: 20 }, cont('autor'), { name: 'autor_nume', type: 'text', max: 200 }, ...timp,
    ],
    indexes: ['CREATE INDEX idx_montaje_poze ON montaje_poze (montaj, created)'],
  }));
  const citeste = (r, camp) => { try { return JSON.parse(toString(r.get(camp))); } catch (_) { return null; } }, NIVEL = { admin: 'edit', vanzari: 'edit', productie: 'edit', proiectare: 'view', dtp: 'view', aprovizionare: 'view' };
  for (const r of app.findRecordsByFilter('role_permissions', 'id != ""', '', 0, 0)) { const p = citeste(r, 'permissions') || {}, n = NIVEL[r.getString('role_id')]; if (!n || p.montaje) continue; p.montaje = n; r.set('permissions', p); app.save(r); }
  for (const r of app.findRecordsByFilter('app_settings', 'id != ""', '', 0, 0)) { const m = citeste(r, 'module'); if (Array.isArray(m) && !m.includes('montaje')) { r.set('module', [...m, 'montaje']); app.save(r); } }
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
