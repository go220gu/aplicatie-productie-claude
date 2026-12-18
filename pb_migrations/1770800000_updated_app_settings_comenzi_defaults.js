/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  collection.fields.addAt(9, new Field({
    "hidden": false,
    "id": "jsoncomenzidefaults01",
    "maxSize": 0,
    "name": "comenzi_defaults",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  collection.fields.removeById("jsoncomenzidefaults01")

  return app.save(collection)
})
