/** Paginile din care se alege pagina de start a unui cont. */
export const HOME_PAGE_OPTIONS = [
  { value: '', labelKey: 'home_option_default' }, { value: '/', labelKey: 'home_option_dashboard' }, { value: '/cereri', labelKey: 'home_option_cereri' }, { value: '/comenzi', labelKey: 'home_option_orders' },
  { value: '/aprovizionare', labelKey: 'home_option_aprovizionare' }, { value: '/logistica', labelKey: 'home_option_livrari' }, { value: '/montaje', labelKey: 'home_option_montaje' }, { value: '/campanii', labelKey: 'home_option_campanii' }, { value: '/calendar', labelKey: 'home_option_calendar' }, { value: '/magazie', labelKey: 'home_option_magazie' },
  { value: '/clienti', labelKey: 'home_option_clienti' }, { value: '/operator', labelKey: 'home_option_operator' }, { value: '/hala', labelKey: 'home_option_hala' }, { value: '/pontaj', labelKey: 'home_option_pontaj' },
] as const;
export const ROLURI = ['admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'productie_hala', 'aprovizionare', 'operator'] as const;
