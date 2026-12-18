/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // update field
  collection.fields.addAt(7, new Field({
    "hidden": false,
    "id": "select1892124462",
    "maxSelect": 1,
    "name": "prioritate",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "normala",
      "urgenta",
      "critica"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // update field
  collection.fields.addAt(7, new Field({
    "hidden": false,
    "id": "select1892124462",
    "maxSelect": 1,
    "name": "prioritate",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "normal",
      "urgent",
      "foarte urgent"
    ]
  }))

  return app.save(collection)
})
