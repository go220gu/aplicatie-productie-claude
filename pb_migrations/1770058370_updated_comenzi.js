/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // add field - transe_livrare (JSON pentru livrari in transe)
  collection.fields.addAt(30, new Field({
    "hidden": false,
    "id": "json3847629101",
    "maxSize": 0,
    "name": "transe_livrare",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // remove field
  collection.fields.removeById("json3847629101")

  return app.save(collection)
})
