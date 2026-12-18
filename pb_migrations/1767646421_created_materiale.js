/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = new Collection({
    "createRule": "",
    "deleteRule": "",
    "fields": [
      {
        "autogeneratePattern": "[a-z0-9]{15}",
        "hidden": false,
        "id": "text3208210256",
        "max": 15,
        "min": 15,
        "name": "id",
        "pattern": "^[a-z0-9]+$",
        "presentable": false,
        "primaryKey": true,
        "required": true,
        "system": true,
        "type": "text"
      },
      {
        "autogeneratePattern": "",
        "hidden": false,
        "id": "text1158444458",
        "max": 0,
        "min": 0,
        "name": "nume",
        "pattern": "",
        "presentable": false,
        "primaryKey": false,
        "required": false,
        "system": false,
        "type": "text"
      },
      {
        "cascadeDelete": false,
        "collectionId": "pbc_2285050030",
        "hidden": false,
        "id": "relation3170232109",
        "maxSelect": 1,
        "minSelect": 0,
        "name": "categorie_id",
        "presentable": false,
        "required": false,
        "system": false,
        "type": "relation"
      },
      {
        "hidden": false,
        "id": "select1923769077",
        "maxSelect": 1,
        "name": "unitate_masura",
        "presentable": false,
        "required": false,
        "system": false,
        "type": "select",
        "values": [
          "mp",
          "ml",
          "buc",
          "set",
          "foi"
        ]
      },
      {
        "hidden": false,
        "id": "number649860040",
        "max": null,
        "min": null,
        "name": "pret_unitar",
        "onlyInt": false,
        "presentable": false,
        "required": false,
        "system": false,
        "type": "number"
      },
      {
        "hidden": false,
        "id": "select2953521965",
        "maxSelect": 1,
        "name": "moneda",
        "presentable": false,
        "required": false,
        "system": false,
        "type": "select",
        "values": [
          "EUR",
          "RON"
        ]
      },
      {
        "hidden": false,
        "id": "number1739083796",
        "max": null,
        "min": null,
        "name": "stoc_curent",
        "onlyInt": false,
        "presentable": false,
        "required": false,
        "system": false,
        "type": "number"
      },
      {
        "hidden": false,
        "id": "autodate2990389176",
        "name": "created",
        "onCreate": true,
        "onUpdate": false,
        "presentable": false,
        "system": false,
        "type": "autodate"
      },
      {
        "hidden": false,
        "id": "autodate3332085495",
        "name": "updated",
        "onCreate": true,
        "onUpdate": true,
        "presentable": false,
        "system": false,
        "type": "autodate"
      }
    ],
    "id": "pbc_199771516",
    "indexes": [],
    "listRule": "",
    "name": "materiale",
    "system": false,
    "type": "base",
    "updateRule": "",
    "viewRule": ""
  });

  return app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_199771516");

  return app.delete(collection);
})
