/// <reference path="../pb_data/types.d.ts" />
// 1.20.2: fișiere de până la 25 MB la Asistentul AI.
migrate((app) => {
  const c = app.findCollectionByNameOrId('ai_analize'); c.fields.getByName('fisiere').maxSize = 26214400; app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId('ai_analize'); c.fields.getByName('fisiere').maxSize = 15728640; app.save(c);
});
