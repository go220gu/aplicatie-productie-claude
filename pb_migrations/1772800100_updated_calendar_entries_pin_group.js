/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_calendar_entries");

  collection.fields.addAt(7, new Field({
    "hidden": false,
    "id": "cal_entry_pinned",
    "name": "pinned",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "bool"
  }));

  collection.fields.addAt(8, new Field({
    "autogeneratePattern": "",
    "hidden": false,
    "id": "cal_entry_group_id",
    "max": 64,
    "min": 0,
    "name": "group_id",
    "pattern": "",
    "presentable": false,
    "primaryKey": false,
    "required": false,
    "system": false,
    "type": "text"
  }));

  return app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_calendar_entries");
  collection.fields.removeById("cal_entry_pinned");
  collection.fields.removeById("cal_entry_group_id");
  return app.save(collection);
});
