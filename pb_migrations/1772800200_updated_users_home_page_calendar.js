/// <reference path="../pb_data/types.d.ts" />
/**
 * Asigură că home_page acceptă ruta /calendar.
 * - dacă e text: nimic de făcut
 * - dacă e select: adaugă /calendar în values (dacă lipsește)
 */
migrate((app) => {
  const collection = app.findCollectionByNameOrId("_pb_users_auth_");
  const field = collection.fields.getByName("home_page");
  if (!field) return;

  if (field.type === "select") {
    const values = Array.isArray(field.values) ? [...field.values] : [];
    const needed = ["", "/", "/comenzi", "/calendar", "/productie", "/magazie", "/clienti", "/operator", "/hala", "/pontaj"];
    let changed = false;
    for (const v of needed) {
      if (!values.includes(v)) {
        values.push(v);
        changed = true;
      }
    }
    if (changed) {
      field.values = values;
      return app.save(collection);
    }
  }

  return;
}, (app) => {
  // no-op down: nu scoatem valori din select
});
