/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // remove field
  collection.fields.removeById("date3074913522")

  // add field
  collection.fields.addAt(11, new Field({
    "hidden": false,
    "id": "date1429153814",
    "max": "",
    "min": "",
    "name": "termen_limita",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "date"
  }))

  // add field
  collection.fields.addAt(12, new Field({
    "convertURLs": false,
    "hidden": false,
    "id": "editor2275168725",
    "maxSize": 0,
    "name": "descriere",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "editor"
  }))

  // add field
  collection.fields.addAt(13, new Field({
    "hidden": false,
    "id": "json1856774288",
    "maxSize": 0,
    "name": "elemente_oferta",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

  // add field
  collection.fields.addAt(14, new Field({
    "hidden": false,
    "id": "bool2714357454",
    "name": "livrare_curier",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "bool"
  }))

  // add field
  collection.fields.addAt(15, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "text2720324655",
    "max": 0,
    "min": 0,
    "name": "info_livrare",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(16, new Field({
    "hidden": false,
    "id": "bool1196085159",
    "name": "montaj",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "bool"
  }))

  // add field
  collection.fields.addAt(17, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "text2325188849",
    "max": 0,
    "min": 0,
    "name": "info_montaj",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(18, new Field({
    "hidden": false,
    "id": "json2604559966",
    "maxSize": 0,
    "name": "tags_utilaje",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

  // add field
  collection.fields.addAt(19, new Field({
    "hidden": false,
    "id": "json1845760715",
    "maxSize": 0,
    "name": "tags_persoane",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "json"
  }))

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
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // add field
  collection.fields.addAt(6, new Field({
    "hidden": false,
    "id": "date3074913522",
    "max": "",
    "min": "",
    "name": "deadline",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "date"
  }))

  // remove field
  collection.fields.removeById("date1429153814")

  // remove field
  collection.fields.removeById("editor2275168725")

  // remove field
  collection.fields.removeById("json1856774288")

  // remove field
  collection.fields.removeById("bool2714357454")

  // remove field
  collection.fields.removeById("text2720324655")

  // remove field
  collection.fields.removeById("bool1196085159")

  // remove field
  collection.fields.removeById("text2325188849")

  // remove field
  collection.fields.removeById("json2604559966")

  // remove field
  collection.fields.removeById("json1845760715")

  // update field
  collection.fields.addAt(8, new Field({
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
      "urgent"
    ]
  }))

  return app.save(collection)
})
