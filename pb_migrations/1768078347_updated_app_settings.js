/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  // update collection data
  unmarshal({
    "viewRule": "id != \"\""
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_3126690926")

  // update collection data
  unmarshal({
    "viewRule": "@request.auth.roluri ?~ \"admin\""
  }, collection)

  return app.save(collection)
})
