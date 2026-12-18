/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2883008765")

  // add field
  collection.fields.addAt(6, new Field({
    "cascadeDelete": false,
    "collectionId": "pbc_2652538686",
    "hidden": false,
    "id": "relation3134350097",
    "maxSelect": 1,
    "minSelect": 0,
    "name": "tag_id",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "relation"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2883008765")

  // remove field
  collection.fields.removeById("relation3134350097")

  return app.save(collection)
})
