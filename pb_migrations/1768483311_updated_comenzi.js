/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // add field
  collection.fields.addAt(29, new Field({
    "hidden": false,
    "id": "number1883697803",
    "max": null,
    "min": null,
    "name": "progres_manual",
    "onlyInt": false,
    "presentable": false,
    "required": false,
    "system": false,
    "type": "number"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // remove field
  collection.fields.removeById("number1883697803")

  return app.save(collection)
})
