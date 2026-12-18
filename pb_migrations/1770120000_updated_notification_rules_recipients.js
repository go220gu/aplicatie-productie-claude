/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("notification_rules");
  if (!collection) return;

  const field = collection.fields.getByName("recipients");
  if (!field || field.type !== "select") return;

  const values = field.values || [];
  const newValue = "persoane_comanda_cu_aprovizionare";
  if (!values.includes(newValue)) {
    values.push(newValue);
    field.values = values;
  }

  return app.save(collection);
}, (app) => {
  const collection = app.findCollectionByNameOrId("notification_rules");
  if (!collection) return;

  const field = collection.fields.getByName("recipients");
  if (!field || field.type !== "select" || !field.values) return;

  const newValue = "persoane_comanda_cu_aprovizionare";
  field.values = (field.values || []).filter((v) => v !== newValue);

  return app.save(collection);
});
