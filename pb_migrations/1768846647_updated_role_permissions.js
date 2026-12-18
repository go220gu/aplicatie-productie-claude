/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_30747235")

  // update collection data
  unmarshal({
    "indexes": [
      "CREATE UNIQUE INDEX idx_role_id ON role_permissions (role_id)"
    ]
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_30747235")

  // update collection data
  unmarshal({
    "indexes": []
  }, collection)

  return app.save(collection)
})
