/** Modulele pe care le alege firma. Un modul oprit dispare din meniu; datele lui se păstrează. */
export const MODULE = [
  { id: 'comenzi', nume: 'Comenzi și clienți', descriere: 'Lista de comenzi, fișa comenzii, termene, fișiere și discuții.', zone: ['lista_comenzi', 'fise_comanda', 'clienti'], obligatoriu: true, implicit: true },
  { id: 'cereri', nume: 'Cereri și oferte', descriere: 'De la solicitarea clientului la prețuri pe departamente, ofertă și comandă fermă.', zone: ['cereri', 'oferte'], implicit: true },
  { id: 'calendar', nume: 'Calendar', descriere: 'Planificarea săptămânală a comenzilor și departamentelor.', zone: ['calendar'], implicit: true },
  { id: 'operator', nume: 'Mod Operator', descriere: 'Lista de lucru a fiecărui departament, cu progres, probleme și fișiere.', zone: ['mod_operator', 'mod_hala'], implicit: true },
  { id: 'aprovizionare', nume: 'Aprovizionare', descriere: 'Necesar pe comenzi, comenzi la furnizori și recepții parțiale.', zone: ['aprovizionare', 'coloana_aprov'], implicit: true },
  { id: 'magazie', nume: 'Magazie', descriere: 'Materiale, formate, stoc și mișcări.', zone: ['magazie'], implicit: true },
  { id: 'livrari', nume: 'Logistică', descriere: 'Livrări pe cantități, programul mașinilor, hartă și trasee.', zone: ['livrari', 'transport'], implicit: true },
  { id: 'montaje', nume: 'Montaje', descriere: 'Programarea echipelor, lista de lucrări și scule, poze înainte și după, problemele și semnătura clientului.', zone: ['montaje'], implicit: true },
  { id: 'campanii', nume: 'Campanii', descriere: 'Turnee prin țară: locații din Excel pe hartă, echipe cu raza lor și trasee calculate, cu lucrările, plecările și pozele lor. Link temporar pentru client și pentru echipele externe.', zone: ['campanii'], implicit: true },
  { id: 'costuri', nume: 'Consumuri și postcalcul', descriere: 'Materiale ridicate, folosite și returnate; cost real față de estimare.', zone: ['costuri'], implicit: true },
  { id: 'produse', nume: 'Produse standardizate', descriere: 'Catalog cu soluții gata calculate, de pus direct în cereri și estimări, și biblioteca produselor primite de la clienți, cu cote și poze.', zone: ['produse_standard'], implicit: true },
  { id: 'relevee', nume: 'Relevee', descriere: 'Fotografii și cote luate la fața locului.', zone: ['relevee'], implicit: false },
  { id: 'pontaj', nume: 'Pontaj', descriere: 'Sosiri și plecări, cu rapoarte.', zone: ['pontaj', 'pontaj_admin'], implicit: false },
  { id: 'asistent', nume: 'Asistent AI pentru cotații', descriere: 'Propune materiale, procese și încadrări direct în estimare și face desene cotate. Merge cu un cont Claude sau ChatGPT, plătit după consum, ori gratuit cu un model care rulează pe un calculator al firmei.', zone: ['cotatii_rapide'], implicit: false, internet: true },
] as const;
export type ModulId = typeof MODULE[number]['id'];
export const MODULE_IMPLICITE = MODULE.filter(m => m.implicit).map(m => m.id as string);

/** `null` înseamnă o firmă care nu a ales încă: toate modulele sunt vizibile. */
export function moduleActive(value: unknown): Set<string> {
  const ales = Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : null;
  return new Set(MODULE.filter(m => !ales || 'obligatoriu' in m || ales.includes(m.id)).map(m => m.id));
}
export function zonaActiva(zona: string, active: Set<string> | null): boolean {
  if (!active) return true;
  const modul = MODULE.find(m => (m.zone as readonly string[]).includes(zona));
  return !modul || active.has(modul.id);
}
