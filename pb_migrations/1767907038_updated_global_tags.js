/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2652538686")

  // add field
  collection.fields.addAt(4, new Field({
    "hidden": false,
    "id": "bool356660582",
    "name": "activ",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "bool"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2652538686")

  // remove field
  collection.fields.removeById("bool356660582")

  return app.save(collection)
})
