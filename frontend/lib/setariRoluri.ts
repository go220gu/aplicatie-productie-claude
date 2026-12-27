/** Setările pe care administratorul le poate lăsa la îndemâna fiecărui tip de utilizator. Aceeași listă implicită este în kit/pb_hooks/ajutor.js, unde se verifică dreptul. */
export const SETARI = [
  { id: 'aspect', nume: 'Aspect: fonturi, culori și dimensiuni', scurt: 'Aspect', descriere: 'Fontul, mărimea și culorile textelor, numai pentru contul lui.', href: '/admin/customization#aspect' },
  { id: 'meniu', nume: 'Meniu și scurtături', scurt: 'Meniu', descriere: 'Ordinea și mărimea meniului, ce se vede în el și tastele rapide, numai pentru contul lui.', href: '/admin/customization#meniu' },
  { id: 'servicii', nume: 'Configurare servicii', scurt: 'Servicii', descriere: 'Serviciile și procesele tehnologice, unitățile de măsură și tarifele firmei.', href: '/admin/procese' },
  { id: 'workflows', nume: 'Workflows', scurt: 'Workflows', descriere: 'Seturi pregătite de departamente și persoane, aplicate dintr-o alegere pe comandă.', href: '/admin/presets' },
  { id: 'statusuri', nume: 'Statusuri și flux', scurt: 'Statusuri', descriere: 'Denumirile, culorile și ordinea statusurilor și a priorităților.', href: '/admin/status' },
  { id: 'tipologii', nume: 'Tipologiile cererilor', scurt: 'Tipologii', descriere: 'Lista din care se alege tipul lucrării la o cerere.', href: '' },
] as const;
export type IdSetare = typeof SETARI[number]['id'];
export const ROLURI_SETARI = [['vanzari', 'Vânzări'], ['proiectare', 'Proiectare'], ['dtp', 'DTP'], ['productie', 'Director producție'], ['aprovizionare', 'Aprovizionare'], ['operator', 'Operator'], ['productie_hala', 'Producție hală']] as const;
const HALA = ['operator', 'productie_hala'];
export const setariImplicite = (rol: string): IdSetare[] => HALA.includes(rol) ? ['aspect'] : SETARI.map(s => s.id);
export function setariRol(alese: unknown, rol: string): IdSetare[] {
  const a = alese && typeof alese === 'object' ? (alese as Record<string, unknown>)[rol] : null;
  return Array.isArray(a) ? SETARI.map(s => s.id).filter(id => a.includes(id)) : setariImplicite(rol);
}
export const setarileMele = (alese: unknown, roluri: readonly string[]) => SETARI.filter(s => roluri.includes('admin') || roluri.some(r => setariRol(alese, r).includes(s.id)));
