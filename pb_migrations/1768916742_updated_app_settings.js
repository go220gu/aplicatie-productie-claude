/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  // update collection data
  unmarshal({
    "deleteRule": "id != \"\"",
    "listRule": "id != \"\"",
    "updateRule": "id != \"\""
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  // update collection data
  unmarshal({
    "deleteRule": "@request.auth.roluri ?~ \"admin\"",
    "listRule": "@request.auth.roluri ?~ \"admin\"",
    "updateRule": "@request.auth.roluri ?~ \"admin\""
  }, collection)

  return app.save(collection)
})
