/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_2652538686")

  // update collection data
  unmarshal({
    "indexes": [
      "CREATE UNIQUE INDEX idx_unique_name ON global_tags (nume)"
    ]
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_2652538686")

  // update collection data
  unmarshal({
    "indexes": []
  }, collection)

  return app.save(collection)
})
