import type PocketBase from 'pocketbase';
import { adresaComenzii } from '@/lib/logistica';
import { machinesForOperator, type MachineTag } from '@/lib/machineCalendar';
import { esteMontaj, FAZE, felurile, locDin, verificaLoc, STATUS_MONTAJ, verificaMontaj, zileMontaj, type DeLuat, type Faza, type Lucrare, type Montaj, type MontajForm, type PozaMontaj, type RandMontaj, type StareMontaj } from '@/lib/montaje';
import { anunta, cere, cod, eroare, idNou, idValid, jurnal, lista, peRand, text, trimite, type Actor, type Batch, type Rand } from '../comercial/nucleu';
import { adresaPunctului } from '../harta';
import { releveuLegat } from '../surveyJobsService';
import { WorkflowIssuesService } from '../workflowIssuesService';

const O = { requestKey: null }, M = 'montaje', P = 'montaje_poze', link = (id: string) => `/montaje?id=${id}`;
const CAMPURI = ['comanda_mama', 'feluri', 'adresa', 'contact_nume', 'contact_telefon', 'data', 'pana_la', 'ora_start', 'ora_stop', 'in_calendar', 'responsabil', 'lucrari', 'scule', 'materiale', 'detalii'] as const;
const sau = (db: PocketBase, camp: string, l: string[]) => l.map(id => db.filter(`${camp}={:id}`, { id })).join(' || ');
/** Cererile foarte lungi se împart, ca filtrul să rămână scurt. */
async function dupaId(db: PocketBase, colectie: string, camp: string, iduri: string[], x: Record<string, unknown> = {}) { const u = [...new Set(iduri.filter(Boolean))], r: Rand[] = []; for (let i = 0; i < u.length; i += 60) r.push(...await db.collection(colectie).getFullList<Rand>({ filter: sau(db, camp, u.slice(i, i + 60)), ...x, ...O })); return r; }
type Ale = { persoane: string[]; departamente: string[] };

export class Montaje {
  constructor(private db: PocketBase, private actor: Actor, private drept: 'none' | 'view' | 'edit') {}
  private ale?: Promise<Ale>;
  /** Etichetele de persoană și departamentele contului: pe ele se pun lucrările în toată aplicația. */
  private mele() {
    if (!this.actor.id) return Promise.resolve<Ale>({ persoane: [], departamente: [] }); // serverul, când scrie dosarul montajului
    return this.ale ??= (async () => { const [t, u] = await Promise.all([this.db.collection('global_tags').getFullList<Rand>({ expand: 'linked_operators', ...O }), this.db.collection('users').getOne(this.actor.id, O)]); return { persoane: t.filter(x => x.tip === 'persoana' && lista([x.user_associated].flat()).includes(this.actor.id)).flatMap(x => [x.nume as string, x.id]), departamente: machinesForOperator(t.filter(x => x.tip === 'utilaj') as unknown as MachineTag[], this.actor.id, lista(u.assigned_machines).map(String)) }; })();
  }
  private cereEdit() { if (this.drept !== 'edit') throw eroare('Nu ai dreptul să modifici montajele. Administratorul îl poate da din Administrare → Drepturi pe rol.', 403); }
  private async pus(c: Rand) { const a = await this.mele(); return lista(c.tags_persoane).some(t => a.persoane.includes(String(t))) || lista(c.tags_utilaje).some(t => a.departamente.includes(String(t).trim())); }
  private async gaseste(id: unknown) {
    if (!esteMontaj(id)) throw eroare('Montajul nu există.', 404);
    const m = (await this.db.collection(M).getList<Rand>(1, 1, { filter: this.db.filter('comanda={:id}', { id }), expand: 'comanda', ...O })).items[0], c = m?.expand?.comanda as Rand | undefined; if (!m || !c) throw eroare('Montajul nu există sau a fost șters.', 404);
    const meu = await this.pus(c); if (this.drept === 'none' && !meu && m.autor !== this.actor.id) throw eroare('Nu ești pus pe acest montaj.', 403); return { m, c, meu };
  }
  /** Lucrul la fața locului: cine este pus pe montaj sau cine are drept de modificare. */
  private async lucru(id: unknown) { const x = await this.gaseste(id); if (!x.meu && this.drept !== 'edit') throw eroare('Numai echipa montajului poate face asta.', 403); return x; }
  private async randuri(l: { m: Rand; c: Rand; meu: boolean }[]): Promise<RandMontaj[]> {
    const ids = l.map(x => x.c.id), [opriri, masini, mame, probleme] = await Promise.all([dupaId(this.db, 'transport_program_entries', 'comanda_id', ids, { fields: 'comanda_id,vehicle_id,data' }), this.db.collection('transport_vehicles').getFullList({ fields: 'id,alias,nume,nr_inmatriculare', ...O }), dupaId(this.db, 'comenzi', 'id', l.map(x => String(x.m.comanda_mama || '')), { fields: 'id,titlu,client,numar,ibee_id' }), this.problemele(l.map(x => x.m.id))]);
    return l.map(({ m, c, meu }) => {
      const masina = this.masina(m, opriri), v = masini.find(x => x.id === masina), mama = mame.find(x => x.id === m.comanda_mama);
      return { id: c.id, client: String(c.client || ''), client_ref: String(c.client_ref || ''), titlu: String(c.titlu || ''), prioritate: String(c.prioritate || ''), persoane: lista(c.tags_persoane).map(String), departamente: lista(c.tags_utilaje).map(String), ...Object.fromEntries(['adresa', 'contact_nume', 'contact_telefon', 'data', 'pana_la', 'ora_start', 'ora_stop', 'responsabil', 'comanda_mama'].map(k => [k, String(m[k] || '')])), feluri: felurile(m), in_calendar: !!m.in_calendar, lucrari: lista(m.lucrari) as Lucrare[], stare: m.stare as StareMontaj, masina, masina_nume: v ? String(v.alias || v.nume || v.nr_inmatriculare) : '', mama_nume: mama ? [mama.ibee_id || mama.numar, mama.titlu].filter(Boolean).join(' · ') : '', probleme: probleme.filter(p => p.montaj === m.id && p.problema === 'deschisa').length, al_meu: meu } as RandMontaj;
    });
  }
  /** Programul mașinilor din Logistică hotărăște; mașina aleasă înainte de dată rămâne pe montaj. */
  private masina(m: Rand, opriri: Rand[]) { const o = opriri.filter(x => x.comanda_id === m.comanda); return o.length ? String((o.find(x => String(x.data).slice(0, 10) === m.data) || o[0]).vehicle_id || '') : m.data ? '' : String(m.masina || ''); }
  /** O problemă este și în „Probleme și blocaje”; acolo se vede dacă a fost rezolvată. */
  private async problemele(montaje: string[]) {
    const p = (await dupaId(this.db, P, 'montaj', montaje, { fields: 'id,montaj,faza,problema' })).filter(x => x.faza === 'problema' && x.problema === 'deschisa'), i = await dupaId(this.db, 'workflow_issues', 'id', p.map(x => x.id), { fields: 'id,state' });
    return p.map(x => ({ id: x.id, montaj: String(x.montaj), problema: i.find(y => y.id === x.id)?.state === 'resolved' ? 'rezolvata' : 'deschisa' }));
  }
  async lista(q: { comanda?: string; mele?: boolean; terminate?: boolean; cauta?: string }) {
    const db = this.db, luna = new Date(Date.now() - 60 * 864e5).toISOString().replace('T', ' '), f: string[] = [];
    if (q.comanda) { cere(q.comanda, 'Comanda'); f.push(db.filter('comanda_mama={:c}', { c: q.comanda })); } else f.push(q.terminate ? 'stare="terminat"' : q.cauta ? 'id!=""' : db.filter('(stare!="terminat" || terminat_la>={:luna})', { luna }));
    if (q.cauta) f.push(db.filter('(comanda.titlu~{:q} || comanda.client~{:q} || adresa~{:q} || contact_nume~{:q})', { q: text(q.cauta, 100) }));
    const r = (q.comanda ? await db.collection(M).getFullList<Rand>({ filter: f.join(' && '), sort: 'data', expand: 'comanda', ...O }) : q.terminate || q.cauta ? (await db.collection(M).getList<Rand>(1, 200, { filter: f.join(' && '), sort: '-data', expand: 'comanda', ...O })).items : await db.collection(M).getFullList<Rand>({ filter: f.join(' && '), sort: 'data', expand: 'comanda', ...O })).filter(m => m.expand?.comanda);
    const cu = await Promise.all(r.map(async m => ({ m, c: m.expand!.comanda as unknown as Rand, meu: await this.pus(m.expand!.comanda as unknown as Rand) })));
    return { randuri: await this.randuri(cu.filter(x => x.meu || !q.mele && (this.drept !== 'none' || x.m.autor === this.actor.id))), poate: this.drept === 'edit' };
  }
  async citeste(id: unknown): Promise<Montaj> {
    const x = await this.gaseste(id), { m, c, meu } = x, [r] = await this.randuri([x]), [poze, prob, cal, oameni] = await Promise.all([this.db.collection(P).getFullList<Rand>({ filter: this.db.filter('montaj={:m}', { m: m.id }), sort: 'created', ...O }), this.problemele([m.id]), this.db.collection('calendar_entries').getFullList({ filter: this.db.filter('comanda={:c}', { c: c.id }), fields: 'day', ...O }), dupaId(this.db, 'users', 'id', [m.pornit_de, m.terminat_de].map(v => String(v || '')), { fields: 'id,nume_complet,name' })]);
    const nume = (u: unknown) => { const o = oameni.find(y => y.id === u); return o ? String(o.nume_complet || o.name || '') : ''; };
    return { ...r, scule: lista(m.scule) as DeLuat[], materiale: lista(m.materiale) as DeLuat[], detalii: String(m.detalii || ''), revizie: Number(m.revizie) || 0, observatii: String(m.observatii || ''), pornit_la: String(m.pornit_la || ''), pornit_de: nume(m.pornit_de), pornit_loc: locDin(m, 'pornit_'), releveu: m.releveu && await this.db.collection('comenzi').getOne(String(m.releveu), { fields: 'id', ...O }).catch(() => null) ? String(m.releveu) : '', terminat_la: String(m.terminat_la || ''), terminat_de: nume(m.terminat_de), semnatar: String(m.semnatar || ''), semnat_la: String(m.semnat_la || ''), autor: String(m.autor || ''), zile_calendar: [...new Set(cal.map(e => String(e.day)))].sort(), poate: { edita: this.drept === 'edit', lucra: meu || this.drept === 'edit' },
      poze: poze.map((p): PozaMontaj => ({ id: p.id, faza: p.faza as Faza, foto: !!p.foto, nota: String(p.nota || ''), problema: p.faza !== 'problema' ? '' : p.problema === 'rezolvata' ? 'rezolvata' : (prob.find(y => y.id === p.id)?.problema || 'deschisa') as 'deschisa', autor: String(p.autor || ''), autor_nume: String(p.autor_nume || ''), created: String(p.created), loc: locDin(p), facuta_la: String(p.facuta_la || ''), nume: String(p.nume || ''), fisier: !!p.fisier })) };
  }
  /** Ce se știe deja din comandă: clientul, adresa de montaj, persoana de contact și articolele. */
  async dinComanda(id: unknown) {
    this.cereEdit(); const c = await this.db.collection('comenzi').getOne<Rand>(cere(id, 'Comanda'), { expand: 'client_ref,cerere_ref', ...O }).catch(() => { throw eroare('Comanda nu există.', 404); }), a = await this.db.collection('comenzi_articole').getFullList<Rand>({ filter: this.db.filter('comanda={:c} && exclus!=true', { c: c.id }), sort: 'ordine', ...O }), cl = c.expand?.client_ref as Rand | undefined, ce = c.expand?.cerere_ref as Rand | undefined;
    return { comanda_mama: c.id, mama_nume: [c.ibee_id || c.numar, c.titlu].filter(Boolean).join(' · '), client: String(c.client || ''), client_ref: String(c.client_ref || ''), titlu: `Montaj ${String(c.titlu || '')}`.slice(0, 200), adresa: c.montaj ? adresaComenzii(c) : String(cl?.adresa || ''), contact_nume: String(ce?.contact || cl?.persoana_contact || ''), contact_telefon: ce?.contact && ce.contact !== cl?.persoana_contact ? '' : String(cl?.telefon || ''), prioritate: String(c.prioritate || ''), lucrari: a.map(x => ({ id: x.id, text: String(x.nume || ''), cantitate: `${String(x.cantitate ?? '').replace('.', ',')} ${String(x.um || '')}`.trim(), gata: false })) };
  }
  private async agentul(mama: Rand | null) { if (mama?.agent_vanzari_ref) return String(mama.agent_vanzari_ref); return (await this.db.collection('agenti_vanzari').getList(1, 1, { filter: this.db.filter('user_account={:u}', { u: this.actor.id }), fields: 'id', ...O })).items[0]?.id || ''; }
  private async conturi(persoane: string[], departamente: string[] = []) { const t = await this.db.collection('global_tags').getFullList<Rand>({ expand: 'linked_operators', ...O }); return [...new Set([...t.filter(x => x.tip === 'persoana' && (persoane.includes(String(x.nume)) || persoane.includes(x.id))).flatMap(x => [x.user_associated].flat().map(String)), ...t.filter(x => x.tip === 'utilaj' && departamente.includes(String(x.nume))).flatMap(x => lista(x.expand?.linked_operators).map(o => String((o as Rand).user_associated || '')))])].filter(Boolean); }
  async salveaza(id: string | null, i: Record<string, unknown>) {
    this.cereEdit(); let f: MontajForm; try { f = verificaMontaj(i); } catch (e) { throw eroare((e as Error).message); }
    const cheie = id ? '' : text(i.cheie, 20); if (!id && !/^[a-z0-9]{12}$/.test(cheie)) throw eroare('Formularul nu este valid. Închide-l și deschide-l din nou.'); const comanda = id || `mtj${cheie}`;
    return peRand(`montaj:${comanda}`, async () => {
      const vechi = id ? await this.gaseste(id) : null; if (!id) { const ex = await this.db.collection(M).getList(1, 1, { filter: this.db.filter('comanda={:c}', { c: comanda }), fields: 'autor', ...O }); if (ex.items[0]) { if (ex.items[0].autor !== this.actor.id) throw eroare('Formularul nu este valid.'); return { id: comanda }; } }
      if (vechi && Number(i.revizie) !== (Number(vechi.m.revizie) || 0)) throw eroare('Montajul a fost modificat între timp de un coleg. Redeschide-l și refă schimbarea.', 409);
      const mama = f.comanda_mama ? await this.db.collection('comenzi').getOne<Rand>(f.comanda_mama, O).catch(() => null) : null; if (f.comanda_mama && (!mama || esteMontaj(mama.id))) throw eroare('Comanda legată nu mai există.'); if (f.client_ref && !await this.db.collection('clienti').getOne(f.client_ref, O).catch(() => null)) f.client_ref = ''; if (f.masina) await this.db.collection('transport_vehicles').getOne(f.masina, O).catch(() => { throw eroare('Mașina aleasă nu mai există.'); });
      // Bifele puse între timp de echipă rămân: formularul schimbă numai ce este de făcut.
      if (vechi) for (const k of ['lucrari', 'scule', 'materiale'] as const) { const v = new Map((lista(vechi.m[k]) as Lucrare[]).map(x => [x.id, x])); f[k] = f[k].map(x => { const a = v.get(x.id); return { ...x, gata: !!a?.gata, ...(a?.gata && a.de ? { de: a.de, la: a.la } : {}) }; }) as never; } else for (const k of ['lucrari', 'scule', 'materiale'] as const) f[k] = f[k].map(x => ({ ...x, gata: false })) as never;
      const b = this.db.createBatch(), rand = { titlu: f.titlu, client: f.client, client_ref: f.client_ref || null, prioritate: f.prioritate || String(mama?.prioritate || '') || (await this.db.collection('workflow_priorities').getList(1, 1, { sort: 'ordine', fields: 'slug', ...O })).items[0]?.slug || '', tags_persoane: f.persoane, tags_utilaje: f.departamente, tip_deadline: !f.data ? 'tbd' : f.pana_la ? 'flexibil' : 'fix', data_start: f.data ? `${f.data}T12:00:00.000Z` : '', termen_limita: f.data ? `${f.pana_la || f.data}T12:00:00.000Z` : '', montaj: true, info_montaj: f.adresa };
      if (vechi) b.collection('comenzi').update(comanda, rand); else b.collection('comenzi').create({ id: comanda, ...rand, status: STATUS_MONTAJ, este_ferma: false, agent_vanzari_ref: await this.agentul(mama) || null, elemente_oferta: [], status_flux: {}, planificare_resurse: {} });
      // „Măsurători” pornește și un releveu, o singură dată pentru fiecare montaj.
      let releveu = String(vechi?.m.releveu || ''); const masoara = f.feluri.includes('masuratori') && !(vechi && felurile(vechi.m).includes('masuratori'));
      if (masoara && !releveu) releveu = releveuLegat(b, comanda, this.actor.id, { clientId: f.client_ref, title: f.titlu.slice(0, 150), agentId: await this.agentul(mama), priority: rand.prioritate || 'standard', deadlineType: !f.data ? 'tbd' : f.pana_la ? 'interval' : 'fix', deadline: f.data, deadlineEnd: f.pana_la, machines: f.departamente, people: f.persoane, details: f.detalii, parentOrder: mama && !String(mama.id).startsWith('rv2') ? mama.id : '', address: f.adresa }, f.client);
      const date = { ...Object.fromEntries(CAMPURI.map(k => [k, f[k]])), fel: f.feluri[0], releveu, comanda_mama: mama?.id || null, masina: f.masina || null, revizie: (Number(vechi?.m.revizie) || 0) + 1 };
      if (vechi) b.collection(M).update(vechi.m.id, date); else b.collection(M).create({ id: idNou(), comanda, stare: 'programat', autor: this.actor.id, ...date });
      await this.calendar(b, comanda, f, vechi?.m); await this.transport(b, comanda, f, vechi?.m);
      const inainte = new Set(vechi ? await this.conturi(lista(vechi.c.tags_persoane).map(String), lista(vechi.c.tags_utilaje).map(String)) : []), acum = await this.conturi(f.persoane, f.departamente), cand = [f.data && f.data.split('-').reverse().join('.'), f.ora_start].filter(Boolean).join(', '), mutat = !!vechi && (vechi.m.data !== f.data || vechi.m.ora_start !== f.ora_start || vechi.m.adresa !== f.adresa), loc = [f.client, cand, f.adresa].filter(Boolean).join(' · ');
      const noi = acum.filter(u => !inainte.has(u)); if (noi.length) anunta(b, this.actor, 'montaj_atribuit', noi, `${f.titlu}: ${loc}`, link(comanda), { comanda }); if (mutat && inainte.size) anunta(b, this.actor, 'montaj_modificat', acum.filter(u => inainte.has(u)), `${f.titlu}: ${loc || 'fără dată'}`, link(comanda), { comanda });
      jurnal(b, this.actor, 'montaj', comanda, vechi ? 'modificat' : 'creat', `${vechi ? 'Montaj modificat' : 'Montaj nou'}: ${f.titlu}`); if (mama && !vechi) jurnal(b, this.actor, 'comanda', mama.id, 'montaj', `Montaj planificat: ${f.titlu}`, { montaj: comanda });
      await trimite(b); return { id: comanda };
    });
  }
  /** Cartonașele se mută numai când se schimbă zilele sau bifa; cele așezate de om în altă parte rămân. */
  private async calendar(b: Batch, comanda: string, f: MontajForm, vechi?: Rand) {
    const zile = (x: { data?: unknown; pana_la?: unknown; in_calendar?: unknown }) => x.in_calendar ? zileMontaj(String(x.data || ''), String(x.pana_la || '')) : [], vrea = zile(f), avea = vechi ? zile(vechi as { data?: unknown }) : []; if (vrea.join() === avea.join()) return;
    const e = vechi ? await this.db.collection('calendar_entries').getFullList<Rand>({ filter: this.db.filter('comanda={:c}', { c: comanda }), sort: 'day,slot', ...O }) : [], ocupate = new Set(e.map(x => String(x.day))), libere = e.filter(x => avea.includes(String(x.day)) && !vrea.includes(String(x.day)));
    for (const day of vrea.filter(z => !ocupate.has(z))) {
      const sloturi = new Set((await this.db.collection('calendar_entries').getFullList({ filter: this.db.filter('day={:day}', { day }), fields: 'slot', ...O })).map(x => Number(x.slot))); let slot = 0; while (sloturi.has(slot)) slot++;
      const m = libere.shift(); if (m) b.collection('calendar_entries').update(m.id, { day, slot }); else b.collection('calendar_entries').create({ day, slot, comanda, text: '', notes: '', color: '', done: false, pinned: false, group_id: '', created_by: this.actor.id });
    }
    for (const x of libere) b.collection('calendar_entries').delete(x.id);
  }
  private async transport(b: Batch, comanda: string, f: MontajForm, vechi?: Rand) {
    const T = 'transport_program_entries', o = vechi ? await this.db.collection(T).getFullList<Rand>({ filter: this.db.filter('comanda_id={:c}', { c: comanda }), sort: 'data', ...O }) : [], x = o.find(y => String(y.data).slice(0, 10) === vechi?.data) || o[0];
    if (!f.data || !f.masina) { for (const y of o) b.collection(T).delete(y.id); return; }
    if (x && x.vehicle_id === f.masina && String(x.data).slice(0, 10) === f.data) { if (x.adresa !== f.adresa) b.collection(T).update(x.id, { adresa: f.adresa }); return; }
    const ultima = (await this.db.collection(T).getList(1, 1, { filter: this.db.filter('vehicle_id={:v} && data~{:d}', { v: f.masina, d: f.data }), sort: '-ordine', ...O })).items[0], r = { vehicle_id: f.masina, data: f.data, ordine: ultima ? Number(ultima.ordine || 0) + 1 : 0, comanda_id: comanda, adresa: f.adresa };
    if (x) b.collection(T).update(x.id, r); else b.collection(T).create(r);
  }
  async actiune(id: string, ce: string, i: Record<string, unknown>, fisiere: File[]) {
    return peRand(`montaj:${id}`, async () => {
      if (ce === 'sterge') { this.cereEdit(); const { c } = await this.gaseste(id), b = this.db.createBatch(); for (const col of [['calendar_entries', 'comanda'], ['transport_program_entries', 'comanda_id']]) for (const e of await this.db.collection(col[0]).getFullList({ filter: this.db.filter(`${col[1]}={:c}`, { c: id }), fields: 'id', ...O })) b.collection(col[0]).delete(e.id); b.collection('comenzi').delete(id); jurnal(b, this.actor, 'montaj', id, 'sters', `Montaj șters: ${c.titlu}`); await trimite(b); return { ok: true }; }
      const { m, c } = await this.lucru(id), b = this.db.createBatch(), acum = new Date().toISOString(), inchis = m.stare === 'terminat'; let altfel: Record<string, unknown> = {};
      if (inchis && !['redeschide', 'poza', 'semnatura', 'rezolva'].includes(ce)) throw eroare('Montajul este terminat. Redeschide-l ca să schimbi ceva.', 409);
      if (ce === 'porneste') {
        if (m.stare === 'in_lucru') return { ok: true }; const loc = m.pornit_la ? null : await this.loc(i.loc); b.collection(M).update(m.id, { stare: 'in_lucru', ...(m.pornit_la ? {} : { pornit_la: acum, pornit_de: this.actor.id, ...(loc ? { pornit_lat: loc.lat, pornit_lon: loc.lon, pornit_adresa: loc.adresa, pornit_precizie: loc.precizie } : {}) }) });
        jurnal(b, this.actor, 'montaj', id, 'pornit', `Echipa a început montajul${loc ? `: ${[loc.adresa, `${loc.lat}, ${loc.lon}`].filter(Boolean).join(' · ')}` : ''}.`.slice(0, 1900), loc ? { loc } : undefined);
      }
      else if (ce === 'termina') {
        b.collection(M).update(m.id, { stare: 'terminat', terminat_la: acum, terminat_de: this.actor.id, ...(m.pornit_la ? {} : { pornit_la: acum, pornit_de: this.actor.id }) }); b.collection('comenzi').update(id, { status: 'livrat' });
        const ramase = (lista(m.lucrari) as Lucrare[]).filter(x => !x.gata).length, agent = c.agent_vanzari_ref ? (await this.db.collection('agenti_vanzari').getOne(String(c.agent_vanzari_ref), O).catch(() => null))?.user_account : '';
        anunta(b, this.actor, 'montaj_terminat', [String(m.autor || ''), String(agent || '')], `${c.titlu}: montaj terminat${ramase ? `, ${ramase} ${ramase === 1 ? 'lucrare nebifată' : 'lucrări nebifate'}` : ''}.`, link(id), { comanda: id }); jurnal(b, this.actor, 'montaj', id, 'terminat', 'Montaj terminat.'); if (m.comanda_mama) jurnal(b, this.actor, 'comanda', String(m.comanda_mama), 'montaj', `Montaj terminat: ${c.titlu}`, { montaj: id });
      } else if (ce === 'redeschide') { if (!inchis) return { ok: true }; b.collection(M).update(m.id, { stare: 'in_lucru', terminat_la: '', terminat_de: null }); b.collection('comenzi').update(id, { status: STATUS_MONTAJ }); jurnal(b, this.actor, 'montaj', id, 'redeschis', 'Montaj redeschis.'); }
      else if (ce === 'bifa') {
        const k = String(i.lista) as 'lucrari' | 'scule' | 'materiale'; if (!['lucrari', 'scule', 'materiale'].includes(k)) throw eroare('Lista nu există.'); const l = lista(m[k]) as Lucrare[]; if (!l.some(x => x.id === i.rand)) throw eroare('Rândul a fost scos din listă între timp.', 409);
        b.collection(M).update(m.id, { [k]: l.map(({ de, la, ...x }) => x.id !== i.rand ? { ...x, ...(de ? { de, la } : {}) } : { ...x, gata: i.gata === true, ...(i.gata === true && k === 'lucrari' ? { de: this.actor.nume, la: acum } : {}) }) });
      } else if (ce === 'observatii') b.collection(M).update(m.id, { observatii: text(i.observatii, 12000) });
      else if (ce === 'semnatura') { const f = this.imagine(fisiere, 1048576), semnatar = text(i.semnatar); if (!semnatar) throw eroare('Scrie numele celui care semnează.'); const d = new FormData(); d.set('semnatura', f); d.set('semnatar', semnatar); d.set('semnat_la', acum); await this.db.collection(M).update(m.id, d, O); jurnal(b, this.actor, 'montaj', id, 'semnat', `Semnat de ${semnatar}.`); }
      else if (ce === 'poza') altfel = await this.poza(m, c, i, fisiere, b);
      else if (ce === 'poza-sterge') { const p = await this.db.collection(P).getOne<Rand>(cere(i.poza)).catch(() => null); if (!p || p.montaj !== m.id) return { ok: true }; if (p.autor !== this.actor.id && this.drept !== 'edit') throw eroare('Poza a fost pusă de un coleg.', 403); if (p.faza === 'problema') throw eroare('O problemă semnalată se rezolvă, nu se șterge.'); b.collection(P).delete(p.id); }
      else if (ce === 'rezolva') { const p = await this.db.collection(P).getOne<Rand>(cere(i.poza)).catch(() => null); if (!p || p.montaj !== m.id || p.faza !== 'problema') throw eroare('Problema nu există.', 404); b.collection(P).update(p.id, { problema: 'rezolvata' }); await this.inchideProblema(p.id, id); const cum = text(i.rezolvare, 1500); jurnal(b, this.actor, 'montaj', id, 'problema', `Problemă rezolvată${cum ? `: ${cum}` : '.'}`); }
      else throw eroare('Operație necunoscută.', 404);
      // Rândul din `comenzi` se atinge la fiecare schimbare, ca ecranele deschise ale colegilor să se actualizeze singure.
      if (!['termina', 'redeschide'].includes(ce)) b.collection('comenzi').update(id, { info_montaj: c.info_montaj || m.adresa || '' });
      await trimite(b); return { ok: true, ...altfel };
    });
  }
  /** Poziția trimisă de telefon; adresa o scrie serverul, din harta firmei. */
  private async loc(v: unknown) { const l = verificaLoc(v); if (l && !l.adresa) l.adresa = (await adresaPunctului(`http://local/?lat=${l.lat}&lon=${l.lon}`)).slice(0, 600); return l; }
  private imagine(f: File[], max: number) { const x = f[0]; if (!x || !['image/jpeg', 'image/png', 'image/webp'].includes(x.type)) throw eroare('Alege o poză JPEG, PNG sau WebP.'); if (x.size > max) throw eroare('Poza este prea mare.', 413); return x; }
  private async poza(m: Rand, c: Rand, i: Record<string, unknown>, fisiere: File[], b: Batch) {
    const faza = String(i.faza) as Faza, id = idValid(i.id) ? i.id : idNou(), nota = text(i.nota, 2000); if (!Object.hasOwn(FAZE, faza)) throw eroare('Alege când a fost făcută poza.'); if (faza === 'problema' && !nota) throw eroare('Scrie care este problema.');
    const referinta = faza === 'referinta', loc = faza === 'geo' ? await this.loc(i.loc) : null, la = Date.parse(String(i.facuta_la || '')); if (referinta) this.cereEdit(); if (faza === 'geo' && !loc) throw eroare('Poza cu geolocație nu are poziția. Fă-o din nou, cu locația telefonului pornită.');
    const ex = await this.db.collection(P).getOne<Rand>(id, O).catch(e => { if (cod(e) === 404) return null; throw e; }); if (ex) { if (ex.montaj !== m.id || ex.autor !== this.actor.id) throw eroare('Identificator deja folosit.', 409); return { poza: id }; }
    const d = new FormData(); for (const [k, v] of Object.entries({ id, montaj: m.id, faza, nota, problema: faza === 'problema' ? 'deschisa' : '', autor: this.actor.id, autor_nume: this.actor.nume })) d.set(k, v); if (loc) for (const k of ['lat', 'lon', 'adresa', 'precizie'] as const) d.set(k, String(loc[k])); if (faza === 'geo') d.set('facuta_la', new Date(la > Date.now() - 864e5 && la <= Date.now() + 6e5 ? la : Date.now()).toISOString());
    const x = fisiere[0]; if (referinta) d.set('nume', text(i.nume, 200) || x?.name.slice(0, 200) || 'Fișier');
    if (referinta && x && (!['image/jpeg', 'image/png', 'image/webp'].includes(x.type) || x.size > 5242880)) { if (x.size > 31457280) throw eroare('Fișierul poate avea cel mult 30 MB.', 413); d.set('fisier', x, x.name.slice(-120) || 'fisier'); } else if (fisiere.length || faza !== 'problema') d.set('foto', this.imagine(fisiere, 5242880), 'poza.jpg');
    await this.db.collection(P).create(d, O); let anuntata = true;
    if (faza === 'problema') {
      jurnal(b, this.actor, 'montaj', c.id, 'problema', `Problemă: ${nota}`); const agent = c.agent_vanzari_ref ? (await this.db.collection('agenti_vanzari').getOne(String(c.agent_vanzari_ref), O).catch(() => null))?.user_account : '', owner = String(m.autor || agent || this.actor.id), watchers = [String(agent || '')].filter(u => u && u !== owner);
      try { await new WorkflowIssuesService(this.db).create({ id: this.actor.id, client: this.actor.pb }, { id, title: nota.split('\n')[0].slice(0, 180), description: nota, owner, watchers, order_ref: c.id, asap: true, category: 'technical', severity: i.critic === true ? 'critical' : 'normal' }); } catch (e) { anuntata = false; console.error('[montaje] problema', e instanceof Error ? e.message : 'eroare'); }
    }
    return { poza: id, anuntata };
  }
  private async inchideProblema(id: string, comanda: string) { try { const s = new WorkflowIssuesService(this.db), x = await this.db.collection('workflow_issues').getOne(id, O); if (x.state !== 'resolved') await s.action({ id: this.actor.id, client: this.actor.pb }, id, { action: 'quick_resolve', revision: x.revision, order_ref: comanda, confirm_other_owner: true }); } catch (e) { if (cod(e) !== 404) console.error('[montaje] rezolvare', e instanceof Error ? e.message : 'eroare'); } }
  async fisier(id: string, poza: string) {
    const { m } = await this.gaseste(id), semn = poza === 'semnatura', p = semn ? m : await this.db.collection(P).getOne<Rand>(cere(poza), O).catch(() => null), nume = String((semn ? p?.semnatura : p?.foto || p?.fisier) || ''), anexa = !semn && !p?.foto; if (!p || !semn && p.montaj !== m.id || !nume) throw eroare('Poza nu există.', 404);
    const x = await fetch(this.db.files.getURL(p, nume, { token: await this.db.files.getToken(O) }), { signal: AbortSignal.timeout(30000) }).catch(() => null); if (!x?.ok) throw eroare('Poza nu poate fi citită.', 404); return { date: await x.arrayBuffer(), tip: anexa ? 'application/octet-stream' : x.headers.get('content-type') || 'image/jpeg', nume: anexa ? String(p.nume || 'fisier') : '' };
  }
}
