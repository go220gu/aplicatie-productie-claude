/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // add field
  collection.fields.addAt(9, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "text39099191",
    "max": 0,
    "min": 0,
    "name": "ibee_id",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(10, new Field({
    "hidden": false,
    "id": "bool3057607582",
    "name": "este_ferma",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "bool"
  }))

  // add field
  collection.fields.addAt(11, new Field({
    "hidden": false,
    "id": "number1848078726",
    "max": null,
    "min": null,
    "name": "curs_la_data_comenzii",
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
  collection.fields.removeById("text39099191")

  // remove field
  collection.fields.removeById("bool3057607582")

  // remove field
  collection.fields.removeById("number1848078726")

  return app.save(collection)
})
