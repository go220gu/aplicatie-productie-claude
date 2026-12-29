/// <reference path="../pb_data/types.d.ts" />
// 1.12: biblioteca produselor venite de la clienți (cote și poze), atașabile ca referință la o cerere sau la o comandă. Drepturile sunt cele ale catalogului.
migrate((app) => {
  const catalog = app.findCollectionByNameOrId('produse_standard');
  const c = new Collection({
    name: 'produse_clienti', type: 'base', listRule: catalog.listRule, viewRule: catalog.viewRule, createRule: catalog.createRule, updateRule: catalog.updateRule, deleteRule: null,
    fields: [
      { name: 'nume', type: 'text', required: true, max: 180, presentable: true }, { name: 'brand', type: 'text', required: true, max: 100 }, { name: 'categorie', type: 'text', max: 100 }, { name: 'cod', type: 'text', max: 80 },
      { name: 'client', type: 'relation', collectionId: app.findCollectionByNameOrId('clienti').id, maxSelect: 1, cascadeDelete: false },
      { name: 'latime', type: 'number', min: 0 }, { name: 'inaltime', type: 'number', min: 0 }, { name: 'adancime', type: 'number', min: 0 }, { name: 'greutate', type: 'number', min: 0 },
      { name: 'cote', type: 'json', maxSize: 20000 }, { name: 'note', type: 'text', max: 6000 },
      { name: 'poze', type: 'file', maxSelect: 12, maxSize: 15728640, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], thumbs: ['600x450', '1200x900'] },
      { name: 'arhivat', type: 'bool' }, { name: 'created_by', type: 'relation', required: true, collectionId: '_pb_users_auth_', maxSelect: 1, cascadeDelete: false },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ],
    indexes: ['CREATE INDEX idx_produse_clienti_brand ON produse_clienti (brand, arhivat)'],
  });
  app.save(c);
  const comenzi = app.findCollectionByNameOrId('comenzi');
  comenzi.fields.add(new Field({ name: 'produse_client', type: 'relation', collectionId: c.id, maxSelect: 30, cascadeDelete: false })); app.save(comenzi);
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
