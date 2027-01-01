export const ADMIN_GROUPS = [
  { id: 'oameni', label: 'Utilizatori și acces', description: 'Conturi, roluri, agenți și ce vede fiecare.', icon: 'users' },
  { id: 'productie', label: 'Departamente și producție', description: 'Departamente, operatori, etichete, servicii și statusuri.', icon: 'machines' },
  { id: 'pontaj', label: 'Pontaj', description: 'Rapoarte de timp, echipe și program.', icon: 'clock' },
  { id: 'notificari', label: 'Notificări', description: 'Ce se anunță, cui și cum.', icon: 'bell' },
  { id: 'ai', label: 'Cotații AI', description: 'Asistentul pentru cotații.', icon: 'sparkles' },
  { id: 'firma', label: 'Firma și aplicația', description: 'Datele firmei, funcțiile și aspectul.', icon: 'settings' },
  { id: 'server', label: 'Server și copii', description: 'Unde rulează aplicația, unde stau datele și starea lor.', icon: 'health' },
] as const;

/** `label` apare pe card și în căutare, `tab` în bara zonei. */
export const ADMIN_PAGES = [
  { path: '/admin/users', label: 'Conturi', tab: 'Conturi', description: 'Adaugă colegi, schimbă parole, roluri și pagina de start.', group: 'oameni', access: 'admin', icon: 'users' },
  { path: '/admin/drepturi', label: 'Drepturi pe rol', tab: 'Drepturi pe rol', description: 'Ce pagini vede și ce poate modifica fiecare rol.', group: 'oameni', access: 'admin', icon: 'security' },
  { path: '/admin/setari-roluri', label: 'Setări pe tip de utilizator', tab: 'Setări personale', description: 'Ce setări își poate schimba singur fiecare rol, de pe Acasă.', group: 'oameni', access: 'admin', icon: 'sliders' },
  { path: '/admin/agenti', label: 'Agenți', tab: 'Agenți', description: 'Agenții care se aleg la clienți, cereri și comenzi.', group: 'oameni', access: 'admin', icon: 'users' },
  { path: '/admin/acces', label: 'Semnalări și relevee', tab: 'Semnalări și relevee', description: 'Cine vede semnalările din hală și arhiva de relevee.', group: 'oameni', access: 'admin', icon: 'security' },
  { path: '/admin/securitate', label: 'Securitate și autentificare', tab: 'Securitate', description: 'Contul de e-mail al firmei, parole și verificarea în doi pași.', group: 'oameni', access: 'admin', icon: 'security' },
  { path: '/admin/team-machines', label: 'Departamente și operatori', tab: 'Departamente și operatori', description: 'Departamente, persoane, conturile operatorilor și toate etichetele.', group: 'productie', access: 'admin', icon: 'machines' },
  { path: '/admin/procese', label: 'Configurare servicii', tab: 'Servicii', description: 'Servicii și procese tehnologice, unități de măsură și prețuri.', group: 'productie', access: 'admin', icon: 'tools' },
  { path: '/admin/presets', label: 'Workflows', tab: 'Workflows', description: 'Seturi de departamente și persoane, gata de aplicat pe comenzi.', group: 'productie', access: 'admin', icon: 'sliders' },
  { path: '/admin/status', label: 'Statusuri și flux', tab: 'Statusuri', description: 'Denumirile, culorile și ordinea lor pe comenzi.', group: 'productie', access: 'admin', icon: 'workflow' },
  { path: '/admin/comanda-noua', label: 'Comandă nouă', tab: 'Comandă nouă', description: 'Ce se completează singur când se deschide o comandă.', group: 'productie', access: 'admin', icon: 'tools' },
  { path: '/admin/pontaj', label: 'Rapoarte pontaj', tab: 'Rapoarte', description: 'Ore lucrate, intrări, ieșiri și ore suplimentare.', group: 'pontaj', access: 'reports', icon: 'clock' },
  { path: '/admin/departments', label: 'Echipe și program', tab: 'Echipe și program', description: 'Membrii echipelor, programul de lucru și orele suplimentare.', group: 'pontaj', access: 'reports', icon: 'users' },
  { path: '/admin/notificari', label: 'Reguli de notificare', tab: 'Reguli', description: 'Ce anunță aplicația, în ce ore, pe ce dispozitive.', group: 'notificari', access: 'admin', icon: 'bell' },
  { path: '/admin/alerte', label: 'Alerte de la operatori', tab: 'Alerte de la operatori', description: 'Cine confirmă problemele raportate de operatori.', group: 'notificari', access: 'admin', icon: 'bell' },
  { path: '/admin/cotatii-rapide', label: 'Cotații AI', tab: 'Configurare', description: 'Claude, ChatGPT și AI-ul local, limita lunară, consumul și proba modelelor.', group: 'ai', access: 'admin', icon: 'sparkles' },
  { path: '/admin/module', label: 'Firma și modulele', tab: 'Firma și modulele', description: 'Sigla, datele de pe oferte, TVA, curs și ce apare în meniu.', group: 'firma', access: 'admin', icon: 'settings' },
  { path: '/admin/features', label: 'Funcții și automatizări', tab: 'Funcții', description: 'Pornește sau oprește funcțiile pentru toată firma.', group: 'firma', access: 'admin', icon: 'sliders' },
  { path: '/admin/customization', label: 'Aspect și meniu', tab: 'Aspect și meniu', description: 'Fonturi, culori, meniu și scurtături de tastatură.', group: 'firma', access: 'personal', icon: 'palette' },
  { path: '/admin/emailuri', label: 'Personalizare e-mailuri', tab: 'E-mailuri', description: 'Textele și aspectul e-mailurilor trimise de aplicație.', group: 'firma', access: 'admin', icon: 'mail' },
  { path: '/admin/initializare', label: 'Inițializare', tab: 'Inițializare', description: 'Reia pașii de la prima pornire, fără să pierzi date.', group: 'firma', access: 'admin', icon: 'sliders' },
  { path: '/admin/instalare', label: 'Instalare și copii', tab: 'Instalare și copii', description: 'Copii de siguranță, adresele pentru colegi, actualizări și licență.', group: 'server', access: 'admin', icon: 'health' },
  { path: '/admin/gazduire', label: 'Găzduire și stocare', tab: 'Găzduire și stocare', description: 'NAS sau cloud, dosarele comenzilor și accesul din afara firmei.', group: 'server', access: 'admin', icon: 'settings' },
  { path: '/admin/settings', label: 'Dosare de lucru', tab: 'Dosare de lucru', description: 'Dosarele deschise de butonul Browse la tăiere și print.', group: 'server', access: 'admin', icon: 'settings' },
  { path: '/admin/sanatate', label: 'Sănătatea aplicației', tab: 'Sănătate', description: 'Conexiuni, erori recente și viteză.', group: 'server', access: 'admin', icon: 'health' },
] as const;

/** Use the existing navigation permissions; individual pages keep their own guards. */
export function accessibleAdminPages(admin: boolean, can: (zone: string) => string) {
  const full = admin && can('zona_admin') !== 'none';
  return ADMIN_PAGES.filter(page => page.access === 'personal' || (page.access === 'reports' ? full || can('pontaj_admin') !== 'none' : full));
}
