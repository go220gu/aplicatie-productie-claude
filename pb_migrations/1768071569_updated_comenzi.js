/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // add field
  collection.fields.addAt(25, new Field({
    "cascadeDelete": false,
    "collectionId": "pbc_1828301028",
    "hidden": false,
    "id": "relation868986119",
    "maxSelect": 1,
    "minSelect": 0,
    "name": "client_ref",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "relation"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // remove field
  collection.fields.removeById("relation868986119")

  return app.save(collection)
})
