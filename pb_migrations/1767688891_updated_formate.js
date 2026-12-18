/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_1748725895")

  // add field
  collection.fields.addAt(4, new Field({
    "hidden": false,
    "id": "number1038636904",
    "max": null,
    "min": 0,
    "name": "stoc",
    "onlyInt": false,
    "presentable": false,
    "required": false,
    "system": false,
    "type": "number"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_1748725895")

  // remove field
  collection.fields.removeById("number1038636904")

  return app.save(collection)
})
