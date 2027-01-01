import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { planEchipa, type Specificatie } from '@/lib/campanii/trasee';
import { acoperire, citesteCoordonate, CULORI, inRomania, MAX_ECHIPE, MAX_LOCATII, optiuniImplicite, peHarta, RAZA_MAX, RAZA_MIN, verificaCampanie, verificaEchipa, verificaLocatie, verificaOptiuni, type Campanie, type Echipa, type Locatie, type Optiuni, type Plan, type PlanEchipa, type RandCampanie, type StareCampanie } from '@/lib/campanii/tipuri';
import { cere, eroare, idNou, jurnal, lista, peRand, text, trimite, type Actor, type Batch, type Rand } from '../comercial/nucleu';
import { gaseste, localitatea, stareHarta, traseu } from '../harta';
import { calculeaza, distanta, type Punct2 } from './distante';

const O = { requestKey: null }, C = 'campanii', E = 'campanii_echipe', L = 'campanii_locatii', S = (v: unknown) => String(v ?? '');
const verifica = <T>(f: (v: unknown) => T, v: unknown): T => { try { return f(v); } catch (e) { throw eroare((e as Error).message); } };
const locatie = (r: Rand): Locatie => ({ id: r.id, denumire: S(r.denumire), adresa: S(r.adresa), contact: S(r.contact), telefon: S(r.telefon), lat: Number(r.lat) || 0, lon: Number(r.lon) || 0, precizie: S(r.precizie) as Locatie['precizie'], de_la: S(r.de_la), pana_la: S(r.pana_la), durata: Number(r.durata) || 0, note: S(r.note), echipa: S(r.echipa) });
const echipa = (r: Rand): Echipa => ({ id: r.id, semn: S(r.semn), culoare: S(r.culoare), nume: S(r.nume), externa: !!r.externa, persoane: lista(r.persoane).map(String), oameni: Number(r.oameni) || 1, sef: S(r.sef), telefon: S(r.telefon), baza: S(r.baza), pozata: !!r.pozata, lat: Number(r.lat) || 0, lon: Number(r.lon) || 0, raza: Number(r.raza) || 100 });
type Date1 = { r: Rand; locatii: Locatie[]; echipe: Echipa[] };
/** Se schimbă odată cu orice lucru de care depind traseele. */
function amprenta({ locatii, echipe }: Pick<Date1, 'locatii' | 'echipe'>) { const a = acoperire(locatii, echipe); return createHash('sha1').update(JSON.stringify([locatii.filter(l => a.echipa.has(l.id)).map(l => [l.id, l.lat, l.lon, l.de_la, l.pana_la, l.durata, a.echipa.get(l.id)]).sort(), echipe.filter(e => e.pozata).map(e => [e.id, e.lat, e.lon, e.oameni, e.externa]).sort()])).digest('hex'); }

export class Campanii {
  constructor(private db: PocketBase, private actor: Actor, private drept: 'none' | 'view' | 'edit') {}
  private vede() { if (this.drept === 'none') throw eroare('Nu ai acces la campanii. Administratorul îl poate da din Administrare → Drepturi pe rol.', 403); }
  private cereEdit() { if (this.drept !== 'edit') throw eroare('Nu ai dreptul să modifici campaniile. Administratorul îl poate da din Administrare → Drepturi pe rol.', 403); }
  async lista(): Promise<{ randuri: RandCampanie[]; poate: boolean }> {
    this.vede(); const [c, l, e] = await Promise.all([this.db.collection(C).getFullList<Rand>({ sort: '-updated', fields: 'id,titlu,client,client_ref,feluri,stare,updated,expand.autor.nume_complet,expand.autor.name', expand: 'autor', ...O }), this.db.collection(L).getFullList({ fields: 'campanie', ...O }), this.db.collection(E).getFullList({ fields: 'campanie', ...O })]), nr = (x: Record<string, unknown>[]) => x.reduce<Map<string, number>>((m, y) => m.set(S(y.campanie), (m.get(S(y.campanie)) || 0) + 1), new Map()), nl = nr(l), ne = nr(e);
    return { randuri: c.map(r => ({ ...this.cap(r), locatii: nl.get(r.id) || 0, echipe: ne.get(r.id) || 0 })), poate: this.drept === 'edit' };
  }
  private cap(r: Rand) { const a = r.expand?.autor as Rand | undefined; return { id: r.id, titlu: S(r.titlu), client: S(r.client), client_ref: S(r.client_ref), feluri: lista(r.feluri) as RandCampanie['feluri'], stare: S(r.stare) as StareCampanie, updated: S(r.updated), autor_nume: S(a?.nume_complet || a?.name) }; }
  private async date(id: unknown): Promise<Date1> {
    this.vede(); const c = cere(id, 'Campania'), filter = this.db.filter('campanie={:c}', { c }), [r, l, e] = await Promise.all([this.db.collection(C).getOne<Rand>(c, { expand: 'autor', ...O }).catch(() => { throw eroare('Campania nu există sau a fost ștearsă.', 404); }), this.db.collection(L).getFullList<Rand>({ filter, sort: 'ordine,created', ...O }), this.db.collection(E).getFullList<Rand>({ filter, sort: 'semn', ...O })]); return { r, locatii: l.map(locatie), echipe: e.map(echipa) };
  }
  private optiuni(r: Rand): Optiuni { const i = optiuniImplicite(), v = r.optiuni as Partial<Optiuni> | null; return v && typeof v === 'object' ? { ...i, ...v } : i; }
  private plan(r: Rand): Plan | null { const p = r.plan as Plan | null; return p && typeof p === 'object' && p.echipe ? p : null; }
  async citeste(id: unknown): Promise<Campanie & { invechit: boolean }> { const d = await this.date(id), plan = this.plan(d.r); return { ...this.cap(d.r), note: S(d.r.note), revizie: Number(d.r.revizie) || 0, optiuni: this.optiuni(d.r), locatii: d.locatii, echipe: d.echipe, plan, invechit: !!plan && plan.amprenta !== amprenta(d), acceptat_la: S(d.r.acceptat_la), poate: this.drept === 'edit' }; }
  async salveaza(id: string | null, i: Record<string, unknown>) {
    this.cereEdit(); const f = verifica(verificaCampanie, i); if (f.client_ref && !await this.db.collection('clienti').getOne(f.client_ref, O).catch(() => null)) f.client_ref = ''; const rand = { ...f, client_ref: f.client_ref || null }, nou = id || text(i.cheie, 15); if (!/^[a-z0-9]{15}$/.test(nou)) throw eroare('Formularul nu este valid. Închide-l și deschide-l din nou.');
    return peRand(`campanie:${nou}`, async () => {
      const b = this.db.createBatch(); if (id) { await this.date(id); b.collection(C).update(id, rand); } else { const ex = await this.db.collection(C).getOne(nou, O).catch(() => null); if (ex) { if (ex.autor !== this.actor.id) throw eroare('Formularul nu este valid.'); return { id: nou }; } b.collection(C).create({ id: nou, ...rand, stare: 'lucru', autor: this.actor.id, revizie: 1 }); }
      jurnal(b, this.actor, 'campanie', nou, id ? 'modificat' : 'creat', `${id ? 'Campanie modificată' : 'Campanie nouă'}: ${f.titlu}`); await trimite(b); return { id: nou };
    });
  }
  async actiune(id: string, a: string, i: Record<string, unknown>): Promise<unknown> {
    this.cereEdit(); cere(id, 'Campania'); if (a === 'distante') return this.distante(await this.date(id));
    return peRand(`campanie:${id}`, async () => {
      const d = await this.date(id), b = this.db.createBatch();
      if (a === 'sterge') { b.collection(C).delete(id); jurnal(b, this.actor, 'campanie', id, 'sters', `Campanie ștearsă: ${d.r.titlu}`); await trimite(b); return { ok: true }; }
      if (a === 'redeschide') { b.collection(C).update(id, { stare: 'lucru', acceptat_la: '', acceptat_de: null }); jurnal(b, this.actor, 'campanie', id, 'redeschis', 'Trasee redeschise.'); await trimite(b); return this.citeste(id); }
      if (d.r.stare === 'acceptata') throw eroare('Traseele sunt acceptate. Redeschide campania ca să schimbi ceva.', 409); let extra: Record<string, unknown> | null = null;
      if (a === 'locatii') extra = this.locatii(d, b, i); else if (a === 'sterge-locatii') this.stergeLocatii(d, b, i); else if (a === 'muta-locatie') this.mutaLocatie(d, b, i); else if (a === 'atribuie') this.atribuie(d, b, i); else if (a === 'echipa') this.echipa(d, b, i); else if (a === 'pozitie') this.pozitie(d, b, i);
      else if (a === 'sterge-echipa') { const e = this.gasesteEchipa(d, i.id); b.collection(E).delete(e.id); } else if (a === 'genereaza') await this.genereaza(d, b, i); else if (a === 'planifica') this.planifica(d, b, i);
      else if (a === 'accepta') { const p = this.plan(d.r); if (!p || !Object.keys(p.echipe).length) throw eroare('Generează întâi traseele.'); if (p.amprenta !== amprenta(d)) throw eroare('Locațiile sau echipele s-au schimbat. Generează din nou traseele.', 409); b.collection(C).update(id, { stare: 'acceptata', acceptat_la: new Date().toISOString(), acceptat_de: this.actor.id }); jurnal(b, this.actor, 'campanie', id, 'acceptat', 'Trasee acceptate.'); } else throw eroare('Operație necunoscută.', 404);
      if (!['genereaza', 'planifica', 'accepta'].includes(a)) b.collection(C).update(id, { revizie: (Number(d.r.revizie) || 0) + 1 }); await trimite(b); return extra || this.citeste(id);
    });
  }
  // ---- Locații ----
  private harta() { if (!stareHarta().disponibila) throw eroare('Harta României nu este instalată. Administratorul o adaugă din Administrare, Instalare și copii.', 409); }
  private gaseste(d: Date1, id: unknown) { const l = d.locatii.find(x => x.id === id); if (!l) throw eroare('Locația nu mai există.', 404); return l; }
  /** Un grup de cel mult 40 de rânduri; rândurile greșite se întorc cu motivul, celelalte se salvează. */
  private locatii(d: Date1, b: Batch, i: Record<string, unknown>) {
    this.harta(); const randuri = lista(i.randuri); if (!randuri.length || randuri.length > 40) throw eroare('Trimite între una și 40 de locații.'); const gresite: { rand: number; mesaj: string }[] = [], ids: string[] = []; let ordine = d.locatii.length, negasite = 0; if (ordine + randuri.length > MAX_LOCATII) throw eroare(`O campanie poate avea cel mult ${MAX_LOCATII} de locații.`);
    randuri.forEach((r, n) => {
      try {
        const { coordonate, ...f } = verificaLocatie(r), id = S((r as { id?: string }).id), veche = id ? this.gaseste(d, id) : null, c = citesteCoordonate(coordonate); if (f.echipa && !d.echipe.some(e => e.id === f.echipa)) f.echipa = '';
        const p = c ? { ...c, precizie: 'manual' } : veche && veche.precizie && veche.precizie !== 'manual' && veche.adresa === f.adresa ? { lat: veche.lat, lon: veche.lon, precizie: veche.precizie } : f.adresa ? gaseste(f.adresa) : null; if (!p) negasite++; const rand = { ...f, echipa: f.echipa || null, lat: p?.lat || 0, lon: p?.lon || 0, precizie: p?.precizie || '' };
        if (veche) { b.collection(L).update(veche.id, rand); ids.push(veche.id); } else { const nou = idNou(); b.collection(L).create({ id: nou, campanie: d.r.id, ordine: ++ordine, ...rand }); ids.push(nou); }
      } catch (e) { gresite.push({ rand: n, mesaj: (e as Error).message }); }
    });
    if (randuri.length === 1 && gresite.length) throw eroare(gresite[0].mesaj); return { gresite, salvate: ids.length, negasite, ids };
  }
  private stergeLocatii(d: Date1, b: Batch, i: Record<string, unknown>) { const ids = new Set(lista(i.ids).map(String)), l = d.locatii.filter(x => ids.has(x.id)); if (!l.length) throw eroare('Alege locațiile.'); if (l.length > 150) throw eroare('Șterge cel mult 150 de locații odată.'); for (const x of l) b.collection(L).delete(x.id); }
  private punct(i: Record<string, unknown>): Punct2 { const lat = Number(i.lat), lon = Number(i.lon); if (!inRomania(lat, lon)) throw eroare('Punctul trebuie să fie în România.'); return { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 }; }
  private mutaLocatie(d: Date1, b: Batch, i: Record<string, unknown>) { b.collection(L).update(this.gaseste(d, i.id).id, { ...this.punct(i), precizie: 'manual' }); }
  private atribuie(d: Date1, b: Batch, i: Record<string, unknown>) { const e = i.echipa ? this.gasesteEchipa(d, i.echipa) : null, ids = lista(i.ids).slice(0, 150); if (!ids.length) throw eroare('Alege locațiile.'); for (const x of ids) b.collection(L).update(this.gaseste(d, x).id, { echipa: e?.id || null }); }
  // ---- Echipe ----
  private gasesteEchipa(d: Date1, id: unknown) { const e = d.echipe.find(x => x.id === id); if (!e) throw eroare('Echipa nu mai există.', 404); return e; }
  private echipa(d: Date1, b: Batch, i: Record<string, unknown>) {
    const f = verifica(verificaEchipa, i), veche = i.id ? this.gasesteEchipa(d, i.id) : null, baza = text(i.baza, 500); let loc: Record<string, unknown> = {};
    if (!baza && veche?.pozata && i.baza !== undefined) loc = { pozata: false, baza: '' }; else if (baza && baza !== veche?.baza) { this.harta(); const p = gaseste(baza); if (!p) throw eroare('Baza echipei nu a fost găsită pe hartă. Scrie orașul sau trage echipa pe hartă.'); loc = { baza, lat: p.lat, lon: p.lon, pozata: true }; }
    if (veche) b.collection(E).update(veche.id, { ...f, ...loc }); else { if (d.echipe.length >= MAX_ECHIPE) throw eroare(`O campanie poate avea cel mult ${MAX_ECHIPE} de echipe.`); const semn = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(x => !d.echipe.some(e => e.semn === x))!, culoare = CULORI.find(x => !d.echipe.some(e => e.culoare === x)) || CULORI[d.echipe.length % CULORI.length]; b.collection(E).create({ campanie: d.r.id, semn, culoare, raza: 100, pozata: false, ...f, ...loc }); }
  }
  private pozitie(d: Date1, b: Batch, i: Record<string, unknown>) {
    const e = this.gasesteEchipa(d, i.id), x: Record<string, unknown> = {}; if (i.raza !== undefined) { const r = Number(i.raza); if (!Number.isFinite(r)) throw eroare('Raza nu este validă.'); x.raza = Math.round(Math.min(RAZA_MAX, Math.max(RAZA_MIN, r)) * 10) / 10; }
    if (i.lat !== undefined) { this.harta(); const p = this.punct(i); Object.assign(x, p, { pozata: true, baza: localitatea(p) }); } else if (i.scoate === true) Object.assign(x, { pozata: false, baza: '' }); b.collection(E).update(e.id, x);
  }
  // ---- Trasee ----
  private grupe(d: Date1) { const a = acoperire(d.locatii, d.echipe); return d.echipe.filter(e => e.pozata).map(e => ({ e, l: d.locatii.filter(x => a.echipa.get(x.id) === e.id) })).filter(g => g.l.length); }
  private async distante(d: Date1) { this.harta(); const g = this.grupe(d); if (!g.length) throw eroare('Nicio echipă nu acoperă vreo locație. Pune echipele pe hartă și mărește razele.'); return calculeaza(g.map(x => [x.e, ...x.l])); }
  private calcul(e: Echipa, l: Locatie[], o: Optiuni, s?: Specificatie[]): PlanEchipa { return planEchipa({ locuri: l.map(x => ({ id: x.id, de_la: x.de_la, pana_la: x.pana_la, durata: x.durata })), d: distanta(new Map<string, Punct2>([['', e], ...l.map(x => [x.id, x] as const)])), o, oameni: e.oameni, externa: e.externa }, s); }
  private scrie(d: Date1, b: Batch, optiuni: Optiuni, echipe: Record<string, PlanEchipa>) { b.collection(C).update(d.r.id, { optiuni, plan: { optiuni, echipe, amprenta: amprenta(d), la: new Date().toISOString() } satisfies Plan, revizie: (Number(d.r.revizie) || 0) + 1 }); }
  private async genereaza(d: Date1, b: Batch, i: Record<string, unknown>) {
    this.harta(); const o = verifica(verificaOptiuni, i.optiuni), g = this.grupe(d), echipe: Record<string, PlanEchipa> = {}; if (!g.length) throw eroare('Nicio echipă nu acoperă vreo locație. Pune echipele pe hartă și mărește razele.'); for (const x of g) { echipe[x.e.id] = this.calcul(x.e, x.l, o); await new Promise(r => setImmediate(r)); } this.scrie(d, b, o, echipe);
  }
  /** Traseele aranjate de mână. O locație trasă la altă echipă rămâne a ei și la următorul calcul. */
  private planifica(d: Date1, b: Batch, i: Record<string, unknown>) {
    this.harta(); const p = this.plan(d.r); if (!p || p.amprenta !== amprenta(d) || Number(i.revizie) !== (Number(d.r.revizie) || 0)) throw eroare('Campania s-a schimbat între timp. Am reîncărcat datele; încearcă din nou.', 409);
    const primite = (i.echipe && typeof i.echipe === 'object' ? i.echipe : {}) as Record<string, unknown>, nou: Record<string, Specificatie[]> = Object.fromEntries(Object.entries(p.echipe).map(([e, x]) => [e, x.trasee.map(t => ({ opriri: t.opriri, zi_noua: t.zi_noua }))])), schimbate = new Set<string>();
    for (const [e, x] of Object.entries(primite)) { this.gasesteEchipa(d, e); if (!d.echipe.find(y => y.id === e)!.pozata) throw eroare('Pune întâi echipa pe hartă.'); schimbate.add(e); nou[e] = lista(x).map(t => ({ opriri: lista((t as Specificatie)?.opriri).map(String), zi_noua: lista((t as Specificatie)?.zi_noua).map(String) })).filter(t => t.opriri.length); }
    const inainte = new Set(Object.values(p.echipe).flatMap(x => x.trasee.flatMap(t => t.opriri))), acum = Object.values(nou).flatMap(t => t.flatMap(x => x.opriri)); if (acum.length !== inainte.size || new Set(acum).size !== acum.length || acum.some(x => !inainte.has(x))) throw eroare('Lista opririlor nu se potrivește cu locațiile campaniei.');
    const a = acoperire(d.locatii, d.echipe); for (const [e, t] of Object.entries(nou)) for (const x of t.flatMap(y => y.opriri)) if (a.echipa.get(x) !== e) { const l = this.gaseste(d, x); l.echipa = e; b.collection(L).update(x, { echipa: e }); }
    const echipe: Record<string, PlanEchipa> = {}; for (const e of d.echipe) { const t = nou[e.id]; if (!t?.length) continue; const ids = new Set(t.flatMap(x => x.opriri)); echipe[e.id] = schimbate.has(e.id) || !p.echipe[e.id] ? this.calcul(e, d.locatii.filter(l => ids.has(l.id)), p.optiuni, t) : p.echipe[e.id]; } this.scrie(d, b, p.optiuni, echipe);
  }
  /** Liniile de pe hartă ale unei echipe, câte una pentru fiecare traseu. */
  async linii(id: unknown, e: unknown) { const d = await this.date(id), p = this.plan(d.r)?.echipe[S(e)], baza = d.echipe.find(x => x.id === e); this.harta(); if (!p || !baza) return { linii: [] }; const linii: [number, number][][] = []; for (const t of p.trasee) { const o = t.opriri.map(x => d.locatii.find(l => l.id === x)).filter((x): x is Locatie => !!x && peHarta(x)), c = [baza, ...o, baza], l: [number, number][] = []; for (let i = 1; i < c.length; i++) { const r = traseu([c[i - 1], c[i]]); l.push(...(r?.linie || [[c[i - 1].lon, c[i - 1].lat], [c[i].lon, c[i].lat]] as [number, number][])); await new Promise(z => setImmediate(z)); } linii.push(subtiaza(l)); } return { linii }; }
}
/** Păstrează forma drumului la aproximativ 30 m, ca un traseu lung să se încarce repede. */
function subtiaza(l: [number, number][]): [number, number][] { const r: [number, number][] = []; for (const [i, p] of l.entries()) { const u = r[r.length - 1]; if (!u || i === l.length - 1 || Math.abs(u[0] - p[0]) + Math.abs(u[1] - p[1]) > 4e-4) r.push(p); } return r; }
