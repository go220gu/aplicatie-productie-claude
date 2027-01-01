/// <reference path="../pb_data/types.d.ts" />
// 1.20: mai multe feluri de lucrări pe un montaj, poze cu geolocație și de referință, releveul legat; la campanii librăria de echipe, zona desenată sau pe județe și câmpurile proprii; dosare pe server pentru campanii.
migrate((app) => {
  const inchis = { type: 'base', listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null }, timp = [{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }], id = (n) => app.findCollectionByNameOrId(n).id, cont = (name) => ({ name, type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1, cascadeDelete: false });
  const adauga = (nume, campuri) => { const c = app.findCollectionByNameOrId(nume); for (const f of campuri) c.fields.add(new Field(f)); app.save(c); };
  const loc = (p = '') => [{ name: `${p}lat`, type: 'number' }, { name: `${p}lon`, type: 'number' }, { name: `${p}adresa`, type: 'text', max: 600 }, { name: `${p}precizie`, type: 'number' }];
  const zona = [{ name: 'acoperire', type: 'text', max: 20 }, { name: 'judete', type: 'json', maxSize: 5000 }, { name: 'zona', type: 'json', maxSize: 200000 }];
  adauga('montaje', [{ name: 'feluri', type: 'json', maxSize: 2000 }, { name: 'releveu', type: 'text', max: 15 }, ...loc('pornit_')]);
  adauga('montaje_poze', [...loc(), { name: 'facuta_la', type: 'date' }, { name: 'fisier', type: 'file', maxSelect: 1, maxSize: 31457280, protected: true }, { name: 'nume', type: 'text', max: 200 }]);
  // Poza micșorată, întreagă, pentru fișa PDF din dosarul montajului.
  const pm = app.findCollectionByNameOrId('montaje_poze'); pm.fields.getByName('foto').thumbs = ['1100x1100f']; app.save(pm);
  adauga('campanii_poze', [...loc(), { name: 'facuta_la', type: 'date' }]);
  adauga('campanii', [{ name: 'campuri', type: 'json', maxSize: 20000 }, { name: 'arhiva', type: 'json', maxSize: 5000 }]);
  adauga('campanii_locatii', [{ name: 'extra', type: 'json', maxSize: 60000 }, { name: 'inceput_de', type: 'text', max: 200 }, ...loc('inceput_')]);
  adauga('campanii_echipe', [...zona, { name: 'model', type: 'text', max: 15 }]);
  app.save(new Collection({
    ...inchis, name: 'echipe_librarie', fields: [
      { name: 'nume', type: 'text', max: 150, required: true }, { name: 'semn', type: 'text', max: 3 }, { name: 'culoare', type: 'text', max: 9 }, { name: 'externa', type: 'bool' }, { name: 'persoane', type: 'json', maxSize: 20000 }, { name: 'oameni', type: 'number' },
      { name: 'sef', type: 'text', max: 200 }, { name: 'telefon', type: 'text', max: 60 }, { name: 'baza', type: 'text', max: 500 }, { name: 'pozata', type: 'bool' }, { name: 'lat', type: 'number' }, { name: 'lon', type: 'number' }, { name: 'raza', type: 'number' }, ...zona, { name: 'note', type: 'text', max: 4000 }, cont('autor'), ...timp,
    ],
    indexes: ['CREATE INDEX idx_echipe_librarie ON echipe_librarie (nume)'],
  }));
  // Dosarul campaniei pe server; `copiate` ține minte ce a ajuns deja acolo, ca un fișier șters de om din dosar să nu revină.
  app.save(new Collection({
    ...inchis, name: 'dosare_campanii', fields: [
      { name: 'campanie', type: 'relation', required: true, collectionId: id('campanii'), maxSelect: 1, cascadeDelete: true }, { name: 'loc', type: 'text', max: 40, required: true }, { name: 'cale', type: 'text', max: 600, required: true }, { name: 'copiate', type: 'json', maxSize: 5000000 }, ...timp,
    ],
    indexes: ['CREATE UNIQUE INDEX idx_dosare_campanii ON dosare_campanii (campanie)'],
  }));
  adauga('dosare_comenzi', [{ name: 'copiate', type: 'json', maxSize: 2000000 }]);
  app.db().newQuery("UPDATE montaje SET feluri = json_array(CASE WHEN fel = '' THEN 'montaj' ELSE fel END)").execute();
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
