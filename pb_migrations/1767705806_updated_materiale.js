/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_199771516")

  // add field
  collection.fields.addAt(7, new Field({
    "cascadeDelete": false,
    "collectionId": "pbc_1748725895",
    "hidden": false,
    "id": "relation3260559536",
    "maxSelect": 999,
    "minSelect": 0,
    "name": "formate_suportate",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "relation"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_199771516")

  // remove field
  collection.fields.removeById("relation3260559536")

  return app.save(collection)
})
