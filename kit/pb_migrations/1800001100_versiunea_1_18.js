/// <reference path="../pb_data/types.d.ts" />
// 1.18: lucrările pe locație, lucrul pe teren cu poze și accesul temporar al clienților și al echipelor externe. Totul se citește numai prin serverul aplicației.
migrate((app) => {
  const inchis = { type: 'base', listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null }, timp = [{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }], id = (n) => app.findCollectionByNameOrId(n).id, cont = (name) => ({ name, type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1, cascadeDelete: false });
  const adauga = (nume, campuri) => { const c = app.findCollectionByNameOrId(nume); for (const f of campuri) c.fields.add(new Field(f)); app.save(c); };
  adauga('campanii', [{ name: 'lucrari', type: 'json', maxSize: 300000 }, { name: 'cerere', type: 'relation', collectionId: id('cereri'), maxSelect: 1, cascadeDelete: false }, { name: 'incheiat_la', type: 'date' }, cont('incheiat_de')]);
  adauga('campanii_locatii', [{ name: 'lucrari', type: 'json', maxSize: 60000 }, { name: 'stare', type: 'text', max: 20 }, { name: 'inceput_la', type: 'date' }, { name: 'terminat_la', type: 'date' }, { name: 'terminat_de', type: 'text', max: 200 }, { name: 'observatii', type: 'text', max: 4000 }]);
  const campanie = { name: 'campanie', type: 'relation', required: true, collectionId: id('campanii'), maxSelect: 1, cascadeDelete: true };
  app.save(new Collection({
    ...inchis, name: 'campanii_poze', fields: [
      campanie, { name: 'locatie', type: 'relation', required: true, collectionId: id('campanii_locatii'), maxSelect: 1, cascadeDelete: true }, { name: 'faza', type: 'text', max: 20, required: true },
      { name: 'foto', type: 'file', maxSelect: 1, maxSize: 5242880, mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], thumbs: ['480x480'], protected: true }, { name: 'nota', type: 'text', max: 2000 }, { name: 'problema', type: 'text', max: 20 }, { name: 'critic', type: 'bool' },
      { name: 'ascuns', type: 'bool' }, { name: 'echipa', type: 'text', max: 15 }, cont('autor'), { name: 'autor_nume', type: 'text', max: 200 }, ...timp,
    ],
    indexes: ['CREATE INDEX idx_campanii_poze ON campanii_poze (campanie, created)', 'CREATE INDEX idx_campanii_poze_loc ON campanii_poze (locatie)'],
  }));
  app.save(new Collection({
    ...inchis, name: 'campanii_acces', fields: [
      campanie, { name: 'fel', type: 'text', max: 20, required: true }, { name: 'echipa', type: 'relation', collectionId: id('campanii_echipe'), maxSelect: 1, cascadeDelete: true }, { name: 'eticheta', type: 'text', max: 200 },
      { name: 'token', type: 'text', max: 80, required: true }, { name: 'pin', type: 'text', max: 12 }, { name: 'sesiune', type: 'text', max: 80, required: true }, { name: 'expira', type: 'date', required: true }, { name: 'revocat', type: 'bool' }, { name: 'arata', type: 'json', maxSize: 2000 },
      { name: 'vazut_la', type: 'date' }, { name: 'vizite', type: 'number' }, cont('autor'), ...timp,
    ],
    indexes: ['CREATE UNIQUE INDEX idx_campanii_acces ON campanii_acces (token)', 'CREATE INDEX idx_campanii_acces_camp ON campanii_acces (campanie)'],
  }));
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
