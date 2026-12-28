/** Regulile fluxului cerere → ofertă → comandă, folosite la fel de interfață și de server. */
export const DEPARTAMENTE = { proiectare: 'Proiectare', dtp: 'DTP', aprovizionare: 'Aprovizionare', productie: 'Producție' } as const;
export type Departament = keyof typeof DEPARTAMENTE;
export const STARI_CERERE = {
  lansata: { nume: 'Lansată', ton: 'slate' }, preluata: { nume: 'Preluată', ton: 'blue' }, asteapta_preturi: { nume: 'Așteaptă prețuri', ton: 'amber' },
  feedback: { nume: 'Necesită clarificări', ton: 'orange' }, completata: { nume: 'Prețuri complete', ton: 'violet' }, oferta_trimisa: { nume: 'Ofertă trimisă', ton: 'cyan' },
  acceptata: { nume: 'Comandă fermă', ton: 'green' }, refuzata: { nume: 'Refuzată', ton: 'red' }, anulata: { nume: 'Anulată', ton: 'red' }, ciorna: { nume: 'Ciornă', ton: 'slate' },
} as const;
export type StareCerere = keyof typeof STARI_CERERE;
export const STARI_DEPARTAMENT = { nou: 'Nepreluat', preluat: 'În lucru', intrebare: 'Așteaptă răspuns', completat: 'Completat' } as const;
export const DEADLINE = { fix: 'Fix', flexibil: 'Flexibil', asap: 'Cât mai repede', tbd: 'De stabilit' } as const;
export const SURSE_PRET = { vanzari: 'Calculez eu', istoric: 'Din istoric', cotatie: 'Cer prețuri departamentelor' } as const;
export const SURSE = { email: 'E-mail', telefon: 'Telefon', vizita: 'Întâlnire', recurent: 'Client recurent', altul: 'Altă sursă' } as const;
/** O cerere stă în aceeași colecție cu comenzile până la acceptare, ca estimarea și materialele să treacă neschimbate în comandă. */
export const CULOARE_CERERE = '#be185d';
export const esteCerere = (c: { status?: string; numar?: string; cerere_ref?: unknown }) => c.status === 'cerere' || c.status === 'anulata' && !c.numar && !!c.cerere_ref;
export const adresaComanda = (c: { id: string; status?: string; numar?: string; cerere_ref?: unknown }) => esteCerere(c) && typeof c.cerere_ref === 'string' && c.cerere_ref ? `/cereri/${c.cerere_ref}` : `/comenzi/${c.id}`;
export const TIPOLOGII = ['Litere volumetrice', 'Casete luminoase', 'Print', 'Colantări', 'POSM', 'Mobilier comercial', 'Standuri', 'Confecții metalice', 'Gravură și frezare', 'Totem', 'Montaj', 'Altele'];
export const STARI_BT = { nu_necesita: 'Fără BT', de_trimis: 'De trimis', trimis: 'La client', aprobat: 'Aprobat', respins: 'Respins' } as const;
export const ETAPE = { de_facut: 'De făcut', in_lucru: 'În lucru', gata: 'Gata' } as const;
export const STARI_OFERTA = { ciorna: 'Ciornă', trimisa: 'Trimisă', acceptata: 'Acceptată', acceptata_partial: 'Acceptată parțial', refuzata: 'Refuzată', inlocuita: 'Înlocuită' } as const;

export type Moneda = 'RON' | 'EUR';
export type LinieOferta = { id: string; nume: string; descriere?: string; cantitate: number; um: string; pret: number; cost?: number; acceptata?: boolean; bt?: boolean };
export type RandDepartament = { departament: string; stare: string };

export const bani = (n: number) => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;
export const numar = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string' || !v.trim()) return null;
  let t = v.trim().replace(/[\s\u00a0]/g, '');
  // 1.234,56 și 1234,56 sunt scrieri românești; 1234.56 rămâne valabil.
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t); return Number.isFinite(n) ? n : null;
};
/** Fără curs valabil nu se convertește în tăcere: apelantul trebuie să ceară cursul. */
export function converteste(suma: number, din: string, in_: string, curs: number): number {
  if (din === in_ || !suma) return suma;
  if (!(curs > 0)) throw new Error('Lipsește cursul EUR/RON.');
  if (din === 'EUR' && in_ === 'RON') return suma * curs;
  if (din === 'RON' && in_ === 'EUR') return suma / curs;
  throw new Error(`Moneda ${din} nu este acceptată.`);
}
export function totaluriOferta(linii: readonly Pick<LinieOferta, 'cantitate' | 'pret' | 'cost'>[], cotaTva: number) {
  const net = bani(linii.reduce((s, l) => s + bani(l.cantitate * l.pret), 0));
  const tva = bani(net * cotaTva / 100), cost = bani(linii.reduce((s, l) => s + bani(l.cantitate * (l.cost || 0)), 0));
  return { net, tva, brut: bani(net + tva), cost, marja: net > 0 && cost > 0 ? bani((net - cost) / net * 100) : null };
}
/** O întrebare la un departament nu oprește celelalte departamente, dar se vede în starea cererii. */
export function stareDinDepartamente(randuri: readonly RandDepartament[], curenta: StareCerere): StareCerere {
  if (!randuri.length || ['oferta_trimisa', 'acceptata', 'refuzata', 'anulata'].includes(curenta)) return curenta;
  if (randuri.some(r => r.stare === 'intrebare')) return 'feedback';
  if (randuri.every(r => r.stare === 'completat')) return 'completata';
  if (randuri.every(r => r.stare === 'nou')) return 'lansata';
  return randuri.some(r => r.stare === 'nou') ? 'preluata' : 'asteapta_preturi';
}

export type LinieLivrare = { articol: string; cantitate: number };
export type Livrare = { stare: string; linii: LinieLivrare[] };
export type Articol = { id: string; nume: string; cantitate: number; um?: string; exclus?: boolean; bt_necesar?: boolean; bt_stare?: string };
const q = (n: number) => Math.round(n * 1e6) / 1e6;
export function situatieLivrari(articole: readonly Articol[], livrari: readonly Livrare[]) {
  return articole.filter(a => !a.exclus).map(a => {
    const suma = (stare: string) => q(livrari.filter(l => l.stare === stare).flatMap(l => l.linii).filter(l => l.articol === a.id).reduce((s, l) => s + l.cantitate, 0));
    const livrat = suma('livrata'), planificat = suma('planificata');
    return { articol: a.id, nume: a.nume, um: a.um || 'buc', comandat: a.cantitate, livrat, planificat, ramas: q(Math.max(0, a.cantitate - livrat)), disponibil: q(Math.max(0, a.cantitate - livrat - planificat)) };
  });
}

export type Consum = { nume?: string; estimat?: number; ridicat?: number; folosit?: number; returnat?: number; pierdut?: number; pret_unitar?: number; moneda?: string; curs?: number };
export type Cost = { tip: string; nume?: string; estimat?: number; cantitate?: number; cost_unitar?: number; moneda?: string };
/** Cost real = ce a plecat din magazie și nu s-a întors. Pierderile sunt deci incluse. */
export function postcalcul(consumuri: readonly Consum[], costuri: readonly Cost[], valoare: { suma: number; moneda: string } | null, moneda: Moneda, curs: number) {
  const materiale = consumuri.map(c => {
    const net = q((c.ridicat || 0) - (c.returnat || 0)), pret = converteste(c.pret_unitar || 0, c.moneda || 'RON', moneda, c.curs || curs);
    return { nume: c.nume || '', net, estimat: c.estimat || 0, fdEstimare: !c.estimat, cost: bani(net * pret), costEstimat: bani((c.estimat || 0) * pret), pierdere: bani((c.pierdut || 0) * pret), nejustificat: q(Math.max(0, net - (c.folosit || 0) - (c.pierdut || 0))) };
  });
  const altele = costuri.map(c => ({ nume: c.nume || c.tip, tip: c.tip, cost: bani(converteste((c.cantitate || 0) * (c.cost_unitar || 0), c.moneda || 'RON', moneda, curs)), costEstimat: bani(converteste(c.estimat || 0, c.moneda || 'RON', moneda, curs)), fdEstimare: !c.estimat }));
  const suma = (l: { cost: number; costEstimat: number }[], k: 'cost' | 'costEstimat') => bani(l.reduce((s, x) => s + x[k], 0));
  const cost = bani(suma(materiale, 'cost') + suma(altele, 'cost')), costEstimat = bani(suma(materiale, 'costEstimat') + suma(altele, 'costEstimat'));
  const venit = valoare && valoare.suma > 0 ? bani(converteste(valoare.suma, valoare.moneda || 'RON', moneda, curs)) : null;
  return { materiale, altele, cost, costEstimat, diferenta: costEstimat > 0 ? bani(cost - costEstimat) : null, venit, profit: venit === null ? null : bani(venit - cost), marja: venit ? bani((venit - cost) / venit * 100) : null, estimareIncompleta: [...materiale, ...altele].some(x => x.fdEstimare && x.cost > 0) };
}
/** Preț mediu ponderat, folosit la recepții cu prețuri diferite. */
export const pretMediu = (randuri: readonly { cantitate: number; pret: number }[]) => { const c = randuri.reduce((s, r) => s + r.cantitate, 0); return c > 0 ? randuri.reduce((s, r) => s + r.cantitate * r.pret, 0) / c : 0; };
export const formatBani = (n: number, moneda = 'RON') => `${new Intl.NumberFormat('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)} ${moneda === 'RON' ? 'lei' : moneda}`;
export const formatCantitate = (n: number) => new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 3 }).format(n);

type MaterialEstimat = { nume?: string; format?: string; um?: string; cantitate_necesara?: number | null };
type EstimareAleasa = { articol_id: string; json_materiale?: MaterialEstimat[] | null; json_ambalare?: MaterialEstimat[] | null; setari_financiare?: { tiraj?: number } | null };
export type RandNecesar = { nume?: string; format?: string; cantitate?: number; status?: string; furnizor?: string };
export type RandMaterial = { cheie: string; nume: string; format: string; cantitate: number; articole: string[]; status?: string; furnizor?: string };
const cheieMaterial = (nume: string, format: string) => `${nume.trim()}|${format.trim()}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const aduna = (randuri: RandMaterial[]) => { const r = new Map<string, RandMaterial>(); for (const x of randuri) { const y = r.get(x.cheie); if (!y) { r.set(x.cheie, { ...x }); continue; } y.cantitate = q(y.cantitate + x.cantitate); y.articole = [...new Set([...y.articole, ...x.articole])]; if (x.status === 'necomandat') y.status = x.status; } return [...r.values()]; };
/** Materialele din varianta aleasă a fiecărui articol, aduse la cantitatea comandată și adunate pe toată comanda. */
export const materialeEstimate = (estimari: readonly EstimareAleasa[], articole: readonly { id: string; nume?: string; tiraj?: number }[]) => aduna(estimari.flatMap(e => {
  const a = articole.find(x => x.id === e.articol_id); if (!a) return []; const k = (a.tiraj || 1) / (e.setari_financiare?.tiraj || 1);
  return [...(e.json_materiale || []), ...(e.json_ambalare || [])].filter(m => m.nume?.trim()).map(m => { const format = m.format || m.um || 'buc'; return { cheie: cheieMaterial(m.nume!, format), nume: m.nume!.trim(), format, cantitate: q((m.cantitate_necesara || 0) * k), articole: a.nume ? [a.nume] : [] }; });
}));
export const materialeNecesar = (necesar: unknown) => aduna((Array.isArray(necesar) ? necesar as RandNecesar[] : []).filter(m => m?.nume?.trim()).map(m => ({ cheie: cheieMaterial(m.nume!, m.format || 'buc'), nume: m.nume!.trim(), format: m.format || 'buc', cantitate: Number(m.cantitate) || 0, articole: [], status: m.status || 'necomandat', furnizor: m.furnizor || '' })));
/** Ce s-a estimat față de ce a ajuns în necesarul pentru producție. */
export function comparaMateriale(estimate: readonly RandMaterial[], comandate: readonly RandMaterial[]) {
  const c = new Map(comandate.map(x => [x.cheie, x])), r = estimate.map(e => { const y = c.get(e.cheie); c.delete(e.cheie); return { cheie: e.cheie, nume: e.nume, format: e.format, estimat: e.cantitate, comandat: y?.cantitate ?? null, diferenta: y ? q(y.cantitate - e.cantitate) : null }; });
  return [...r, ...[...c.values()].map(y => ({ cheie: y.cheie, nume: y.nume, format: y.format, estimat: null, comandat: y.cantitate, diferenta: null }))];
}
