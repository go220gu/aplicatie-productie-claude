/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_calendar_entries");

  collection.fields.addAt(9, new Field({
    "hidden": false,
    "id": "cal_entry_done",
    "name": "done",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "bool"
  }));

  return app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_calendar_entries");
  collection.fields.removeById("cal_entry_done");
  return app.save(collection);
});
