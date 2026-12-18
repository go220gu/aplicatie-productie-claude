/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // add field - ordinea id-urilor referințelor vizuale (comenzi_simulari) pentru PDF
  collection.fields.addAt(collection.fields.length, new Field({
    "hidden": false,
    "id": "jsonreferinteord",
    "maxSize": 0,
    "name": "referinte_ordine",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  collection.fields.removeById("jsonreferinteord")

  return app.save(collection)
})
