export const ADMIN_GROUPS = [
  { id: 'team', label: 'Echipă și producție', description: 'Oameni, responsabilități și modul de lucru.' },
  { id: 'app', label: 'Aplicație și automatizări', description: 'Aspect, funcții și comunicare.' },
  { id: 'business', label: 'Configurarea firmei', description: 'Datele și regulile comune ale firmei.' },
] as const;

export const ADMIN_PAGES = [
  { path: '/admin/initializare', label: 'Inițializare', description: 'Reia pașii de la prima pornire: limbă, firmă, numerotare, tipologii, stocare și acces.', group: 'business', access: 'admin', icon: 'sliders' },
  { path: '/admin/module', label: 'Firma și modulele', description: 'Datele de pe oferte, TVA, curs și ce apare în meniu.', group: 'business', access: 'admin', icon: 'settings' },
  { path: '/admin/instalare', label: 'Instalare și copii', description: 'Copii de siguranță, adrese pentru colegi, actualizări și licență.', group: 'app', access: 'admin', icon: 'health' },
  { path: '/admin/gazduire', label: 'Găzduire și stocare', description: 'NAS sau cloud, dosarele comenzilor și accesul din afara firmei.', group: 'app', access: 'admin', icon: 'settings' },
  { path: '/admin/users', label: 'Utilizatori și permisiuni', description: 'Conturi, roluri, acces și pagini de start.', group: 'team', access: 'admin', icon: 'users' },
  { path: '/admin/setari-roluri', label: 'Setări pe tip de utilizator', description: 'Ce setări de pe Acasă poate schimba fiecare tip de utilizator.', group: 'team', access: 'admin', icon: 'sliders' },
  { path: '/admin/team-machines', label: 'Echipă și departamente', description: 'Departamente, operatori și asocierile echipei.', group: 'team', access: 'admin', icon: 'machines' },
  { path: '/admin/pontaj', label: 'Rapoarte pontaj', description: 'Activitate, timpi înregistrați și rapoarte.', group: 'team', access: 'reports', icon: 'clock' },
  { path: '/admin/departments', label: 'Echipe și program', description: 'Departamente de personal și organizarea angajaților.', group: 'team', access: 'reports', icon: 'users' },
  { path: '/admin/agenti', label: 'Agenți', description: 'Agenții disponibili în formularele de comandă.', group: 'team', access: 'admin', icon: 'users' },
  { path: '/admin/customization', label: 'Personalizare', description: 'Fonturi, culori, meniuri și scurtături de tastatură.', group: 'app', access: 'personal', icon: 'palette' },
  { path: '/admin/emailuri', label: 'Personalizare e-mailuri', description: 'Logo, culori, texte și previzualizare pentru mesajele de cont.', group: 'app', access: 'admin', icon: 'mail' },
  { path: '/admin/securitate', label: 'Securitate și autentificare', description: 'Nume de utilizator, e-mail opțional, parole și trecerea la modul local.', group: 'app', access: 'admin', icon: 'security' },
  { path: '/admin/sanatate', label: 'Sănătatea aplicației', description: 'Conexiuni, erori recente, performanță și copii de siguranță.', group: 'app', access: 'admin', icon: 'health' },
  { path: '/admin/features', label: 'Funcții și automatizări', description: 'Activează sau dezactivează funcțiile pentru firmă.', group: 'app', access: 'admin', icon: 'settings' },
  { path: '/admin/notificari', label: 'Notificări', description: 'Reguli, destinatari, dispozitive și livrări.', group: 'app', access: 'admin', icon: 'bell' },
  { path: '/admin/cotatii-rapide', label: 'Cotații rapide · AI', description: 'Configurarea asistentului pentru estimări și cotații.', group: 'app', access: 'admin', icon: 'sparkles' },
  { path: '/admin/procese', label: 'Configurare servicii', description: 'Servicii și procese tehnologice, unități de măsură și prețuri.', group: 'business', access: 'admin', icon: 'tools' },
  { path: '/admin/presets', label: 'Workflows', description: 'Seturi de departamente și persoane, gata de aplicat pe comenzi.', group: 'business', access: 'admin', icon: 'sliders' },
  { path: '/admin/status', label: 'Statusuri și flux', description: 'Statusurile comenzilor și regulile de flux.', group: 'business', access: 'admin', icon: 'workflow' },
  { path: '/admin/settings', label: 'Setări generale', description: 'Identitatea firmei și setările comune.', group: 'business', access: 'admin', icon: 'settings' },
] as const;

/** Use the existing navigation permissions; individual pages keep their own guards. */
export function accessibleAdminPages(admin: boolean, can: (zone: string) => string) {
  const full = admin && can('zona_admin') !== 'none';
  return ADMIN_PAGES.filter(page => page.access === 'personal' || (page.access === 'reports' ? full || can('pontaj_admin') !== 'none' : full));
}
