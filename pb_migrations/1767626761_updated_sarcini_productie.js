/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_3006410181")

  // remove field
  collection.fields.removeById("select807216051")

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_3006410181")

  // add field
  collection.fields.addAt(3, new Field({
    "hidden": false,
    "id": "select807216051",
    "maxSelect": 1,
    "name": "utilaj",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "indoor",
      "flat",
      "zund",
      "multicam"
    ]
  }))

  return app.save(collection)
})
