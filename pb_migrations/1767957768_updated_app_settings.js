/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  // remove field
  collection.fields.removeById("text404699748")

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  // add field
  collection.fields.addAt(4, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "text404699748",
    "max": 0,
    "min": 0,
    "name": "public_url",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  return app.save(collection)
})
