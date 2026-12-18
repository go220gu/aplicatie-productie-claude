/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // add field
  collection.fields.addAt(26, new Field({
    "cascadeDelete": false,
    "collectionId": "pbc_2883008765",
    "hidden": false,
    "id": "relation4253273310",
    "maxSelect": 1,
    "minSelect": 0,
    "name": "agent_vanzari_ref",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "relation"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2171490564")

  // remove field
  collection.fields.removeById("relation4253273310")

  return app.save(collection)
})
