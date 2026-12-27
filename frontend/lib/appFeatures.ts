/** Global optional capabilities. Data integrity and permissions are never flags. */
export const APP_FEATURES = [
  { id: 'guidedTutorials', group: 'Comenzi și echipă', label: 'Tutoriale interactive', description: 'Ghiduri vizuale pentru calendar, comenzi, aprovizionare, materiale comandate, magazie și modul operator, reluabile din ?, cu invitație la prima accesare și parcurgere memorată separat per ghid și utilizator.' },
  { id: 'uiTypography', group: 'Comenzi și echipă', label: 'Aspectul personalizat al textelor', description: 'Dimensiuni, culori și grosimi de font definite pentru firmă sau individual din Personalizare. Oprirea păstrează setările și revine la stilurile aplicației.' },
  { id: 'progressMilestones', group: 'Comunicare și producție', label: 'Repere de progres pe departament', description: 'Bare comune cu repere configurabile și marcarea etapelor care nu se aplică, în operator și calendar.' },
  { id: 'calendarZoom', group: 'Calendar', label: 'Zoom pentru calendar', description: 'Slider pentru micșorarea sau mărirea grilei, cu preferință memorată per utilizator în browser.' },
  { id: 'ordersCollapsibleFilters', group: 'Comenzi și echipă', label: 'Ascunderea filtrelor din comenzi', description: 'Buton pentru strângerea vederilor, căutării și filtrelor în lista de comenzi, inclusiv sub calendar.' },
  { id: 'calendarOrdersSplit', group: 'Calendar', label: 'Lista de comenzi sub calendar', description: 'Panou redimensionabil cu lista de comenzi și programare prin drag & drop.' },
  { id: 'workspaceTools', group: 'Comenzi și echipă', label: 'Instrumente la îndemână', description: 'Acces la generatorul de cutii și etichete din calendar și comenzi.' },
  { id: 'teamActivity', group: 'Comenzi și echipă', label: 'Activitatea colegilor', description: 'Panoul cu activitatea și sarcinile colegilor.' },
  { id: 'dashboardAttention', group: 'Comenzi și echipă', label: 'Indicatori de atenție în dashboard', description: 'Rezumatul comenzilor care necesită atenție.' },
  { id: 'orderArticlePreview', group: 'Comenzi și echipă', label: 'Previzualizare articole cu Ctrl', description: 'Articolele și descrierile suplimentare la trecerea peste o comandă.' },
  { id: 'searchQuickActions', group: 'Comenzi și echipă', label: 'Editare rapidă din căutarea universală', description: 'Meniul deschis cu săgeata stânga; căutarea și deschiderea rezultatelor rămân disponibile.' },
  { id: 'workflowIssues', group: 'Comunicare și producție', label: 'Probleme și blocaje', description: 'Raportare, rezolvare, sincronizare și colorarea comenzilor cu probleme.' },
  { id: 'issueReviewOverlay', group: 'Comunicare și producție', label: 'Overlay obligatoriu pentru probleme noi', description: 'Solicită verificarea problemelor noi. Oprirea nu le marchează ca citite.', requires: ['workflowIssues'] },
  { id: 'operationDependencies', group: 'Comunicare și producție', label: 'Workflow vizual și dependențe', description: 'Schemă cu departamente, ramuri paralele, șabloane și avertizare la pornirea anticipată. Programarea este explicită.' },
  { id: 'productionReadiness', group: 'Comunicare și producție', label: 'Verificarea pregătirii pentru producție', description: 'Confirmările pentru fișiere, detalii tehnice și materiale, inclusiv indicatorii din calendare.' },
  { id: 'productionRevisions', group: 'Comunicare și producție', label: 'Notificarea modificărilor de producție', description: 'Urmărirea modificărilor, notificările și confirmările de primire. Coada netrimisă se păstrează.', requires: ['productionReadiness'] },
  { id: 'procurementReceipts', group: 'Aprovizionare și stoc', label: 'Recepții parțiale', description: 'Cantități comandate, primite, restante și istoricul recepțiilor.' },
  { id: 'stockReservations', group: 'Aprovizionare și stoc', label: 'Rezervări de materiale', description: 'Rezervare, eliberare și afișarea stocului rezervat/disponibil. Rezervările existente continuă să protejeze stocul.' },
  { id: 'materialAvailability', group: 'Aprovizionare și stoc', label: 'Situația materialelor în calendar', description: 'Indicator informativ bazat pe necesar, recepții și rezervări validate, inclusiv în pregătirea producției.', requires: ['productionReadiness', 'stockReservations'] },
  { id: 'receiptStockTransfers', group: 'Aprovizionare și stoc', label: 'Transferul recepțiilor în magazie', description: 'Transfer și retragere de stoc din recepții. Oprirea nu anulează mișcările salvate.', requires: ['procurementReceipts'] },
  { id: 'calendarMachineBar', group: 'Calendar', label: 'Bara și ferestrele de departamente', description: 'Afișarea departamentelor în calendarul principal. Programul și modul operator rămân păstrate.' },
  { id: 'calendarOperationEditing', group: 'Calendar', label: 'Controlul operațiilor din calendar', description: 'Editarea progresului, gata/redeschide și problemă din calendare.' },
  { id: 'calendarDetach', group: 'Calendar', label: 'Calendar în ferestre separate', description: 'Deschiderea săptămânilor în ferestre independente.' },
  { id: 'folderBrowser', group: 'Fișiere', label: 'Browse pentru foldere', description: 'Selectarea folderelor din aplicație. Căile pot fi completate în continuare manual.' },
  { id: 'explorerIntegration', group: 'Fișiere', label: 'Deschidere în Windows Explorer', description: 'Butoanele Explorer de lângă căile de fișiere. Nu dezinstalează extensia locală.' },
] as const;
export type AppFeatureId = typeof APP_FEATURES[number]['id'];
export type AppFeatureFlags = Record<AppFeatureId, boolean>;
export type AppFeatureSnapshot = { flags: AppFeatureFlags; revision: number; updatedAt?: string; updatedBy?: string; canManage: boolean };
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
export function normalizeAppFeatures(value?: unknown): AppFeatureFlags {
  const flags = object(value);
  return Object.fromEntries(APP_FEATURES.map(item => [item.id, flags[item.id] !== false])) as AppFeatureFlags;
}
export function appFeatureEnabled(flags: AppFeatureFlags, id: AppFeatureId): boolean {
  const feature = APP_FEATURES.find(item => item.id === id)!;
  return flags[id] && (!('requires' in feature) || feature.requires.every(parent => appFeatureEnabled(flags, parent)));
}
export const APP_FEATURES_EVENT = 'app-features-updated';
