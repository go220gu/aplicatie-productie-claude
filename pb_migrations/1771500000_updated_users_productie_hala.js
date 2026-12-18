/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("_pb_users_auth_")

  collection.fields.addAt(9, new Field({
    "hidden": false,
    "id": "select3873951101",
    "maxSelect": 8,
    "name": "roluri",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "vanzari",
      "proiectare",
      "aprovizionare",
      "operator",
      "admin",
      "dtp",
      "productie",
      "productie_hala"
    ]
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("_pb_users_auth_")

  collection.fields.addAt(9, new Field({
    "hidden": false,
    "id": "select3873951101",
    "maxSelect": 7,
    "name": "roluri",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "select",
    "values": [
      "vanzari",
      "proiectare",
      "aprovizionare",
      "operator",
      "admin",
      "dtp",
      "productie"
    ]
  }))

  return app.save(collection)
})
