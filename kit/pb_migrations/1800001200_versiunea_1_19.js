/// <reference path="../pb_data/types.d.ts" />
// 1.19: probele modelelor AI pe devizele firmei. Se citesc numai prin serverul aplicației, de administrator.
migrate((app) => {
  const inchis = { type: 'base', listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null };
  app.save(new Collection({
    ...inchis, name: 'ai_probe', fields: [
      { name: 'autor_nume', type: 'text', max: 200 }, { name: 'stare', type: 'text', max: 20, required: true }, { name: 'eroare', type: 'text', max: 1000 }, { name: 'lucrari', type: 'json', maxSize: 20000 }, { name: 'modele', type: 'json', maxSize: 5000 }, { name: 'rezultate', type: 'json', maxSize: 1000000 }, { name: 'estimat', type: 'number' }, { name: 'cost', type: 'number' },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false }, { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
    ], indexes: ['CREATE INDEX idx_ai_probe_created ON ai_probe (created)'],
  }));
}, (app) => { throw new Error('Pentru revenire folosește copia de siguranță făcută înainte de actualizare.'); });
