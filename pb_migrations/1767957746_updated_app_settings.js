/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  // add field
  collection.fields.addAt(5, new Field({
    "hidden": false,
    "id": "select916186008",
    "maxSelect": 1,
    "name": "nas_protocol",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "http",
      "https",
      "smb",
      "ftp"
    ]
  }))

  // add field
  collection.fields.addAt(6, new Field({
    "hidden": false,
    "id": "number3634532116",
    "max": null,
    "min": null,
    "name": "nas_port",
    "onlyInt": false,
    "presentable": false,
    "required": false,
    "system": false,
    "type": "number"
  }))

  // add field
  collection.fields.addAt(7, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "text2257942999",
    "max": 0,
    "min": 0,
    "name": "nas_domain",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  // remove field
  collection.fields.removeById("select916186008")

  // remove field
  collection.fields.removeById("number3634532116")

  // remove field
  collection.fields.removeById("text2257942999")

  return app.save(collection)
})
