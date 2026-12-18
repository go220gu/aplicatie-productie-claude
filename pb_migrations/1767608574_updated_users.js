/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("_pb_users_auth_")

  // add field
  collection.fields.addAt(8, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "text3429289373",
    "max": 0,
    "min": 0,
    "name": "nume_complet",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }))

  // add field
  collection.fields.addAt(9, new Field({
    "hidden": false,
    "id": "select3873951101",
    "maxSelect": 5,
    "name": "roluri",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "vanzari",
      "proiectare",
      "aprovizionare",
      "productie_manager",
      "operator",
      "admin"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("_pb_users_auth_")

  // remove field
  collection.fields.removeById("text3429289373")

  // remove field
  collection.fields.removeById("select3873951101")

  return app.save(collection)
})
