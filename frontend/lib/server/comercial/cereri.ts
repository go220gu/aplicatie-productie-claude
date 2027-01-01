import type PocketBase from 'pocketbase';
import { articoleEstimate, DEADLINE, DEPARTAMENTE, STARI_CERERE, STARI_CERERE_DESCHISA, SURSE, SURSE_PRET, totaluriOferta, type Departament, type EstimarePret, type LinieOferta, type Moneda, type StareCerere } from '@/lib/comercial';
import { anunta, are, cat, cere, COMERCIAL, cuNumar, data, eroare, idNou, idValid, jurnal, lista, peRand, persoaneCuRol, setari, text, trimite, type Actor, type Rand } from './nucleu';
import { Produse, pune, type ProdusAles } from './produse';

type Intrare = Record<string, unknown>;
const INCHISE = ['acceptata', 'refuzata', 'anulata'];
const numarOferta = (n: string) => /^C-/.test(n) ? n.replace(/^C/, 'O') : `O-${n}`;
const link = (id: string) => `/cereri/${id}`;

export class Cereri {
  constructor(private db: PocketBase, private actor: Actor) {}
  private async cerere(id: unknown) { return this.db.collection('cereri').getOne<Rand>(cere(id, 'Cererea'), { requestKey: null }).catch(() => { throw eroare('Cererea nu există.', 404); }); }
  private echipa(c: Rand) { return [c.agent as string, ...lista(c.colaboratori) as string[]]; }
  private poateComercial(c: Rand) { if (!are(this.actor, 'productie') && !this.echipa(c).includes(this.actor.id)) throw eroare('Numai agentul cererii, un coleg adăugat la cerere sau directorul de producție poate face asta.', 403); }
  private deschisa(c: Rand) { if (INCHISE.includes(String(c.stare))) throw eroare('Cererea este închisă.', 409); }
  private departamente(id: string) { return this.db.collection('cereri_departamente').getFullList<Rand>({ filter: this.db.filter('cerere={:id}', { id }), requestKey: null }); }
  private mea(d: Departament) { if (!are(this.actor, d)) throw eroare(`Numai departamentul ${DEPARTAMENTE[d]} poate face asta.`, 403); }

  private async validare(i: Intrare) {
    const lipsa: string[] = [];
    const titlu = text(i.titlu), tipologii = [...new Set(lista(i.tipologii).map(t => text(t, 60)).filter(Boolean))].slice(0, 12), detalii = text(i.detalii, 20000);
    const deadline_tip = String(i.deadline_tip), sursa = String(i.sursa), sursa_pret = String(i.sursa_pret), emailuri = text(i.email_titluri, 5000);
    let client = text(i.client), client_ref = '';
    if (idValid(i.client_ref)) { const c = await this.db.collection('clienti').getOne(i.client_ref, { requestKey: null }).catch(() => { throw eroare('Clientul ales nu mai există.'); }); client = c.nume; client_ref = c.id; }
    if (!tipologii.length) lipsa.push('tipologia'); if (!client) lipsa.push('clientul'); if (!titlu) lipsa.push('denumirea');
    if (!Object.hasOwn(DEADLINE, deadline_tip)) lipsa.push('termenul'); if (!detalii) lipsa.push('detaliile');
    const deadline = ['fix', 'flexibil'].includes(deadline_tip) ? data(i.deadline, 'Termenul') : '';
    if (deadline_tip === 'fix' && !deadline) lipsa.push('data termenului');
    if (sursa === 'email' && !emailuri) lipsa.push('titlul e-mailului');
    if (!Object.hasOwn(SURSE_PRET, sursa_pret)) lipsa.push('sursa prețului');
    const departamente = sursa_pret === 'cotatie' ? [...new Set(lista(i.departamente).map(String))].filter((d): d is Departament => Object.hasOwn(DEPARTAMENTE, d)) : [];
    if (sursa_pret === 'cotatie' && !departamente.length) lipsa.push('departamentele care dau preț');
    if (lipsa.length) throw eroare(`Completează: ${lipsa.join(', ')}.`);
    return { campuri: { titlu, client, client_ref: client_ref || null, contact: text(i.contact), sursa: Object.hasOwn(SURSE, sursa) ? sursa : 'altul', email_titluri: emailuri, tipologii, detalii, deadline_tip, deadline: deadline || null, sursa_pret, colaboratori: lista(i.colaboratori).filter(idValid).slice(0, 20) }, departamente };
  }
  async creeaza(i: Intrare) {
    if (!are(this.actor, ...COMERCIAL)) throw eroare('Cererile se deschid de vânzări sau de directorul de producție.', 403);
    const { campuri, departamente } = await this.validare(i), id = idNou(), catalog = new Produse(this.db, this.actor), produse = await catalog.citeste(i.produse), referinte = await catalog.referinte(i.referinte);
    await cuNumar(this.db, 'cereri', this.actor, i.serie_cheie, async numar => {
      const b = this.db.createBatch();
      if (!campuri.client_ref && i.client_nou === true) { const c = idNou(); b.collection('clienti').create({ id: c, nume: campuri.client }); campuri.client_ref = c; }
      b.collection('cereri').create({ id, numar, ...campuri, stare: departamente.length ? 'lansata' : 'preluata', agent: this.actor.id, emisa_la: new Date().toISOString(), revizie: 1 });
      for (const departament of departamente) b.collection('cereri_departamente').create({ cerere: id, departament, stare: 'nou', revizie: 1 });
      await this.fisa(b, { id, ...campuri, agent: this.actor.id } as unknown as Rand, true, produse, referinte);
      jurnal(b, this.actor, 'cerere', id, 'creata', `Cerere ${numar} · ${campuri.client} · ${campuri.titlu}`);
      if (departamente.length) anunta(b, this.actor, 'cerere_noua', await persoaneCuRol(this.db, ...departamente), `${campuri.client} · ${campuri.titlu}`, link(id), { cerere: id });
      await trimite(b);
    });
    return { id };
  }
  private async agentul(b: ReturnType<PocketBase['createBatch']>, user: unknown): Promise<string | null> {
    if (!idValid(user)) return null; const a = (await this.db.collection('agenti_vanzari').getList(1, 1, { filter: this.db.filter('user_account={:u}', { u: user }), requestKey: null })).items[0]; if (a) return a.id;
    const u = await this.db.collection('users').getOne(user, { requestKey: null }).catch(() => null); if (!u) return null;
    const id = idNou(); b.collection('agenti_vanzari').create({ id, nume: u.nume_complet || u.name || u.login_name, activ: true, user_account: u.id }); return id;
  }
  /** Fișa de lucru a cererii: aici se fac estimarea și materialele. La acceptare, același rând devine comanda, cu tot ce s-a calculat pe el. */
  private async fisaCererii(cerere: string) { return (await this.db.collection('comenzi').getList<Rand>(1, 1, { filter: this.db.filter('cerere_ref={:cerere}', { cerere }), requestKey: null })).items[0] || null; }
  private async fisa(b: ReturnType<PocketBase['createBatch']>, c: Rand, noua = false, produse: ProdusAles[] = [], referinte: string[] = []) {
    const comun = { titlu: c.titlu, client: c.client, client_ref: c.client_ref || null, descriere: c.detalii }, f = noua ? null : await this.fisaCererii(c.id);
    if (f) { if (['cerere', 'anulata'].includes(String(f.status)) && !c.comanda) b.collection('comenzi').update(f.id, { ...comun, status: INCHISE.includes(String(c.stare)) ? 'anulata' : 'cerere' }); return; }
    const id = idNou(), articol = idNou(), agent = await this.agentul(b, c.agent), s = await setari(this.db);
    b.collection('comenzi').create({ id, ...comun, status: 'cerere', prioritate: 'normala', este_ferma: false, cerere_ref: c.id, agent_vanzari_ref: agent, tip_deadline: 'tbd', curs_la_data_comenzii: s.curs || 0, tags_utilaje: [], tags_persoane: [], planificare_resurse: {}, elemente_oferta: [], status_flux: {}, produse_client: referinte });
    if (produse.length) { pune(b, id, produse, s.curs); return; }
    b.collection('estimari_articole').create({ id: articol, comanda_id: id, nume: c.titlu, tiraj: 1 });
    b.collection('estimari').create({ comanda_id: id, articol_id: articol, nume_varianta: 'Standard', selectata: true, json_materiale: [], descriere_tehnica: '', setari_financiare: { curs: s.curs || 0, marja: 30, tiraj: 1 } });
  }
  async modifica(id: unknown, i: Intrare) {
    const c = await this.cerere(id); this.poateComercial(c); this.deschisa(c);
    const { campuri, departamente } = await this.validare(i), existente = await this.departamente(c.id), b = this.db.createBatch();
    for (const r of existente) if (r.stare === 'nou' && !departamente.includes(r.departament as Departament)) b.collection('cereri_departamente').delete(r.id);
    const noi = departamente.filter(d => !existente.some(r => r.departament === d));
    for (const departament of noi) b.collection('cereri_departamente').create({ cerere: c.id, departament, stare: 'nou', revizie: 1 });
    b.collection('cereri').update(c.id, { ...campuri, revizie: cat(i.revizie, 'Revizia') + 1 });
    await this.fisa(b, { ...c, ...campuri } as Rand);
    jurnal(b, this.actor, 'cerere', c.id, 'modificata', 'Datele cererii au fost actualizate');
    if (noi.length) anunta(b, this.actor, 'cerere_noua', await persoaneCuRol(this.db, ...noi), `${campuri.client} · ${campuri.titlu}`, link(c.id), { cerere: c.id });
    const inLucru = existente.filter(r => r.stare !== 'nou').map(r => r.preluat_de as string);
    if (inLucru.length) anunta(b, this.actor, 'cerere_modificata', inLucru, `${campuri.client} · ${campuri.titlu}`, link(c.id), { cerere: c.id });
    await trimite(b); return { id: c.id };
  }
  /** Preluare, întrebare și răspuns: fiecare departament își are propriul rând. Statusul cererii este unul singur și se schimbă manual, prin `stare`. */
  departament(id: unknown, actiune: string, i: Intrare) { return peRand(`cerere:${id}`, () => this.actiuneDepartament(id, actiune, i)); }
  private async actiuneDepartament(id: unknown, actiune: string, i: Intrare) {
    const c = await this.cerere(id); this.deschisa(c);
    const nume = String(i.departament) as Departament; if (!Object.hasOwn(DEPARTAMENTE, nume)) throw eroare('Departament necunoscut.');
    const randuri = await this.departamente(c.id), r = randuri.find(x => x.departament === nume); if (!r) throw eroare('Departamentul nu participă la cerere.', 404);
    const b = this.db.createBatch(), acum = new Date().toISOString(), eticheta = DEPARTAMENTE[nume]; let modificare: Intrare, mesaj = '', catre: (string | undefined)[] = this.echipa(c);
    const responsabil = () => { this.mea(nume); if (r.preluat_de !== this.actor.id && !are(this.actor, 'productie')) throw eroare('Cererea este preluată de alt coleg din departament.', 409); };
    if (actiune === 'preia') {
      this.mea(nume);
      if (r.stare !== 'nou') { const cine = idValid(r.preluat_de) ? await this.db.collection('users').getOne(r.preluat_de, { requestKey: null }).then(u => u.nume_complet || u.name).catch(() => '') : ''; throw eroare(r.preluat_de === this.actor.id ? 'Ai preluat deja cererea.' : `Cererea a fost deja preluată${cine ? ` de ${cine}` : ''}.`, 409); }
      modificare = { stare: 'preluat', preluat_de: this.actor.id, preluat_la: acum }; mesaj = `${eticheta}: ${this.actor.nume} a preluat cererea`;
    } else if (actiune === 'elibereaza') { responsabil(); modificare = { stare: 'nou', preluat_de: null, preluat_la: null }; mesaj = `${eticheta}: cererea este din nou liberă`; catre = await persoaneCuRol(this.db, nume); }
    else if (actiune === 'intreaba') {
      responsabil(); const t = text(i.text, 5000); if (!t) throw eroare('Scrie întrebarea.');
      b.collection('cereri_mesaje').create({ cerere: c.id, departament: nume, autor: this.actor.id, tip: 'intrebare', text: t, rezolvat: false }); modificare = { stare: 'intrebare' }; mesaj = `${eticheta} întreabă: ${t}`;
    } else if (actiune === 'raspunde') {
      this.poateComercial(c); const t = text(i.text, 5000); if (!t) throw eroare('Scrie răspunsul.');
      const intrebari = await this.db.collection('cereri_mesaje').getFullList({ filter: this.db.filter('cerere={:c} && departament={:d} && tip="intrebare" && rezolvat=false', { c: c.id, d: nume }), requestKey: null });
      if (!intrebari.length) throw eroare('Nu mai există o întrebare deschisă.', 409);
      for (const m of intrebari) b.collection('cereri_mesaje').update(m.id, { rezolvat: true });
      b.collection('cereri_mesaje').create({ cerere: c.id, departament: nume, autor: this.actor.id, tip: 'raspuns', text: t, raspuns_la: intrebari.at(-1)!.id, rezolvat: true }); modificare = { stare: 'preluat' }; mesaj = `Răspuns pentru ${eticheta}: ${t}`; catre = [r.preluat_de as string];
    } else throw eroare('Acțiune necunoscută.', 404);
    b.collection('cereri_departamente').update(r.id, { ...modificare, revizie: Number(r.revizie) + 1 });
    // Preluarea și întrebările mută singure statusul; restul îl alege omul care a terminat treaba.
    const curenta = String(c.stare) as StareCerere, altele = randuri.filter(x => x.id !== r.id); let stare: StareCerere = curenta;
    if (curenta !== 'oferta_trimisa') {
      if (actiune === 'preia' && curenta === 'lansata') stare = 'preluata';
      if (actiune === 'elibereaza' && curenta === 'preluata' && altele.every(x => x.stare === 'nou')) stare = 'lansata';
      if (actiune === 'intreaba') stare = 'feedback';
      if (actiune === 'raspunde' && curenta === 'feedback' && !altele.some(x => x.stare === 'intrebare')) stare = await this.inainteDeFeedback(c.id);
    }
    jurnal(b, this.actor, 'cerere', c.id, actiune, mesaj, { departament: nume, ...(stare !== curenta && { din: curenta, in: stare }) });
    anunta(b, this.actor, actiune === 'intreaba' ? 'cerere_intrebare' : actiune === 'raspunde' ? 'cerere_raspuns' : 'cerere_departament', catre, mesaj, link(c.id), { cerere: c.id });
    if (stare === curenta) await trimite(b); else await this.scrieStarea(b, c, stare);
    return { stare };
  }
  /** Două departamente pot lucra deodată: starea se scrie pe ultima revizie, iar fișa din lista de comenzi se actualizează odată cu ea. */
  private async scrieStarea(b: ReturnType<PocketBase['createBatch']>, c: Rand, stare: StareCerere) {
    b.collection('cereri').update(c.id, { stare, revizie: Number(c.revizie) + 1 }); await this.fisa(b, { ...c, stare } as Rand); await trimite(b);
  }
  private async inainteDeFeedback(id: string): Promise<StareCerere> {
    const j = await this.db.collection('jurnal').getFullList<Rand>({ filter: this.db.filter('entitate="cerere" && entitate_id={:id}', { id }), sort: '-created', requestKey: null });
    const din = (j.find(x => (x.date as { in?: string } | null)?.in === 'feedback')?.date as { din?: string } | undefined)?.din as StareCerere;
    return ['preluata', 'asteapta_preturi', 'completata'].includes(din) ? din : 'preluata';
  }
  /** Schimbarea manuală a statusului. „Ofertă trimisă” și orice schimbare după ea aparțin vânzărilor. */
  stare(id: unknown, i: Intrare) { return peRand(`cerere:${id}`, () => this.schimbaStarea(id, i)); }
  private async schimbaStarea(id: unknown, i: Intrare) {
    const c = await this.cerere(id); this.deschisa(c);
    const noua = String(i.stare) as typeof STARI_CERERE_DESCHISA[number], veche = String(c.stare) as StareCerere; if (!STARI_CERERE_DESCHISA.includes(noua)) throw eroare('Status necunoscut.');
    if (noua === veche) return { stare: noua };
    const randuri = await this.departamente(c.id);
    if (noua === 'oferta_trimisa' || veche === 'oferta_trimisa') { if (!are(this.actor, 'productie') && !this.echipa(c).includes(this.actor.id)) throw eroare('Statusul „Ofertă trimisă” îl schimbă numai agentul cererii.', 403); }
    else if (!are(this.actor, 'productie', 'aprovizionare', ...randuri.map(r => String(r.departament))) && !this.echipa(c).includes(this.actor.id)) throw eroare('Statusul îl schimbă agentul cererii sau departamentele care lucrează la ea.', 403);
    const t = text(i.text, 5000); if (noua === 'feedback' && !t) throw eroare('Scrie ce informație lipsește.');
    const b = this.db.createBatch(), nume = STARI_CERERE[noua].nume;
    if (t) b.collection('cereri_mesaje').create({ cerere: c.id, autor: this.actor.id, tip: 'comentariu', text: t, rezolvat: true });
    jurnal(b, this.actor, 'cerere', c.id, 'status', `Status: ${STARI_CERERE[veche].nume} → ${nume}${t ? `. ${t}` : ''}`, { din: veche, in: noua });
    const catre = new Set<string | undefined>([...this.echipa(c), ...randuri.map(r => r.preluat_de as string)]);
    if (noua === 'asteapta_preturi') for (const u of await persoaneCuRol(this.db, 'aprovizionare')) catre.add(u);
    if (noua === 'lansata') for (const u of await persoaneCuRol(this.db, ...randuri.filter(r => r.stare === 'nou').map(r => String(r.departament)))) catre.add(u);
    anunta(b, this.actor, 'cerere_stare', catre, `${nume}: ${c.titlu}${t ? `. ${t}` : ''}`, link(c.id), { cerere: c.id });
    await this.scrieStarea(b, c, noua); return { stare: noua };
  }
  async mesaj(id: unknown, i: Intrare) {
    const c = await this.cerere(id), t = text(i.text, 5000); if (!t) throw eroare('Scrie mesajul.');
    const b = this.db.createBatch(); b.collection('cereri_mesaje').create({ cerere: c.id, autor: this.actor.id, tip: 'comentariu', text: t, rezolvat: true });
    anunta(b, this.actor, 'cerere_mesaj', [...this.echipa(c), ...(await this.departamente(c.id)).map(r => r.preluat_de as string)], `${this.actor.nume}: ${t}`, link(c.id), { cerere: c.id }); await trimite(b); return { ok: true };
  }
  /** Imaginile le poate adăuga oricine lucrează la cerere; de șters, numai agentul sau directorul de producție. */
  async fisiere(id: unknown, fisiere: File[]) {
    const c = await this.cerere(id); this.deschisa(c); if (!fisiere.length) throw eroare('Alege cel puțin un fișier.'); if (lista(c.fisiere).length + fisiere.length > 20) throw eroare('O cerere poate avea cel mult 20 de fișiere.', 409);
    await this.db.collection('cereri').update(c.id, { 'fisiere+': fisiere, revizie: Number(c.revizie) + 1 }, { requestKey: null });
    const b = this.db.createBatch(); jurnal(b, this.actor, 'cerere', c.id, 'fisiere', `Adăugat: ${fisiere.map(f => f.name).join(', ')}`); await trimite(b); return { ok: true };
  }
  async stergeFisier(id: unknown, i: Intrare) {
    const c = await this.cerere(id); this.poateComercial(c); this.deschisa(c); const nume = String(i.fisier); if (!lista(c.fisiere).includes(nume)) throw eroare('Fișierul nu mai există.', 404);
    const b = this.db.createBatch(); b.collection('cereri').update(c.id, { 'fisiere-': nume, revizie: Number(c.revizie) + 1 }); jurnal(b, this.actor, 'cerere', c.id, 'fisiere', `Șters: ${nume}`); await trimite(b); return { ok: true };
  }
  async inchide(id: unknown, i: Intrare) {
    const c = await this.cerere(id); this.poateComercial(c); this.deschisa(c); const stare = i.stare === 'refuzata' ? 'refuzata' : 'anulata', motiv = text(i.motiv, 1000); if (!motiv) throw eroare('Scrie motivul.');
    const b = this.db.createBatch(); b.collection('cereri').update(c.id, { stare, motiv, urmarire_la: null, revizie: Number(c.revizie) + 1 }); await this.fisa(b, { ...c, stare } as Rand); jurnal(b, this.actor, 'cerere', c.id, stare, `${STARI_CERERE[stare].nume}: ${motiv}`);
    anunta(b, this.actor, 'cerere_inchisa', (await this.departamente(c.id)).map(r => r.preluat_de as string), `${STARI_CERERE[stare].nume}: ${c.titlu}. ${motiv}`, link(c.id), { cerere: c.id }); await trimite(b); return { ok: true };
  }
  async redeschide(id: unknown) {
    const c = await this.cerere(id); this.poateComercial(c); if (!['refuzata', 'anulata'].includes(String(c.stare)) && !(c.stare === 'acceptata' && !c.comanda)) throw eroare('Cererea nu este închisă.', 409);
    const r = await this.departamente(c.id), stare: StareCerere = r.length && r.every(x => x.stare === 'nou') ? 'lansata' : 'preluata';
    const b = this.db.createBatch(); b.collection('cereri').update(c.id, { stare, motiv: '', revizie: Number(c.revizie) + 1 }); await this.fisa(b, { ...c, stare } as Rand); jurnal(b, this.actor, 'cerere', c.id, 'redeschisa', 'Cererea a fost redeschisă'); await trimite(b); return { ok: true };
  }
  /** Se șterge tot ce ține numai de cerere: departamentele, mesajele, fișierele, ofertele și fișa de lucru cu estimarea ei. O comandă fermă nu se atinge. */
  sterge(id: unknown) { return peRand(`cerere:${id}`, () => this.stergeCererea(id)); }
  private async stergeCererea(id: unknown) {
    const c = await this.cerere(id); this.poateComercial(c); const f = await this.fisaCererii(c.id), O = { fields: 'id', requestKey: null };
    if (idValid(c.comanda) || f && !['cerere', 'anulata'].includes(String(f.status))) throw eroare('Din cererea aceasta a ieșit o comandă. Șterge întâi comanda.', 409);
    const ale = (col: string, camp: string, x: string) => this.db.collection(col).getFullList({ filter: this.db.filter(`${camp}={:x}`, { x }), ...O });
    if (f && (await ale('stoc_miscari', 'comanda_id', f.id)).length) throw eroare('Pentru cererea aceasta s-au scos materiale din magazie, iar mișcările trebuie să rămână legate de ea. Închide cererea ca anulată.', 409);
    const b = this.db.createBatch();
    for (const o of await ale('oferte', 'cerere', c.id)) b.collection('oferte').delete(o.id);
    if (f) { for (const [col, camp] of [['calendar_entries', 'comanda'], ['transport_program_entries', 'comanda_id'], ['sarcini_productie', 'comanda_id'], ['necesar_materiale', 'comanda_id'], ['comentarii', 'comanda_id']]) for (const r of await ale(col, camp, f.id)) b.collection(col).delete(r.id); b.collection('comenzi').delete(f.id); }
    b.collection('cereri').delete(c.id); jurnal(b, this.actor, 'cerere', c.id, 'stearsa', `Cerere ștearsă: ${[c.numar, c.client, c.titlu].filter(Boolean).join(' · ')}`); await trimite(b); return { ok: true };
  }
  async urmarire(id: unknown, i: Intrare) {
    const c = await this.cerere(id); this.poateComercial(c); const b = this.db.createBatch(); b.collection('cereri').update(c.id, { urmarire_la: i.data ? data(i.data) : null, revizie: Number(c.revizie) + 1 }); await trimite(b); return { ok: true };
  }

  // ——— Oferte: fiecare revizie trimisă rămâne neschimbată ———
  private linii(v: unknown): LinieOferta[] {
    const l = lista(v).map(x => x as Intrare).map(x => ({ id: text(x.id, 40) || idNou(), nume: text(x.nume, 300), descriere: text(x.descriere, 5000), cantitate: cat(x.cantitate, `Cantitatea la „${text(x.nume, 40)}”`, { min: 0.000001 }), um: text(x.um, 20) || 'buc', pret: cat(x.pret, `Prețul la „${text(x.nume, 40)}”`), cost: x.cost ? cat(x.cost, 'Costul') : 0, bt: x.bt !== false }));
    if (l.some(x => !x.nume)) throw eroare('Completează denumirea fiecărui articol.'); if (l.length > 300) throw eroare('Prea multe articole.');
    if (new Set(l.map(x => x.id)).size !== l.length) throw eroare('Articol repetat.'); return l;
  }
  private oferte(cerere: string) { return this.db.collection('oferte').getFullList<Rand>({ filter: this.db.filter('cerere={:cerere}', { cerere }), sort: '-revizie', requestKey: null }); }
  private async oferta(id: unknown) { const o = await this.db.collection('oferte').getOne<Rand>(cere(id, 'Oferta'), { requestKey: null }).catch(() => { throw eroare('Oferta nu există.', 404); }); const c = await this.cerere(o.cerere); this.poateComercial(c); return { o, c }; }
  private async dinEstimare(cerere: string, moneda: Moneda, curs: number, tva: number) {
    const f = await this.fisaCererii(cerere); if (!f) return []; const o = { filter: this.db.filter('comanda_id={:id}', { id: f.id }), sort: 'created', requestKey: null };
    const [articole, estimari] = await Promise.all([this.db.collection('estimari_articole').getFullList<Rand & { nume: string; tiraj: number }>(o), this.db.collection('estimari').getFullList<Rand & EstimarePret>({ ...o, sort: '-created' })]);
    return articoleEstimate(articole, estimari, moneda, Number(f.curs_preferential) || curs, tva);
  }
  async ofertaNoua(id: unknown) {
    const c = await this.cerere(id); this.poateComercial(c); this.deschisa(c);
    return peRand(`cerere:${c.id}`, async () => {
      const toate = await this.oferte(c.id), ciorna = toate.find(o => o.stare === 'ciorna'); if (ciorna) return { id: ciorna.id };
      const ultima = toate[0], s = await setari(this.db), nou = idNou(); let linii: LinieOferta[] = ultima ? lista(ultima.linii) as LinieOferta[] : [];
      const moneda = ultima ? String(ultima.moneda) : s.moneda, curs = Number(ultima?.curs) || s.curs;
      if (!ultima) {
        const d = (await this.departamente(c.id)).filter(r => r.stare === 'completat'), aceeasi = d.every(r => r.moneda === moneda || curs > 0);
        const cost = aceeasi ? d.reduce((x, r) => x + (r.moneda === moneda ? Number(r.cost) : r.moneda === 'EUR' ? Number(r.cost) * curs : Number(r.cost) / curs), 0) : 0;
        linii = [{ id: idNou(), nume: String(c.titlu), descriere: '', cantitate: 1, um: 'buc', pret: 0, cost: Math.round(cost * 100) / 100, bt: true }];
        const calculate = await this.dinEstimare(c.id, moneda as Moneda, curs, s.tva); if (calculate.some(a => a.cost > 0 || a.pret > 0)) linii = calculate.map(a => ({ id: idNou(), nume: a.nume, descriere: a.descriere, cantitate: a.tiraj, um: a.um, pret: a.pret, cost: a.cost, bt: true }));
      }
      const cota = ultima ? Number(ultima.cota_tva) : s.tva, t = totaluriOferta(linii, cota), b = this.db.createBatch(), revizie = Number(ultima?.revizie || 0) + 1;
      b.collection('oferte').create({ id: nou, cerere: c.id, numar: `${numarOferta(String(c.numar))}/${revizie}`, revizie, stare: 'ciorna', moneda, curs, curs_sursa: 'setari', cota_tva: cota, linii, total_net: t.net, total_tva: t.tva, total_brut: t.brut, cost_total: t.cost, conditii: ultima?.conditii || String((s.firma as { conditii?: string }).conditii || ''), autor: this.actor.id, versiune: 1 });
      jurnal(b, this.actor, 'cerere', c.id, 'oferta_ciorna', `Ofertă în pregătire, revizia ${revizie}`); await trimite(b); return { id: nou };
    });
  }
  async salveazaOferta(id: unknown, i: Intrare) {
    const { o } = await this.oferta(id);
    return peRand(`oferta:${o.id}`, async () => {
      const { o: acum } = await this.oferta(id); if (acum.stare !== 'ciorna') throw eroare('Oferta trimisă nu se mai modifică. Pregătește o revizie nouă.', 409);
      if (Number(i.versiune) !== Number(acum.versiune)) throw eroare('Oferta a fost modificată din altă fereastră. Reîncarcă pagina.', 409);
      const linii = this.linii(i.linii), cota = cat(i.cota_tva, 'Cota TVA', { max: 100 }), moneda = i.moneda === 'EUR' ? 'EUR' : 'RON', curs = i.curs ? cat(i.curs, 'Cursul', { min: 0.0001, max: 1000 }) : 0, t = totaluriOferta(linii, cota);
      const versiune = Number(acum.versiune) + 1; await this.db.collection('oferte').update(o.id, { linii, cota_tva: cota, moneda, curs, total_net: t.net, total_tva: t.tva, total_brut: t.brut, cost_total: t.cost, conditii: text(i.conditii, 10000), valabila_pana: i.valabila_pana ? data(i.valabila_pana) : null, versiune }, { requestKey: null });
      return { versiune, ...t };
    });
  }
  async trimiteOferta(id: unknown, i: Intrare) {
    const { o, c } = await this.oferta(id); this.deschisa(c); if (o.stare !== 'ciorna') throw eroare('Oferta a fost deja trimisă.', 409);
    const linii = lista(o.linii) as LinieOferta[]; if (!linii.length) throw eroare('Oferta nu are articole.'); if (linii.some(l => !(l.pret > 0)) && i.confirma_zero !== true) throw eroare('Unele articole au prețul zero. Completează prețul sau confirmă că sunt gratuite.', 422);
    const s = await setari(this.db), client = idValid(c.client_ref) ? await this.db.collection('clienti').getOne(c.client_ref, { requestKey: null }).catch(() => null) : null, b = this.db.createBatch(), acum = new Date();
    for (const x of await this.oferte(c.id)) if (x.id !== o.id && x.stare === 'trimisa') b.collection('oferte').update(x.id, { stare: 'inlocuita' });
    b.collection('oferte').update(o.id, { stare: 'trimisa', trimisa_la: acum.toISOString(), firma: s.firma, client_date: client ? { nume: client.nume, cui: client.CUI, adresa: client.adresa, contact: client.persoana_contact, email: client.email } : { nume: c.client } });
    const urmarire = i.urmarire_la ? data(i.urmarire_la) : new Date(acum.getTime() + 3 * 864e5).toISOString();
    b.collection('cereri').update(c.id, { stare: 'oferta_trimisa', urmarire_la: urmarire, revizie: Number(c.revizie) + 1 }); await this.fisa(b, { ...c, stare: 'oferta_trimisa' } as Rand);
    jurnal(b, this.actor, 'cerere', c.id, 'oferta_trimisa', `Oferta ${o.numar} trimisă clientului: ${o.total_net} ${o.moneda} + TVA`); await trimite(b); return { ok: true };
  }
  async raspunsClient(id: unknown, i: Intrare) {
    const { o, c } = await this.oferta(id); this.deschisa(c); if (o.stare !== 'trimisa') throw eroare('Numai oferta trimisă poate primi răspunsul clientului.', 409);
    const linii = lista(o.linii) as LinieOferta[], b = this.db.createBatch(), rezultat = String(i.rezultat), motiv = text(i.motiv, 1000);
    if (rezultat === 'refuzata') { if (!motiv) throw eroare('Scrie motivul refuzului.'); b.collection('oferte').update(o.id, { stare: 'refuzata', motiv }); b.collection('cereri').update(c.id, { stare: 'refuzata', motiv, urmarire_la: null, revizie: Number(c.revizie) + 1 }); await this.fisa(b, { ...c, stare: 'refuzata' } as Rand); jurnal(b, this.actor, 'cerere', c.id, 'refuzata', `Oferta ${o.numar} refuzată: ${motiv}`); await trimite(b); return { stare: 'refuzata' }; }
    if (rezultat === 'acceptata') { b.collection('oferte').update(o.id, { stare: 'acceptata', motiv }); b.collection('cereri').update(c.id, { urmarire_la: null, revizie: Number(c.revizie) + 1 }); jurnal(b, this.actor, 'cerere', c.id, 'oferta_acceptata', `Oferta ${o.numar} acceptată`); await trimite(b); return { stare: 'acceptata' }; }
    if (rezultat !== 'partial') throw eroare('Alege răspunsul clientului.');
    const alese = new Set(lista(i.linii).map(String)), pastrate = linii.filter(l => alese.has(l.id)); if (!pastrate.length || pastrate.length === linii.length) throw eroare('Bifează articolele acceptate de client.');
    const nou = idNou(), t = totaluriOferta(pastrate, Number(o.cota_tva)), revizie = Number(o.revizie) + 1;
    b.collection('oferte').update(o.id, { stare: 'acceptata_partial', motiv, linii: linii.map(l => ({ ...l, acceptata: alese.has(l.id) })) });
    b.collection('oferte').create({ id: nou, cerere: c.id, numar: `${numarOferta(String(c.numar))}/${revizie}`, revizie, stare: 'ciorna', moneda: o.moneda, curs: o.curs, curs_sursa: o.curs_sursa, cota_tva: o.cota_tva, linii: pastrate, total_net: t.net, total_tva: t.tva, total_brut: t.brut, cost_total: t.cost, conditii: o.conditii, autor: this.actor.id, versiune: 1 });
    jurnal(b, this.actor, 'cerere', c.id, 'oferta_partial', `Clientul a acceptat ${pastrate.length} din ${linii.length} articole. Revizia ${revizie} este pregătită.`); await trimite(b); return { stare: 'acceptata_partial', oferta: nou };
  }
  /** Comanda fermă se creează în aplicație; codul iBee se asociază ulterior, manual, dacă firma îl folosește. */
  async comanda(id: unknown, i: Intrare) {
    const c = await this.cerere(id); this.poateComercial(c); if (idValid(c.comanda)) return { id: c.comanda as string }; this.deschisa(c);
    const oferte = await this.oferte(c.id), acceptata = oferte.find(o => o.stare === 'acceptata'), curenta = acceptata || (i.fara_acceptare === true ? oferte.find(o => ['trimisa', 'ciorna'].includes(String(o.stare))) : undefined);
    if (!curenta && i.fara_oferta !== true) throw eroare('Marchează întâi oferta ca acceptată sau confirmă că lucrezi fără ofertă.', 422);
    const s = await setari(this.db), linii = curenta ? lista(curenta.linii) as LinieOferta[] : [], fisa = await this.fisaCererii(c.id), nou = fisa?.id || idNou();
    const numarNou = await cuNumar(this.db, 'comenzi', this.actor, i.serie_cheie, async numar => {
      const b = this.db.createBatch(), agent = await this.agentul(b, c.agent);
      const faraTermen = ['tbd', 'asap'].includes(String(c.deadline_tip));
      const campuri = {
        numar, titlu: c.titlu, client: c.client, client_ref: c.client_ref || null, agent_vanzari_ref: agent, descriere: c.detalii,
        status: 'noua', prioritate: c.deadline_tip === 'asap' ? 'urgenta' : 'normala', este_ferma: true, data_start: new Date().toISOString(), termen_limita: null, tip_deadline: 'tbd', termen_solicitat: faraTermen ? null : c.deadline || null, termen_solicitat_motiv: c.deadline ? `Termen cerut de client (${DEADLINE[String(c.deadline_tip) as keyof typeof DEADLINE]?.toLowerCase()})` : '',
        valoare_totala: curenta ? curenta.total_net : 0, valoare_cu_tva: curenta ? curenta.total_brut : 0, moneda_valoare_totala: curenta?.moneda || s.moneda, moneda: curenta?.moneda || s.moneda, curs_la_data_comenzii: Number(curenta?.curs) || s.curs || 0, cerere_ref: c.id, oferta_ref: curenta?.id || null, tags_utilaje: [], tags_persoane: [], planificare_resurse: {},
        status_flux: { aprobare_grafica: 'nepornit', proiectare: 'nepornit', dtp: 'nepornit', aprovizionare: (fisa?.status_flux as Record<string, string> | undefined)?.aprovizionare || 'nepornit' },
        elemente_oferta: linii.map((l, k) => ({ id: k + 1, denumire: l.nume, descriere: l.descriere || '', cantitate: l.cantitate, um: l.um })),
      };
      if (fisa) b.collection('comenzi').update(fisa.id, campuri); else b.collection('comenzi').create({ id: nou, ...campuri });
      linii.forEach((l, k) => b.collection('comenzi_articole').create({ comanda: nou, ordine: k + 1, nume: l.nume, descriere: l.descriere || '', cantitate: l.cantitate, um: l.um, pret_unitar: l.pret, moneda: curenta!.moneda, cost_estimat: Math.round((l.cost || 0) * l.cantitate * 100) / 100, etapa: 'de_facut', bt_necesar: l.bt !== false, bt_stare: l.bt === false ? 'nu_necesita' : 'de_trimis', bt_versiune: 0, revizie: 1 }));
      b.collection('cereri').update(c.id, { stare: 'acceptata', comanda: nou, urmarire_la: null, revizie: Number(c.revizie) + 1 });
      jurnal(b, this.actor, 'cerere', c.id, 'comanda', `Transformată în comanda fermă ${numar}`); jurnal(b, this.actor, 'comanda', nou, 'creata', `Comandă fermă din cererea ${c.numar}${curenta ? `, oferta ${curenta.numar}` : ', fără ofertă'}`);
      anunta(b, this.actor, 'comanda_ferma', [...await persoaneCuRol(this.db, 'productie'), ...this.echipa(c)], `${c.client} · ${c.titlu}${c.deadline ? ' · are termen cerut' : ''}`, `/comenzi/${nou}`, { comanda: nou });
      await trimite(b); return numar;
    });
    return { id: nou, numar: numarNou };
  }
}
