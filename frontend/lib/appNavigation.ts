export const HOME_ROUTES = ['/', '/comenzi', '/calendar', '/magazie', '/clienti', '/operator', '/hala', '/pontaj'];
export function userHomePage(value: unknown) { return typeof value === 'string' && HOME_ROUTES.includes(value) ? value : '/comenzi'; }
