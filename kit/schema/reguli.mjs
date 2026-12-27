// Regulile de acces ale bazei de date. Principii:
//  - nimic nu este public: orice citire cere un cont al firmei;
//  - `null` = numai serverul aplicației;
//  - hala (operator / producție hală) nu modifică nomenclatoare și date comerciale;
//  - scrierile din fluxul comercial trec prin server, unde se verifică stările.
const rol = (...roluri) => `(${roluri.map(r => `@request.auth.roluri:each ?= "${r}"`).join(' || ')})`;
const CONT = '@request.auth.collectionName = "users" && @request.auth.dezactivat != true';
const ADMIN = `${CONT} && ${rol('admin')}`;
const BIROU = `${CONT} && ${rol('admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'aprovizionare')}`;
const COMERCIAL = `${CONT} && ${rol('admin', 'vanzari', 'productie')}`;
const STOC = `${CONT} && ${rol('admin', 'aprovizionare', 'productie')}`;
const al = camp => `${CONT} && ${camp} = @request.auth.id`;
const set = (citire, creare = citire, modificare = creare, stergere = modificare) =>
  ({ listRule: citire, viewRule: citire, createRule: creare, updateRule: modificare, deleteRule: stergere });
const SERVER = set(null);

const protejate = ['roluri', 'assigned_machines', 'login_name', 'verified', 'dezactivat', 'email', 'username']
  .map(c => `@request.body.${c}:isset = false`).join(' && ');

export const REGULI = {
  users: { ...set(CONT, ADMIN, `(${ADMIN}) || (${al('id')} && ${protejate})`, ADMIN), manageRule: ADMIN, authRule: 'dezactivat != true' },
  role_permissions: set(CONT, ADMIN),
  app_settings: set(CONT, ADMIN, CONT, null),
  notification_rules: set(CONT, ADMIN), status_notification_rules: set(CONT, ADMIN),
  workflow_statuses: set(CONT, ADMIN), workflow_priorities: set(CONT, ADMIN),
  global_tags: set(CONT, BIROU, BIROU, ADMIN), configuratii_productie: set(CONT, BIROU),
  procese_definitii: set(CONT, ADMIN), agenti_vanzari: set(CONT, ADMIN),

  comenzi: set(CONT, BIROU, CONT, COMERCIAL),
  clienti: set(CONT, BIROU, BIROU, COMERCIAL),
  comenzi_iteme: set(CONT, BIROU), comenzi_materiale: set(CONT, BIROU),
  comenzi_simulari: set(CONT, CONT, BIROU, BIROU), sarcini_productie: set(CONT),
  comentarii: set(CONT, al('user_id'), `(${ADMIN}) || (${al('user_id')})`, ADMIN),
  estimari: set(BIROU), estimari_articole: set(BIROU),
  necesar_materiale: set(CONT, BIROU), consum_materiale: set(CONT, BIROU),

  materiale: set(CONT, STOC), formate: set(CONT, STOC), categorii_materiale: set(CONT, STOC),
  furnizori: set(CONT, BIROU), stoc_miscari: set(CONT, STOC, null, null),
  material_stock_alerts: set(CONT, STOC),

  notificari: set(al('user_id'), CONT, al('user_id'), al('user_id')),
  calendar_entries: set(CONT), operator_chat: set(CONT, al('user_id'), al('user_id'), `(${ADMIN}) || (${al('user_id')})`),
  operator_chat_read: set(al('user_id')), operator_completari: set(CONT),
  personal_tasks: set(CONT, CONT, `(${ADMIN}) || (${al('user')})`), personal_task_typologies: set(al('user')),
  personal_task_files: set(CONT), personal_task_chat: set(CONT, al('user_id'), al('user_id')),
  push_subscriptions: set(al('user_id')), work_sessions: set(CONT, al('user'), al('user'), ADMIN),
  setari_generale: set(CONT, ADMIN),

  departments: set(CONT, ADMIN), department_members: set(CONT, ADMIN), department_schedules: set(CONT, ADMIN),
  pontaj_overtime_rules: set(CONT, ADMIN), pontaj_alerts: set(ADMIN),
  pontaj_entries: set(`(${BIROU}) || (${al('user')})`, null, ADMIN, ADMIN),

  transport_vehicles: set(CONT, BIROU), transport_address_library: set(CONT, BIROU), transport_program_entries: set(CONT, BIROU),

  cereri: { ...SERVER, listRule: BIROU, viewRule: BIROU },
  cereri_departamente: { ...SERVER, listRule: BIROU, viewRule: BIROU },
  cereri_mesaje: { ...SERVER, listRule: BIROU, viewRule: BIROU },
  oferte: { ...SERVER, listRule: COMERCIAL, viewRule: COMERCIAL },
  comenzi_articole: { ...SERVER, listRule: CONT, viewRule: CONT },
  bt_versiuni: { ...SERVER, listRule: CONT, viewRule: CONT },
  livrari: { ...SERVER, listRule: CONT, viewRule: CONT },
  consumuri: { ...SERVER, listRule: BIROU, viewRule: BIROU },
  costuri_comanda: { ...SERVER, listRule: COMERCIAL, viewRule: COMERCIAL },
  delegari: { ...SERVER, listRule: CONT, viewRule: CONT },
  fisiere_comanda: set(CONT, al('autor'), null, `(${ADMIN}) || (${al('autor')})`),
  jurnal: { ...SERVER, listRule: BIROU, viewRule: BIROU },
};
// Colecțiile modulelor care vin deja cu reguli proprii, mai stricte.
export const REGULI_PROPRII = ['produse_standard', 'oferte_standard', 'workflow_issues', 'workflow_issue_commits', 'workflow_images',
  'procurement_invoices', 'notification_center_config', 'notification_devices', 'notification_outbox', 'operator_reports', 'site_surveys', 'site_survey_items'];
