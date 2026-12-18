/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // remove field
  collection.fields.removeById("select2063623452")

  // remove field
  collection.fields.removeById("select1892124462")

  // add field
  collection.fields.addAt(23, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "text2063623452",
    "max": 0,
    "min": 0,
    "name": "status",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(24, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "text1892124462",
    "max": 0,
    "min": 0,
    "name": "prioritate",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // add field
  collection.fields.addAt(3, new Field({
    "hidden": false,
    "id": "select2063623452",
    "maxSelect": 1,
    "name": "status",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "ofertare",
      "in_lucru",
      "bun_de_tipar",
      "finalizat",
      "livrat",
      "anulata"
    ]
  }))

  // add field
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
      "foarte_urgenta"
    ]
  }))

  // remove field
  collection.fields.removeById("text2063623452")

  // remove field
  collection.fields.removeById("text1892124462")

  return app.save(collection)
})
