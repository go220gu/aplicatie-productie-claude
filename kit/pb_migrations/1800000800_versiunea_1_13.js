/// <reference path="../pb_data/types.d.ts" />
// 1.13: asistentul AI. Cheile, regulile și analizele se citesc numai prin serverul aplicației; colecțiile nu au nicio regulă pentru conturi.
migrate((app) => {
  const inchis = { type: 'base', listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null }, timp = [{ name: 'created', type: 'autodate', onCreate: true, onUpdate: false }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true }];
  app.save(new Collection({ ...inchis, name: 'ai_config', fields: [{ name: 'cheie_claude', type: 'text', max: 400, hidden: true }, { name: 'cheie_openai', type: 'text', max: 400, hidden: true }, { name: 'setari', type: 'json', maxSize: 20000 }, { name: 'reguli', type: 'json', maxSize: 200000 }, ...timp] }));
  app.save(new Collection({
    ...inchis, name: 'ai_analize', fields: [
      { name: 'comanda', type: 'relation', required: true, collectionId: app.findCollectionByNameOrId('comenzi').id, maxSelect: 1, cascadeDelete: true }, { name: 'autor', type: 'relation', collectionId: '_pb_users_auth_', maxSelect: 1, cascadeDelete: false }, { name: 'autor_nume', type: 'text', max: 200 },
      { name: 'fir', type: 'text', max: 40 }, { name: 'mod', type: 'text', max: 30, required: true }, { name: 'furnizor', type: 'text', max: 30 }, { name: 'model', type: 'text', max: 100 }, { name: 'text', type: 'text', max: 20000 },
      { name: 'fisiere', type: 'file', maxSelect: 12, maxSize: 15728640, protected: true }, { name: 'atasamente', type: 'json', maxSize: 20000 }, { name: 'stare', type: 'text', max: 20, required: true }, { name: 'eroare', type: 'text', max: 1000 }, { name: 'raspuns', type: 'json', maxSize: 3000000 },
      { name: 'estimat', type: 'number' }, { name: 'cost', type: 'number' }, { name: 'consum', type: 'json', maxSize: 5000 }, { name: 'aplicat', type: 'json', maxSize: 20000 }, ...timp,
    ],
    indexes: ['CREATE INDEX idx_ai_analize_comanda ON ai_analize (comanda, created)', 'CREATE INDEX idx_ai_analize_created ON ai_analize (created)'],
  }));
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
