/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2652538686")

  // update field
  collection.fields.addAt(2, new Field({
    "hidden": false,
    "id": "select1216591948",
    "maxSelect": 1,
    "name": "tip",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "utilaj",
      "persoana",
      "comanda"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2652538686")

  // update field
  collection.fields.addAt(2, new Field({
    "hidden": false,
    "id": "select1216591948",
    "maxSelect": 1,
    "name": "tip",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "utilaj",
      "persoana"
    ]
  }))

  return app.save(collection)
})
