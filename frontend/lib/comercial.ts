/** Regulile fluxului cerere → ofertă → comandă, folosite la fel de interfață și de server. */
export const DEPARTAMENTE = { proiectare: 'Proiectare', dtp: 'DTP', aprovizionare: 'Aprovizionare', productie: 'Producție' } as const;
export type Departament = keyof typeof DEPARTAMENTE;
export const STARI_CERERE = {
  lansata: { nume: 'Cerere lansată', ton: 'slate', culoare: '#94a3b8' }, preluata: { nume: 'Cerere preluată', ton: 'sky', culoare: '#38bdf8' }, asteapta_preturi: { nume: 'Așteaptă prețuri', ton: 'yellow', culoare: '#eab308' },
  feedback: { nume: 'Necesar feedback', ton: 'orange', culoare: '#f97316' }, completata: { nume: 'Cerere completată', ton: 'green', culoare: '#16a34a' }, oferta_trimisa: { nume: 'Ofertă trimisă', ton: 'blue', culoare: '#2563eb' },
  acceptata: { nume: 'Comandă fermă', ton: 'violet', culoare: '#7c3aed' }, refuzata: { nume: 'Refuzată', ton: 'red', culoare: '#dc2626' }, anulata: { nume: 'Anulată', ton: 'red', culoare: '#b91c1c' }, ciorna: { nume: 'Ciornă', ton: 'slate', culoare: '#94a3b8' },
} as const;
export type StareCerere = keyof typeof STARI_CERERE;
/** Statusurile pe care le aleg oamenii cât timp cererea este deschisă, în ordinea firească a lucrului. */
export const STARI_CERERE_DESCHISA = ['lansata', 'preluata', 'asteapta_preturi', 'feedback', 'completata', 'oferta_trimisa'] as const satisfies readonly StareCerere[];
export const STARI_DEPARTAMENT = { nou: 'Nepreluat', preluat: 'În lucru', intrebare: 'Așteaptă răspuns', completat: 'Preț transmis' } as const;
export const DEADLINE = { fix: 'Fix', flexibil: 'Flexibil', asap: 'Cât mai repede', tbd: 'De stabilit' } as const;
export const SURSE_PRET = { vanzari: 'Calculez eu', istoric: 'Din istoric', cotatie: 'Cer prețuri departamentelor' } as const;
export const SURSE = { email: 'E-mail', telefon: 'Telefon', vizita: 'Întâlnire', recurent: 'Client recurent', altul: 'Altă sursă' } as const;
/** O cerere stă în aceeași colecție cu comenzile până la acceptare, ca estimarea și materialele să treacă neschimbate în comandă. */
export const esteCerere = (c: { status?: string; numar?: string; cerere_ref?: unknown }) => c.status === 'cerere' || c.status === 'anulata' && !c.numar && !!c.cerere_ref;
export const adresaComanda = (c: { id: string; status?: string; numar?: string; cerere_ref?: unknown }) => esteCerere(c) && typeof c.cerere_ref === 'string' && c.cerere_ref ? `/cereri/${c.cerere_ref}` : `/comenzi/${c.id}`;
type RandLista = { status?: string; numar?: string; cerere_ref?: unknown; expand?: { cerere_ref?: { stare?: string } } };
/** Starea cererii, așa cum apare în lista de comenzi; fără datele cererii se vede numai că este cerere. */
export const numeScurtCerere = (s: StareCerere) => STARI_CERERE[s].nume.replace(/^Cerere (.)/, (_, l: string) => l.toUpperCase());
export const stareCerere = (c: RandLista) => { const s = c.expand?.cerere_ref?.stare; return s && Object.hasOwn(STARI_CERERE, s) ? s as StareCerere : c.status === 'anulata' ? 'anulata' as const : 'lansata' as const; };
/** În filtre, `cerere` înseamnă toate cererile deschise, iar `cerere:<stare>` numai cele cu statusul respectiv. */
export const statusuriRand = (c: RandLista): string[] => esteCerere(c) ? [...(c.status ? [c.status] : []), `cerere:${stareCerere(c)}`] : c.status ? [c.status] : [];
/** Tipologia unui rând din lista de comenzi: comandă, cerere, releveu sau montaj. */
export const TIPURI_RAND = { comanda: 'Comenzi', cerere: 'Cereri', releveu: 'Relevee', montaj: 'Montaje' } as const;
export type TipRand = keyof typeof TIPURI_RAND;
export const tipRand = (c: { id?: string; status?: string; numar?: string; cerere_ref?: unknown }): TipRand => c.status === 'releveu' || /^rv2[a-f0-9]{12}$/.test(c.id || '') ? 'releveu' : /^mtj[a-z0-9]{12}$/.test(c.id || '') ? 'montaj' : esteCerere(c) ? 'cerere' : 'comanda';
export const tipStatus = (slug: string): TipRand => slug === 'releveu' ? 'releveu' : slug === 'montaj' ? 'montaj' : slug === 'cerere' || slug.startsWith('cerere:') ? 'cerere' : 'comanda';
/** Taburile vechi țineau „Cereri” și „Relevee” printre statusuri; acum sunt tipologii. Ce afișa tabul rămâne neschimbat. */
export function tipologiiFiltru(tip?: readonly string[] | null, statusuri?: readonly string[] | null): { tip: TipRand[]; status: string[] } {
  const vechi = (statusuri || []).filter(s => s === 'cerere' || s === 'releveu'), alese = (tip || []).filter((t): t is TipRand => Object.hasOwn(TIPURI_RAND, t)); if (!vechi.length) return { tip: [...alese], status: [...(statusuri || [])] };
  const ramase = statusuri!.filter(s => !(vechi as string[]).includes(s)), stari = ramase.some(s => s.startsWith('cerere:')) && (vechi as string[]).includes('cerere') ? STARI_CERERE_DESCHISA.map(s => `cerere:${s}`) : [];
  return { tip: [...new Set<TipRand>([...alese, ...vechi.map(tipStatus), ...ramase.map(tipStatus)])], status: [...new Set([...ramase, ...stari])] };
}
/** Statusurile alese restrâng numai tipologia lor: „Relevee” + „Nouă” înseamnă toate releveele și comenzile noi. Fără statusuri alese, cererile încheiate fără comandă rămân ascunse. */
export function potrivesteTip(c: RandLista & { id?: string }, tip: readonly string[], statusuri: readonly string[]) {
  const t = tipRand(c), ale = statusuriRand(c); if (!tip.length) return !statusuri.length || statusuri.some(s => ale.includes(s));
  if (!tip.includes(t)) return false; const s = statusuri.filter(x => tipStatus(x) === t); return s.length ? s.some(x => ale.includes(x)) : t !== 'cerere' || c.status === 'cerere';
}
export const FILTRE_CERERE = ([...STARI_CERERE_DESCHISA, 'refuzata', 'anulata'] as const).map(s => ({ id: `cerere:${s}`, slug: `cerere:${s}`, nume: ['refuzata', 'anulata'].includes(s) ? `Cerere ${STARI_CERERE[s].nume.toLowerCase()}` : STARI_CERERE[s].nume, culoare: STARI_CERERE[s].culoare as string }));
export const TIPOLOGII = ['Litere volumetrice', 'Casete luminoase', 'Print', 'Colantări', 'POSM', 'Mobilier comercial', 'Standuri', 'Confecții metalice', 'Gravură și frezare', 'Totem', 'Montaj', 'Altele'];
export const STARI_BT = { nu_necesita: 'Fără BT', de_trimis: 'De trimis', trimis: 'La client', aprobat: 'Aprobat', respins: 'Respins' } as const;
export const ETAPE = { de_facut: 'De făcut', in_lucru: 'În lucru', gata: 'Gata' } as const;
export const STARI_OFERTA = { ciorna: 'Ciornă', trimisa: 'Trimisă', acceptata: 'Acceptată', acceptata_partial: 'Acceptată parțial', refuzata: 'Refuzată', inlocuita: 'Înlocuită' } as const;

export type Moneda = 'RON' | 'EUR';
export type LinieOferta = { id: string; nume: string; descriere?: string; cantitate: number; um: string; pret: number; cost?: number; acceptata?: boolean; bt?: boolean };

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
export type RandAchizitie = { id?: string; nume?: string; format?: string; cantitate?: number; status?: string; pret_unitate?: number };
export type FelAchizitie = 'cumparat' | 'stoc' | 'magazie' | 'necomandat';
const faraSemne = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
/** Costul materialelor din aprovizionare. Ce a trecut prin magazie se numără o singură dată, la consum. */
export function costAchizitii(randuri: readonly RandAchizitie[], consumuri: readonly Consum[], mutate: Readonly<Record<string, number>>, dinMoneda: string, moneda: Moneda, curs: number) {
  const consum = consumuri.map(c => { const [nume, ...f] = String(c.nume || '').split(' · '); return { nume: faraSemne(nume), format: faraSemne(f.join(' · ')) }; });
  return randuri.filter(r => r?.nume?.trim()).map(r => {
    const nume = faraSemne(r.nume!), format = faraSemne(r.format || ''), cantitate = Number(r.cantitate) || 0, mutat = Math.min(cantitate, Number(mutate[r.id || '']) || 0);
    const notat = consum.some(c => c.nume === nume && (!c.format || !format || format === 'buc' || c.format === format)), status = r.status || 'necomandat';
    const fel: FelAchizitie = notat || mutat > 0 && mutat >= cantitate ? 'magazie' : status === 'comandat' ? 'cumparat' : status === 'stoc' ? 'stoc' : 'necomandat', numarat = fel === 'cumparat' || fel === 'stoc' ? q(cantitate - mutat) : 0;
    return { id: r.id || '', nume: r.nume!.trim(), format: r.format || '', cantitate, fel, faraPret: numarat > 0 && !(Number(r.pret_unitate) > 0), cost: bani(converteste(numarat * (Number(r.pret_unitate) || 0), dinMoneda, moneda, curs)) };
  });
}
type Estimat = { materiale: number; procese: number; incomplet: boolean };
/** Cost real = ce a plecat din magazie și nu s-a întors, plus ce s-a cumpărat direct pentru comandă, plus manopera și celelalte costuri. */
export function postcalcul(consumuri: readonly Consum[], costuri: readonly Cost[], valoare: { suma: number; moneda: string } | null, moneda: Moneda, curs: number, achizitii: ReturnType<typeof costAchizitii> = [], estimat: Estimat | null = null) {
  const materiale = consumuri.map(c => {
    const net = q((c.ridicat || 0) - (c.returnat || 0)), pret = converteste(c.pret_unitar || 0, c.moneda || 'RON', moneda, c.curs || curs);
    return { nume: c.nume || '', net, estimat: c.estimat || 0, fdEstimare: !c.estimat, cost: bani(net * pret), costEstimat: bani((c.estimat || 0) * pret), pierdere: bani((c.pierdut || 0) * pret), nejustificat: q(Math.max(0, net - (c.folosit || 0) - (c.pierdut || 0))) };
  });
  const altele = costuri.map(c => ({ nume: c.nume || c.tip, tip: c.tip, cost: bani(converteste((c.cantitate || 0) * (c.cost_unitar || 0), c.moneda || 'RON', moneda, curs)), costEstimat: bani(converteste(c.estimat || 0, c.moneda || 'RON', moneda, curs)), fdEstimare: !c.estimat }));
  const suma = (l: readonly { cost: number; costEstimat?: number }[], k: 'cost' | 'costEstimat') => bani(l.reduce((s, x) => s + (x[k] || 0), 0));
  // Estimarea din „Estimare și materiale” are prioritate; cantitățile scrise la consum contează numai când ea lipsește.
  const areEstimare = !!estimat && estimat.materiale + estimat.procese > 0, real = { materiale: bani(suma(materiale, 'cost') + suma(achizitii, 'cost')), altele: suma(altele, 'cost') }, prevazut = areEstimare ? { materiale: bani(estimat.materiale), altele: bani(estimat.procese) } : { materiale: suma(materiale, 'costEstimat'), altele: suma(altele, 'costEstimat') };
  const cost = bani(real.materiale + real.altele), costEstimat = bani(prevazut.materiale + prevazut.altele), dinEstimare = areEstimare;
  const venit = valoare && valoare.suma > 0 ? bani(converteste(valoare.suma, valoare.moneda || 'RON', moneda, curs)) : null;
  return { materiale, altele, achizitii, real, prevazut, dinEstimare, cost, costEstimat, diferenta: costEstimat > 0 && cost > 0 ? bani(cost - costEstimat) : null, venit, profit: venit === null ? null : bani(venit - cost), marja: venit ? bani((venit - cost) / venit * 100) : null, estimareIncompleta: dinEstimare ? estimat!.incomplet : [...materiale, ...altele].some(x => x.fdEstimare && x.cost > 0), realIncomplet: achizitii.some(a => a.faraPret || a.fel === 'necomandat') };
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

type RandCalcul = { nume?: string; format?: string; um?: string; cantitate_necesara?: number | null; pret_unitar?: number | null; moneda?: string; total_cost?: number | null };
export type EstimarePret = { articol_id: string; descriere_tehnica?: string; nume_varianta?: string; selectata?: boolean; created?: string; json_materiale?: RandCalcul[] | null; json_procese?: RandCalcul[] | null; json_ambalare?: RandCalcul[] | null; setari_financiare?: { tiraj?: number; curs?: number } | null; price_grid?: unknown; formula_config?: unknown };
const dinJson = (v: unknown): unknown => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } };
const lei = (x: { moneda?: string }) => x.moneda === 'RON';
/** Fiecare rând din estimare are moneda lui; totalul se face în EUR, la cursul estimării. */
export const totalInEur = (randuri: readonly { total_cost?: number | null; moneda?: string }[] | null | undefined, curs: number) => (randuri || []).reduce((s, x) => s + (Number(x.total_cost) || 0) / (lei(x) ? curs > 0 ? curs : 1 : 1), 0);
export type ArticolEstimat = ReturnType<typeof articoleEstimate>[number];
/** Articolele din „Estimare și materiale”, cu costul pe bucată în moneda cerută. Rândurile pot fi și în lei, și în EUR. */
export function articoleEstimate(articole: readonly { id: string; nume?: string; tiraj?: number }[], estimari: readonly EstimarePret[], moneda: Moneda, curs: number, tva: number) {
  return articole.map(a => {
    const ale = estimari.filter(e => e.articol_id === a.id), e = ale.find(x => x.selectata) || ale[0], cursul = curs > 0 ? curs : e?.setari_financiare?.curs || 0;
    const fel = (din: 'EUR' | 'RON', n: number) => { try { return converteste(n, din, moneda, cursul); } catch { return 0; } }, tirajCalcul = e?.setari_financiare?.tiraj || 1;
    const sectiune = (r?: RandCalcul[] | null) => (Array.isArray(r) ? r : []).filter(x => x?.nume?.trim()), cost = (x: RandCalcul) => fel(lei(x) ? 'RON' : 'EUR', Number(x.total_cost) || 0), pe = (r: RandCalcul[]) => r.reduce((s, x) => s + cost(x), 0) / tirajCalcul;
    const materiale = sectiune(e?.json_materiale), procese = sectiune(e?.json_procese), ambalare = sectiune(e?.json_ambalare), toate = [...materiale, ...procese, ...ambalare];
    // Prețul de vânzare, dacă a fost calculat în zona „prețuri și ofertă”: rândul cu tirajul clientului.
    const g = dinJson(e?.price_grid), grila = (Array.isArray(g) ? g : (g as { rows?: unknown[] } | null)?.rows || []) as { id?: string; qty?: number; finalPrice?: number }[], f = (dinJson(e?.formula_config) || {}) as { currency?: string; vat?: boolean };
    const tinta = grila.find(r => r.id === 'target'), pret = tinta?.finalPrice && tinta.qty ? fel(f.currency === 'RON' ? 'RON' : 'EUR', tinta.finalPrice / tinta.qty / (f.vat ? 1 + tva / 100 : 1)) : 0;
    // Produsul din catalog are adaosul lui: până se face un preț în „prețuri și ofertă”, prețul urmează costul curent al fișei.
    const catalog = (f as { catalog?: { adaos?: number; um?: string } }).catalog, total = pe(toate), dinCatalog = !pret && catalog && Number.isFinite(catalog.adaos) ? total * (1 + catalog.adaos! / 100) : 0;
    return { um: catalog?.um || 'buc', descriere: catalog ? e?.descriere_tehnica?.trim() || '' : '', id: a.id, nume: a.nume?.trim() || 'Articol', tiraj: a.tiraj || 1, tirajCalcul, varianta: e?.nume_varianta || '', cost: bani(total), pret: bani(pret || dinCatalog), materiale: bani(pe(materiale)), procese: bani(pe(procese)), ambalare: bani(pe(ambalare)), incomplet: toate.some(x => x.pret_unitar == null || x.cantitate_necesara == null), faraCurs: !(cursul > 0) && toate.some(x => lei(x) !== (moneda === 'RON')), randuri: toate.map(x => ({ fel: procese.includes(x) ? 'proces' as const : 'material' as const, nume: x.nume!.trim(), format: x.format || x.um || '', cantitate: x.cantitate_necesara || 0, cost: bani(cost(x)) })) };
  });
}
