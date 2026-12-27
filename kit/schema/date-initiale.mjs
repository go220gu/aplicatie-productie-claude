// Datele fără de care o instalare nouă nu poate lucra. Nu conțin nimic specific unei firme.
import fs from 'node:fs';
const reguliNotificari = JSON.parse(fs.readFileSync(new URL('../../frontend/public/notification_rules_seed.json', import.meta.url)));
const stare = (slug, nume, culoare, ordine, is_system = true) => ({ slug, nume, culoare, ordine, is_system });
const v = 'view', e = 'edit';
const comune = { dashboard: v, lista_comenzi: v, calendar: v, pontaj: e };
export const DATE_INITIALE = {
  workflow_statuses: [
    stare('noua', 'Nouă', '#64748b', 10), stare('cotatie', 'Cotație', '#a855f7', 15), stare('in_lucru', 'În pregătire', '#3b82f6', 20),
    stare('in_productie', 'În producție', '#f97316', 30), stare('terminat', 'Gata de livrare', '#14b8a6', 40),
    stare('livrat_partial', 'Livrată parțial', '#eab308', 50), stare('livrat', 'Livrată', '#10b981', 60), stare('anulata', 'Anulată', '#ef4444', 90),
  ],
  workflow_priorities: [
    stare('normala', 'Normală', '#64748b', 10), stare('ridicata', 'Ridicată', '#f97316', 20), stare('urgenta', 'Urgentă', '#ef4444', 30),
  ],
  notification_rules: reguliNotificari,
  role_permissions: [
    { role_id: 'vanzari', permissions: { ...comune, cereri: e, oferte: e, lista_comenzi: e, fise_comanda: e, clienti: e, produse_standard: e, cotatii_rapide: e, meniu_contextual: e, coloana_aprov: v, livrari: e, costuri: v, transport: v } },
    { role_id: 'proiectare', permissions: { ...comune, cereri: v, fise_comanda: e, clienti: v, produse_standard: e, cotatii_rapide: v, magazie: v, meniu_contextual: e, coloana_aprov: v, mod_operator: v } },
    { role_id: 'dtp', permissions: { ...comune, cereri: v, fise_comanda: e, clienti: v, meniu_contextual: e, mod_operator: v } },
    { role_id: 'productie', permissions: { ...comune, cereri: v, oferte: v, lista_comenzi: e, fise_comanda: e, calendar: e, gantt: e, clienti: v, produse_standard: v, magazie: e, aprovizionare: e, mod_operator: e, mod_hala: e, meniu_contextual: e, coloana_aprov: e, livrari: e, costuri: e, transport: e, pontaj_admin: v } },
    { role_id: 'productie_hala', permissions: { ...comune, fise_comanda: v, mod_operator: e, mod_hala: e, livrari: e } },
    { role_id: 'aprovizionare', permissions: { ...comune, cereri: v, fise_comanda: v, magazie: e, aprovizionare: e, coloana_aprov: e, meniu_contextual: v, transport: v } },
    { role_id: 'operator', permissions: { ...comune, fise_comanda: v, mod_operator: e } },
  ].map(r => ({ ...r, role_name: r.role_id })),
  app_settings: [{ comenzi_defaults: {}, module: null, cota_tva: 21, curs_eur: 0, moneda_implicita: 'RON', configurat: false }],
};
