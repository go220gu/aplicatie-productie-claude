/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("_pb_users_auth_")

  // update collection data
  unmarshal({
    "createRule": "@request.auth.roluri ?~ \"admin\"",
    "deleteRule": "@request.auth.roluri ?~ \"admin\"",
    "listRule": "@request.auth.roluri ?~ \"admin\"",
    "updateRule": "@request.auth.roluri ?~ \"admin\" || id = @request.auth.id",
    "viewRule": "@request.auth.roluri ?~ \"admin\" || id = @request.auth.id"
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("_pb_users_auth_")

  // update collection data
  unmarshal({
    "createRule": "",
    "deleteRule": "",
    "listRule": "",
    "updateRule": "",
    "viewRule": ""
  }, collection)

  return app.save(collection)
})
