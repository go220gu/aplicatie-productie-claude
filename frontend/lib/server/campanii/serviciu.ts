import type PocketBase from 'pocketbase';
import { planEchipa, type Specificatie } from '@/lib/campanii/trasee';
import { specificatie } from '@/lib/campanii/muta';
import { DEPLASARE, liniiOferta, traseeleEchipei, type TerenCampanie } from '@/lib/campanii/teren';
import { totaluriOferta, type LinieOferta } from '@/lib/comercial';
import { acoperire, cantitate, citesteCoordonate, MAX_CAMPURI, MAX_ECHIPE, MAX_LOCATII, numeCamp, optiuniImplicite, peHarta, verificaCampanie, verificaExtra, verificaLocatie, verificaLucrare, verificaOptiuni, type Campanie, type CampCampanie, type Echipa, type Locatie, type LucrareCampanie, type LucrareLocatie, type Optiuni, type Plan, type PlanEchipa, type RandCampanie, type StareCampanie } from '@/lib/campanii/tipuri';
import { are, cat, cere, COMERCIAL, eroare, idNou, idValid, jurnal, lista, peRand, text, trimite, type Actor, type Batch, type Rand } from '../comercial/nucleu';
import { Cereri } from '../comercial/cereri';
import { normalizeaza } from '@/lib/hartaText';
import { gaseste, traseu } from '../harta';
import { accesele, actiuneAcces } from './acces';
import { cereHarta, copie, culoareLibera, dinFormular, dinHarta, echipeleLibrariei, LIB, MAX_LIBRARIE, punct, semnLiber, verifica } from './librarie';
import { amprenta, C, campurile, E, incarca, L, lucrarileCampaniei, O, planul, poza, pozele, S, type Date1 } from './date';
import { calculeaza, distanta, type Punct2 } from './distante';
import { actiuneTeren, aleEchipei, echipaMea, etichetele, fisierPoza, vedereEchipa } from './teren';

/** Ce se poate face și după acceptarea traseelor. */
const DUPA = ['plecare', 'lucrare', 'sterge-lucrare', 'lucrare-locatii', 'oferta', 'incheie', 'camp', 'sterge-camp', 'extra', 'in-librarie'];

export class Campanii {
  constructor(private db: PocketBase, private actor: Actor, private drept: 'none' | 'view' | 'edit') {}
  private vede() { if (this.drept === 'none') throw eroare('Nu ai acces la campanii. Administratorul îl poate da din Administrare → Drepturi pe rol.', 403); }
  private cereEdit() { if (this.drept !== 'edit') throw eroare('Nu ai dreptul să modifici campaniile. Administratorul îl poate da din Administrare → Drepturi pe rol.', 403); }
  async lista(): Promise<{ randuri: RandCampanie[]; poate: boolean }> {
    this.vede(); const [c, l, e] = await Promise.all([this.db.collection(C).getFullList<Rand>({ sort: '-updated', fields: 'id,titlu,client,client_ref,feluri,stare,updated,expand.autor.nume_complet,expand.autor.name', expand: 'autor', ...O }), this.db.collection(L).getFullList({ fields: 'campanie,stare', ...O }), this.db.collection(E).getFullList({ fields: 'campanie', ...O })]), nr = (x: Record<string, unknown>[]) => x.reduce<Map<string, number>>((m, y) => m.set(S(y.campanie), (m.get(S(y.campanie)) || 0) + 1), new Map()), nl = nr(l), ng = nr(l.filter(x => x.stare === 'gata')), ne = nr(e);
    return { randuri: c.map(r => ({ ...this.cap(r), locatii: nl.get(r.id) || 0, gata: ng.get(r.id) || 0, echipe: ne.get(r.id) || 0 })), poate: this.drept === 'edit' };
  }
  private cap(r: Rand) { const a = r.expand?.autor as Rand | undefined; return { id: r.id, titlu: S(r.titlu), client: S(r.client), client_ref: S(r.client_ref), feluri: lista(r.feluri) as RandCampanie['feluri'], stare: S(r.stare) as StareCampanie, updated: S(r.updated), autor_nume: S(a?.nume_complet || a?.name) }; }
  private async date(id: unknown): Promise<Date1> { this.vede(); return incarca(this.db, id); }
  private optiuni(r: Rand): Optiuni { const i = optiuniImplicite(), v = r.optiuni as Partial<Optiuni> | null; return v && typeof v === 'object' ? { ...i, ...v } : i; }
  private plan(r: Rand) { return planul(r); }
  async citeste(id: unknown): Promise<Campanie & { invechit: boolean }> { const d = await this.date(id), plan = this.plan(d.r); return { ...this.cap(d.r), note: S(d.r.note), campuri: campurile(d.r), lucrari: lucrarileCampaniei(d.r), cerere: S(d.r.cerere), incheiat_la: S(d.r.incheiat_la), revizie: Number(d.r.revizie) || 0, optiuni: this.optiuni(d.r), locatii: d.locatii, echipe: d.echipe, plan, invechit: !!plan && plan.amprenta !== amprenta(d), acceptat_la: S(d.r.acceptat_la), poate: this.drept === 'edit' }; }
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
      if (a === 'redeschide' && d.r.stare === 'incheiata') { b.collection(C).update(id, { stare: 'acceptata', incheiat_la: '', incheiat_de: null }); jurnal(b, this.actor, 'campanie', id, 'redeschis', 'Campanie redeschisă.'); await trimite(b); return this.citeste(id); }
      if (a === 'redeschide') { b.collection(C).update(id, { stare: 'lucru', acceptat_la: '', acceptat_de: null }); jurnal(b, this.actor, 'campanie', id, 'redeschis', 'Trasee redeschise.'); await trimite(b); return this.citeste(id); }
      if (d.r.stare === 'incheiata') throw eroare('Campania este încheiată. Redeschide-o ca să schimbi ceva.', 409); if (d.r.stare === 'acceptata' && !DUPA.includes(a)) throw eroare('Traseele sunt acceptate. Redeschide campania ca să schimbi ceva.', 409); let extra: Record<string, unknown> | null = null;
      if (a === 'locatii') extra = this.locatii(d, b, i); else if (a === 'sterge-locatii') this.stergeLocatii(d, b, i); else if (a === 'muta-locatie') this.mutaLocatie(d, b, i); else if (a === 'atribuie') this.atribuie(d, b, i); else if (a === 'echipa') await this.echipa(d, b, i); else if (a === 'din-librarie') await this.dinLibrarie(d, b, i); else if (a === 'in-librarie') { const e = this.gasesteEchipa(d, i.id); b.collection(E).update(e.id, { model: await this.inLibrarie(b, e) }); } else if (a === 'camp') extra = this.camp(d, b, i); else if (a === 'sterge-camp') this.stergeCamp(d, b, i); else if (a === 'extra') extra = this.extra(d, b, i); else if (a === 'pozitie') this.pozitie(d, b, i);
      else if (a === 'sterge-echipa') { const e = this.gasesteEchipa(d, i.id); b.collection(E).delete(e.id); } else if (a === 'genereaza') await this.genereaza(d, b, i); else if (a === 'planifica') this.planifica(d, b, i);
      else if (a === 'plecare') this.plecare(d, b, i); else if (a === 'lucrare') extra = this.lucrare(d, b, i); else if (a === 'sterge-lucrare') this.stergeLucrare(d, b, i); else if (a === 'lucrare-locatii') this.lucrareLocatii(d, b, i); else if (a === 'oferta') return this.oferta(d, i);
      else if (a === 'incheie') { if (d.r.stare !== 'acceptata') throw eroare('Acceptă întâi traseele.', 409); b.collection(C).update(id, { stare: 'incheiata', incheiat_la: new Date().toISOString(), incheiat_de: this.actor.id }); jurnal(b, this.actor, 'campanie', id, 'incheiat', 'Campanie încheiată.'); }
      else if (a === 'accepta') { const p = this.plan(d.r); if (!p || !Object.keys(p.echipe).length) throw eroare('Generează întâi traseele.'); if (p.amprenta !== amprenta(d)) throw eroare('Locațiile sau echipele s-au schimbat. Generează din nou traseele.', 409); b.collection(C).update(id, { stare: 'acceptata', acceptat_la: new Date().toISOString(), acceptat_de: this.actor.id }); jurnal(b, this.actor, 'campanie', id, 'acceptat', 'Trasee acceptate.'); } else throw eroare('Operație necunoscută.', 404);
      if (!['genereaza', 'planifica', 'accepta', ...DUPA].includes(a)) b.collection(C).update(id, { revizie: (Number(d.r.revizie) || 0) + 1 }); await trimite(b); return extra || this.citeste(id);
    });
  }
  // ---- Locații ----
  private harta() { cereHarta(); }
  private gaseste(d: Date1, id: unknown) { const l = d.locatii.find(x => x.id === id); if (!l) throw eroare('Locația nu mai există.', 404); return l; }
  /** Un grup de cel mult 40 de rânduri; rândurile greșite se întorc cu motivul, celelalte se salvează. */
  private locatii(d: Date1, b: Batch, i: Record<string, unknown>) {
    this.harta(); const randuri = lista(i.randuri); if (!randuri.length || randuri.length > 40) throw eroare('Trimite între una și 40 de locații.'); const gresite: { rand: number; mesaj: string }[] = [], ids: string[] = []; const implicite = Object.fromEntries(lucrarileCampaniei(d.r).filter(x => x.toate).map(x => [x.id, lucrareNoua(1)])); let ordine = d.locatii.length, negasite = 0; if (ordine + randuri.length > MAX_LOCATII) throw eroare(`O campanie poate avea cel mult ${MAX_LOCATII} de locații.`);
    randuri.forEach((r, n) => {
      try {
        const { coordonate, extra, ...f } = verificaLocatie(r), id = S((r as { id?: string }).id), veche = id ? this.gaseste(d, id) : null, c = citesteCoordonate(coordonate); if (f.echipa && !d.echipe.some(e => e.id === f.echipa)) f.echipa = '';
        const p = c ? { ...c, precizie: 'manual' } : veche && veche.precizie && veche.precizie !== 'manual' && veche.adresa === f.adresa ? { lat: veche.lat, lon: veche.lon, precizie: veche.precizie } : f.adresa ? gaseste(f.adresa) : null; if (!p) negasite++; const rand = { ...f, echipa: f.echipa || null, lat: p?.lat || 0, lon: p?.lon || 0, precizie: p?.precizie || '', ...(extra ? { extra: this.extraBun(d, extra) } : {}) };
        if (veche) { b.collection(L).update(veche.id, rand); ids.push(veche.id); } else { const nou = idNou(); b.collection(L).create({ id: nou, campanie: d.r.id, ordine: ++ordine, lucrari: implicite, ...rand }); ids.push(nou); }
      } catch (e) { gresite.push({ rand: n, mesaj: (e as Error).message }); }
    });
    if (randuri.length === 1 && gresite.length) throw eroare(gresite[0].mesaj); return { gresite, salvate: ids.length, negasite, ids };
  }
  private stergeLocatii(d: Date1, b: Batch, i: Record<string, unknown>) { const ids = new Set(lista(i.ids).map(String)), l = d.locatii.filter(x => ids.has(x.id)); if (!l.length) throw eroare('Alege locațiile.'); if (l.length > 150) throw eroare('Șterge cel mult 150 de locații odată.'); for (const x of l) b.collection(L).delete(x.id); }
  private mutaLocatie(d: Date1, b: Batch, i: Record<string, unknown>) { b.collection(L).update(this.gaseste(d, i.id).id, { ...punct(i), precizie: 'manual' }); }
  private atribuie(d: Date1, b: Batch, i: Record<string, unknown>) { const e = i.echipa ? this.gasesteEchipa(d, i.echipa) : null, ids = lista(i.ids).slice(0, 150); if (!ids.length) throw eroare('Alege locațiile.'); for (const x of ids) b.collection(L).update(this.gaseste(d, x).id, { echipa: e?.id || null }); }
  // ---- Echipe ----
  private gasesteEchipa(d: Date1, id: unknown) { const e = d.echipe.find(x => x.id === id); if (!e) throw eroare('Echipa nu mai există.', 404); return e; }
  private async echipa(d: Date1, b: Batch, i: Record<string, unknown>) {
    const veche = i.id ? this.gasesteEchipa(d, i.id) : null, f = dinFormular(i, veche); if (veche) { b.collection(E).update(veche.id, f); return; }
    this.loc(d, 1); const semn = semnLiber(d.echipe.map(e => e.semn)), culoare = culoareLibera(d.echipe.map(e => e.culoare)), e = { raza: 100, acoperire: 'raza', pozata: false, ...f }; b.collection(E).create({ campanie: d.r.id, semn, culoare, ...e, model: i.librarie === true ? await this.inLibrarie(b, { nume: '', persoane: [], oameni: 1, sef: '', telefon: '', baza: '', lat: 0, lon: 0, judete: [], zona: [], ...e, id: '', semn, culoare, model: '' } as unknown as Echipa) : '' });
  }
  private loc(d: Date1, n: number) { if (d.echipe.length + n > MAX_ECHIPE) throw eroare(`O campanie poate avea cel mult ${MAX_ECHIPE} de echipe.`); }
  private pozitie(d: Date1, b: Batch, i: Record<string, unknown>) { const e = this.gasesteEchipa(d, i.id); b.collection(E).update(e.id, dinHarta(i, e)); }
  private async dinLibrarie(d: Date1, b: Batch, i: Record<string, unknown>) {
    const l = await echipeleLibrariei(this.db), ids = [...new Set(lista(i.ids).map(String))], alese = l.filter(x => ids.includes(x.id) && !d.echipe.some(e => e.model === x.id)), semne = d.echipe.map(e => e.semn), culori = d.echipe.map(e => e.culoare); if (!alese.length) throw eroare('Alege echipele din librărie.'); this.loc(d, alese.length);
    for (const x of alese) { const semn = semnLiber(semne), culoare = x.culoare && !culori.includes(x.culoare) ? x.culoare : culoareLibera(culori); semne.push(semn); culori.push(culoare); b.collection(E).create({ campanie: d.r.id, semn, culoare, ...copie(x), model: x.id }); }
  }
  /** Echipa din campanie ajunge în librărie sau își actualizează datele de acolo. Întoarce rândul din librărie. */
  private async inLibrarie(b: Batch, e: Echipa): Promise<string> {
    const l = await echipeleLibrariei(this.db), x = l.find(y => y.id === e.model); if (x) { b.collection(LIB).update(x.id, copie(e)); return x.id; } if (l.length >= MAX_LIBRARIE) throw eroare(`Librăria poate avea cel mult ${MAX_LIBRARIE} de echipe.`);
    const id = idNou(); b.collection(LIB).create({ id, semn: semnLiber(l.map(y => y.semn)), culoare: culoareLibera(l.map(y => y.culoare)), ...copie(e), autor: this.actor.id || null }); return id;
  }
  // ---- Informații proprii la locații ----
  /** Un nume scris la fel este același câmp, ca un import reluat să nu-l dubleze. */
  private camp(d: Date1, b: Batch, i: Record<string, unknown>) {
    const l = campurile(d.r); if (i.id) { const x = l.find(y => y.id === i.id); if (!x) throw eroare('Câmpul nu mai există.', 404); const nume = i.nume === undefined ? x.nume : verifica(numeCamp, i.nume); if (l.some(y => y.id !== x.id && normalizeaza(y.nume) === normalizeaza(nume))) throw eroare(`Există deja un câmp „${nume}”.`, 409); b.collection(C).update(d.r.id, { campuri: l.map(y => y.id === x.id ? { ...y, nume, client: i.client === undefined ? y.client : i.client === true } : y) }); return { ids: [x.id] }; }
    const noi: CampCampanie[] = [], ids = lista(i.nume_noi).map(v => { const nume = verifica(numeCamp, v), ex = [...l, ...noi].find(y => normalizeaza(y.nume) === normalizeaza(nume)); if (ex) return ex.id; const n = { id: idNou(), nume, client: true }; noi.push(n); return n.id; }); if (!ids.length) throw eroare('Scrie numele informației.'); if (l.length + noi.length > MAX_CAMPURI) throw eroare(`O campanie poate avea cel mult ${MAX_CAMPURI} de câmpuri proprii.`); b.collection(C).update(d.r.id, { campuri: [...l, ...noi] }); return { ids };
  }
  private stergeCamp(d: Date1, b: Batch, i: Record<string, unknown>) { const l = campurile(d.r); if (!l.some(x => x.id === i.id)) throw eroare('Câmpul nu mai există.', 404); b.collection(C).update(d.r.id, { campuri: l.filter(x => x.id !== i.id) }); }
  private extraBun(d: Date1, v: unknown) { const ale = new Set(campurile(d.r).map(x => x.id)); return Object.fromEntries(Object.entries(verificaExtra(v)).filter(([k]) => ale.has(k))); }
  /** Completează informațiile proprii ale locațiilor care există deja; celelalte valori rămân. */
  private extra(d: Date1, b: Batch, i: Record<string, unknown>) { const l = lista(i.randuri) as { id: string; extra?: unknown }[]; if (!l.length || l.length > 100) throw eroare('Trimite între una și 100 de locații.'); for (const x of l) { const v = this.gaseste(d, x.id); b.collection(L).update(v.id, { extra: this.extraBun(d, { ...v.extra, ...verificaExtra(x.extra) }) }); } return { salvate: l.length }; }
  // ---- Trasee ----
  private grupe(d: Date1) { const a = acoperire(d.locatii, d.echipe); return d.echipe.filter(e => e.pozata).map(e => ({ e, l: d.locatii.filter(x => a.echipa.get(x.id) === e.id && x.stare !== 'gata') })).filter(g => g.l.length); }
  private async distante(d: Date1) { this.harta(); const g = this.grupe(d); if (!g.length) throw eroare('Nicio echipă nu acoperă vreo locație. Pune echipele pe hartă și mărește ce acoperă ele.'); return calculeaza(g.map(x => [x.e, ...x.l])); }
  private calcul(e: Echipa, l: Locatie[], o: Optiuni, s?: Specificatie[]): PlanEchipa { return planEchipa({ locuri: l.map(x => ({ id: x.id, de_la: x.de_la, pana_la: x.pana_la, durata: x.durata })), d: distanta(new Map<string, Punct2>([['', e], ...l.map(x => [x.id, x] as const)])), o, oameni: e.oameni, externa: e.externa }, s); }
  private scrie(d: Date1, b: Batch, optiuni: Optiuni, echipe: Record<string, PlanEchipa>) { b.collection(C).update(d.r.id, { optiuni, plan: { optiuni, echipe, amprenta: amprenta(d), la: new Date().toISOString() } satisfies Plan, revizie: (Number(d.r.revizie) || 0) + 1 }); }
  private async genereaza(d: Date1, b: Batch, i: Record<string, unknown>) {
    this.harta(); const o = verifica(verificaOptiuni, i.optiuni), g = this.grupe(d), echipe: Record<string, PlanEchipa> = {}; if (!g.length) throw eroare('Nicio echipă nu acoperă vreo locație. Pune echipele pe hartă și mărește ce acoperă ele.'); for (const x of g) { echipe[x.e.id] = this.calcul(x.e, x.l, o); await new Promise(r => setImmediate(r)); } this.scrie(d, b, o, echipe);
  }
  /** Traseele aranjate de mână. O locație trasă la altă echipă rămâne a ei și la următorul calcul. */
  private planifica(d: Date1, b: Batch, i: Record<string, unknown>) {
    this.harta(); const p = this.plan(d.r); if (!p || p.amprenta !== amprenta(d) || Number(i.revizie) !== (Number(d.r.revizie) || 0)) throw eroare('Campania s-a schimbat între timp. Am reîncărcat datele; încearcă din nou.', 409);
    const primite = (i.echipe && typeof i.echipe === 'object' ? i.echipe : {}) as Record<string, unknown>, nou: Record<string, Specificatie[]> = Object.fromEntries(Object.entries(p.echipe).map(([e, x]) => [e, x.trasee.map(specificatie)])), schimbate = new Set<string>();
    for (const [e, x] of Object.entries(primite)) { this.gasesteEchipa(d, e); if (!d.echipe.find(y => y.id === e)!.pozata) throw eroare('Pune întâi echipa pe hartă.'); schimbate.add(e); nou[e] = lista(x).map(t => ({ opriri: lista((t as Specificatie)?.opriri).map(String), zi_noua: lista((t as Specificatie)?.zi_noua).map(String), ...mentiuni(t as Specificatie) })).filter(t => t.opriri.length); }
    const inainte = new Set(Object.values(p.echipe).flatMap(x => x.trasee.flatMap(t => t.opriri))), acum = Object.values(nou).flatMap(t => t.flatMap(x => x.opriri)); if (acum.length !== inainte.size || new Set(acum).size !== acum.length || acum.some(x => !inainte.has(x))) throw eroare('Lista opririlor nu se potrivește cu locațiile campaniei.');
    const a = acoperire(d.locatii, d.echipe); for (const [e, t] of Object.entries(nou)) for (const x of t.flatMap(y => y.opriri)) if (a.echipa.get(x) !== e) { const l = this.gaseste(d, x); l.echipa = e; b.collection(L).update(x, { echipa: e }); }
    const echipe: Record<string, PlanEchipa> = {}; for (const e of d.echipe) { const t = nou[e.id]; if (!t?.length) continue; const ids = new Set(t.flatMap(x => x.opriri)); echipe[e.id] = schimbate.has(e.id) || !p.echipe[e.id] ? this.calcul(e, d.locatii.filter(l => ids.has(l.id)), p.optiuni, t) : p.echipe[e.id]; } this.scrie(d, b, p.optiuni, echipe);
  }
  /** Ziua plecării și mențiunea pentru echipă, pe un traseu. Cele deja începute rămân la datele lor. */
  private plecare(d: Date1, b: Batch, i: Record<string, unknown>) {
    this.harta(); const e = this.gasesteEchipa(d, i.echipa), p = this.plan(d.r), pe = p?.echipe[e.id], nr = Number(i.traseu), t = pe?.trasee[nr]; if (!p || !pe || !t || p.amprenta !== amprenta(d) || Number(i.revizie) !== (Number(d.r.revizie) || 0)) throw eroare('Campania s-a schimbat între timp. Am reîncărcat datele; încearcă din nou.', 409);
    const incepute = new Set(traseeleEchipei(p, e, d.locatii).filter(x => x.inceput).map(x => x.i)), m = mentiuni({ fixata: S(i.data), nota: S(i.nota) }); if (S(i.data) && !m.fixata) throw eroare('Alege ziua plecării.'); if (incepute.has(nr) && S(i.data) !== t.zile[0].data && S(i.data) !== (t.fixata || '')) throw eroare('Echipa a început deja acest traseu; ziua plecării nu se mai schimbă.', 409);
    const s = pe.trasee.map((x, k): Specificatie => k === nr ? { opriri: x.opriri, zi_noua: x.zi_noua, ...m } : { ...specificatie(x), ...(incepute.has(k) ? { fixata: x.zile[0].data } : {}) }), ids = new Set(s.flatMap(x => x.opriri)), vechi = t.zile[0].data, nou = this.calcul(e, d.locatii.filter(l => ids.has(l.id)), p.optiuni, s); this.scrie(d, b, p.optiuni, { ...p.echipe, [e.id]: nou });
    if (nou.trasee[nr].zile[0].data !== vechi) jurnal(b, this.actor, 'campanie', d.r.id, 'plecare', `Echipa ${e.semn}, traseul ${nr + 1}: plecare ${vechi} → ${nou.trasee[nr].zile[0].data}.`);
  }
  // ---- Lucrări ----
  private gasesteLucrarea(d: Date1, id: unknown) { const l = lucrarileCampaniei(d.r), x = l.find(y => y.id === id); if (!x) throw eroare('Lucrarea nu mai există.', 404); return { l, x }; }
  /** Una sau mai multe lucrări noi, ori schimbarea uneia. Pe locații se pun separat, în grupe. */
  private lucrare(d: Date1, b: Batch, i: Record<string, unknown>) {
    const l = lucrarileCampaniei(d.r); let ids: string[], nou: LucrareCampanie[]; if (i.id) { const { x } = this.gasesteLucrarea(d, i.id), v = { id: x.id, ...verifica(verificaLucrare, i) }; ids = [x.id]; nou = l.map(y => y.id === x.id ? v : y); }
    else { const r = lista(i.randuri); if (!r.length || l.length + r.length > 100) throw eroare(r.length ? 'O campanie poate avea cel mult 100 de lucrări.' : 'Scrie ce este de făcut.'); const noi = r.map(x => ({ id: idNou(), ...verifica(verificaLucrare, x) })); ids = noi.map(x => x.id); nou = [...l, ...noi]; } b.collection(C).update(d.r.id, { lucrari: nou }); return { ids };
  }
  private stergeLucrare(d: Date1, b: Batch, i: Record<string, unknown>) { const { l, x } = this.gasesteLucrarea(d, i.id); b.collection(C).update(d.r.id, { lucrari: l.filter(y => y.id !== x.id) }); }
  private lucrareLocatii(d: Date1, b: Batch, i: Record<string, unknown>) {
    const { x } = this.gasesteLucrarea(d, i.lucrare), pune = lista(i.pune) as { id: string; cant?: unknown }[], scoate = lista(i.scoate).map(String), noi = new Map<string, Record<string, LucrareLocatie>>(); if (!pune.length && !scoate.length) throw eroare('Alege locațiile.'); if (pune.length + scoate.length > 150) throw eroare('Trimite cel mult 150 de locații odată.');
    for (const p of pune) { const l = this.gaseste(d, p.id), cant = verifica(cantitate, p.cant), v = l.lucrari[x.id]; if (v?.cant !== cant) noi.set(l.id, { ...l.lucrari, [x.id]: v ? { ...v, cant } : lucrareNoua(cant) }); }
    for (const id of scoate) { const l = this.gaseste(d, id), r = { ...l.lucrari }; delete r[x.id]; noi.set(id, r); } for (const [id, lucrari] of noi) b.collection(L).update(id, { lucrari });
  }
  // ---- Ofertă ----
  /** Cererile deschise ale clientului, ca oferta să poată merge pe una existentă. */
  async cereriDeschise(id: unknown) { const d = await this.date(id), f = idValid(d.r.client_ref) ? this.db.filter('client_ref={:c}', { c: d.r.client_ref }) : this.db.filter('client={:c}', { c: d.r.client }); return { randuri: (await this.db.collection('cereri').getList<Rand>(1, 30, { filter: `${f} && stare!="acceptata" && stare!="refuzata" && stare!="anulata"`, sort: '-created', fields: 'id,numar,titlu', ...O })).items.map(r => ({ id: r.id, numar: S(r.numar), titlu: S(r.titlu) })) }; }
  /** Costurile campaniei trec într-o ofertă în pregătire. Articolele adăugate de mână în ofertă rămân. */
  private async oferta(d: Date1, i: Record<string, unknown>) {
    if (!are(this.actor, ...COMERCIAL)) throw eroare('Oferta se pregătește de vânzări sau de directorul de producție.', 403); const camp = { lucrari: lucrarileCampaniei(d.r), locatii: d.locatii, plan: this.plan(d.r) }, deplasare = cat(i.deplasare || 0, 'Prețul deplasării'), linii = liniiOferta(camp, deplasare); if (!linii.length) throw eroare('Scrie lucrările sau generează traseele, ca oferta să aibă ce cuprinde.');
    const cereri = new Cereri(this.db, this.actor); let cerere = S(d.r.cerere) || (idValid(i.cerere) ? i.cerere : ''); if (cerere && !await this.db.collection('cereri').getOne(cerere, O).catch(() => null)) cerere = '';
    if (!cerere) { const n = d.locatii.length, detalii = [`${d.r.titlu}: ${n === 1 ? 'o locație' : `${n} locații`}.`, ...linii.filter(x => x.id !== DEPLASARE).map(x => `${x.nume}: ${x.cantitate} ${x.um}`), S(d.r.note)].filter(Boolean).join('\n'); cerere = (await cereri.creeaza({ titlu: d.r.titlu, client: d.r.client, client_ref: d.r.client_ref, tipologii: ['Campanie'], sursa: 'altul', detalii, deadline_tip: 'tbd', sursa_pret: 'vanzari' })).id; }
    if (cerere !== S(d.r.cerere)) await this.db.collection(C).update(d.r.id, { cerere }, O); const { id } = await cereri.ofertaNoua(cerere), o = await this.db.collection('oferte').getOne<Rand>(id, O), vechi = lista(o.linii) as LinieOferta[], ale = new Set([...camp.lucrari.map(x => x.id), DEPLASARE]), curs = o.moneda === 'EUR' ? Number(o.curs) : 1; if (!(curs > 0)) throw eroare('Oferta este în EUR și nu are curs. Completează cursul în ofertă, apoi încearcă din nou.', 409);
    const in_ = (n: number) => Math.round(n / curs * 100) / 100, noi = linii.map(x => { const v = vechi.find(y => y.id === x.id); return { ...x, pret: in_(x.pret) || v?.pret || 0, cost: in_(x.cost || 0) }; }), rest = vechi.filter(x => !ale.has(x.id) && !(Number(o.versiune) === 1 && !(x.pret > 0) && vechi.length === 1 && x.nume === d.r.titlu)), toate = [...noi, ...rest]; await cereri.salveazaOferta(id, { linii: toate, cota_tva: o.cota_tva, moneda: o.moneda, curs: o.curs, conditii: o.conditii, valabila_pana: o.valabila_pana, versiune: o.versiune });
    return { cerere, oferta: id, total: totaluriOferta(toate, Number(o.cota_tva)).net };
  }
  // ---- Pe teren ----
  async teren(id: unknown, adresa: TerenCampanie['adresa']): Promise<TerenCampanie> { const d = await this.date(id), [p, a] = await Promise.all([pozele(this.db, d.r.id), this.drept === 'edit' ? accesele(this.db, d) : []]); return { poze: p.map(poza), acces: a, adresa }; }
  async acces(id: string, a: string, i: Record<string, unknown>) { this.cereEdit(); return peRand(`campanie:${cere(id, 'Campania')}`, async () => actiuneAcces(this.db, this.actor, await this.date(id), a, i)); }
  /** Campaniile în care contul este pus într-o echipă, cu traseele acceptate. */
  async mele() {
    const et = await etichetele(this.db, this.actor.id), e = et.size ? (await this.db.collection(E).getFullList<Rand>({ filter: 'campanie.stare="acceptata"', expand: 'campanie', ...O })).filter(x => lista(x.persoane).some(p => et.has(String(p)))) : []; return { randuri: await Promise.all(e.map(async x => { const c = x.expand!.campanie as unknown as Rand, d = await incarca(this.db, c.id), ids = aleEchipei(d, x.id), l = d.locatii.filter(y => ids.has(y.id)); return { id: c.id, echipa: x.id, titlu: S(c.titlu), client: S(c.client), semn: S(x.semn), culoare: S(x.culoare), locatii: l.length, gata: l.filter(y => y.stare === 'gata').length, prima: planul(c)?.echipe[x.id]?.rezumat.prima || '' }; })) };
  }
  /** Echipa în care este pus contul. Cine are drept pe campanii poate deschide ecranul oricărei echipe. */
  private async echipaTeren(id: unknown, ceruta: unknown) { const d = await incarca(this.db, id), a_mea = echipaMea(d.echipe, await etichetele(this.db, this.actor.id)), e = d.echipe.find(x => x.id === ceruta); if (a_mea && (!e || e.id === a_mea.id || this.drept === 'none')) return { e: a_mea, membru: true }; if (e && this.drept !== 'none') return { e, membru: false }; throw eroare('Nu ești pus în nicio echipă a acestei campanii.', 403); }
  async vedereEchipa(id: string, echipa: unknown) { const { e, membru } = await this.echipaTeren(id, echipa); return { ...await vedereEchipa(this.db, id, e.id, this.actor.id), poate: membru || this.drept === 'edit' }; }
  async lucru(id: string, a: string, i: Record<string, unknown>, fisiere: File[]) { const echipa = this.drept === 'edit' ? '' : await this.echipaTeren(id, '').then(x => x.e.id); return actiuneTeren(this.db, { actor: this.actor, echipa }, id, a, i, fisiere); }
  async fisier(id: string, p: unknown, mic: boolean) { const ale = this.drept === 'none' ? await this.echipaTeren(id, '').then(async x => ({ e: x.e.id, l: aleEchipei(await incarca(this.db, id), x.e.id) })) : null; return fisierPoza(this.db, id, p, mic, r => !ale || r.echipa === ale.e || ale.l.has(S(r.locatie))); }
  /** Liniile de pe hartă ale unei echipe, câte una pentru fiecare traseu. */
  async linii(id: unknown, e: unknown) { const d = await this.date(id), p = this.plan(d.r)?.echipe[S(e)], baza = d.echipe.find(x => x.id === e); this.harta(); if (!p || !baza) return { linii: [] }; const linii: [number, number][][] = []; for (const t of p.trasee) { const o = t.opriri.map(x => d.locatii.find(l => l.id === x)).filter((x): x is Locatie => !!x && peHarta(x)), c = [baza, ...o, baza], l: [number, number][] = []; for (let i = 1; i < c.length; i++) { const r = traseu([c[i - 1], c[i]]); l.push(...(r?.linie || [[c[i - 1].lon, c[i - 1].lat], [c[i].lon, c[i].lat]] as [number, number][])); await new Promise(z => setImmediate(z)); } linii.push(subtiaza(l)); } return { linii }; }
}
/** Păstrează forma drumului la aproximativ 30 m, ca un traseu lung să se încarce repede. */
function subtiaza(l: [number, number][]): [number, number][] { const r: [number, number][] = []; for (const [i, p] of l.entries()) { const u = r[r.length - 1]; if (!u || i === l.length - 1 || Math.abs(u[0] - p[0]) + Math.abs(u[1] - p[1]) > 4e-4) r.push(p); } return r; }
const lucrareNoua = (cant: number): LucrareLocatie => ({ cant, gata: false, de: '', la: '' });
const mentiuni = (t?: Pick<Specificatie, 'fixata' | 'nota'>) => { const fixata = S(t?.fixata), nota = text(t?.nota, 1000); return { ...(/^20\d{2}-\d{2}-\d{2}$/.test(fixata) && !Number.isNaN(Date.parse(`${fixata}T12:00:00Z`)) ? { fixata } : {}), ...(nota ? { nota } : {}) }; };
