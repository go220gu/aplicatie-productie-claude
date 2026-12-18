/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_492828954")

  // update collection data
  unmarshal({
    "createRule": "@request.auth.id != \"\"",
    "deleteRule": "@request.auth.id != \"\"",
    "updateRule": "@request.auth.id != \"\""
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_492828954")

  // update collection data
  unmarshal({
    "createRule": "@request.auth.roluri ?~ \"admin\"",
    "deleteRule": "@request.auth.roluri ?~ \"admin\"",
    "updateRule": "@request.auth.roluri ?~ \"admin\""
  }, collection)

  return app.save(collection)
})
