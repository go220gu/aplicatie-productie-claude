/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_71546984")

  // update collection data
  unmarshal({
    "indexes": [
      "CREATE UNIQUE INDEX idx_priority_slug_unique ON workflow_priorities (slug)"
    ]
  }, collection)

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_71546984")

  // update collection data
  unmarshal({
    "indexes": []
  }, collection)

  return app.save(collection)
})
