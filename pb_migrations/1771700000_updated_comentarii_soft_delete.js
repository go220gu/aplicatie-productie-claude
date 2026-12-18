/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_1547858599")

  collection.fields.addAt(5, new Field({
    "hidden": false,
    "id": "bool_comentariu_sters",
    "name": "sters",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "bool"
  }))

  collection.fields.addAt(6, new Field({
    "cascadeDelete": false,
    "collectionId": "_pb_users_auth_",
    "hidden": false,
    "id": "relation_comentariu_sters_de",
    "maxSelect": 1,
    "minSelect": 0,
    "name": "sters_de",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "relation"
  }))

  collection.fields.addAt(7, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "text_comentariu_sters_la",
    "max": 0,
    "min": 0,
    "name": "sters_la",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_1547858599")
  collection.fields.removeById("bool_comentariu_sters")
  collection.fields.removeById("relation_comentariu_sters_de")
  collection.fields.removeById("text_comentariu_sters_la")
  return app.save(collection)
})
