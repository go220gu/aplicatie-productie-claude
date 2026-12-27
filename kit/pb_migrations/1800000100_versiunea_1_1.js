/// <reference path="../pb_data/types.d.ts" />
// 1.1: prima fișă dintr-o zi a calendarului are poziția 0, pe care un număr „obligatoriu” o respinge; dosarele de fișiere ale comenzilor.
migrate((app) => {
  const calendar = app.findCollectionByNameOrId('calendar_entries');
  calendar.fields.getByName('slot').required = false;
  app.save(calendar);
  // Fără reguli: numai serverul citește și scrie; aplicația primește datele prin /__kit/dosar, cu verificarea dreptului la comandă.
  app.save(new Collection({
    type: 'base', name: 'dosare_comenzi', listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'comanda', type: 'relation', required: true, collectionId: app.findCollectionByNameOrId('comenzi').id, cascadeDelete: true, maxSelect: 1 },
      { name: 'loc', type: 'text', required: true, max: 40 },
      { name: 'cale', type: 'text', required: true, max: 600 },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_dosare_comenzi_comanda ON dosare_comenzi (comanda)'],
  }));
}, (app) => {
  app.delete(app.findCollectionByNameOrId('dosare_comenzi'));
  const calendar = app.findCollectionByNameOrId('calendar_entries');
  calendar.fields.getByName('slot').required = true;
  app.save(calendar);
});
