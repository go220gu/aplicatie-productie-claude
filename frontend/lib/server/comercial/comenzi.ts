import type PocketBase from 'pocketbase';
import { articoleEstimate, converteste, costAchizitii, postcalcul, situatieLivrari, totaluriOferta, type Articol, type Consum, type Cost, type EstimarePret, type RandAchizitie, type Livrare, type LinieLivrare } from '@/lib/comercial';
import { legaturaIbee } from '@/lib/ibee';
import { anunta, are, cat, cere, data, eroare, idNou, idValid, jurnal, lista, peRand, persoaneCuRol, setari, text, trimite, type Actor, type Rand } from './nucleu';

type Intrare = Record<string, unknown>;
const link = (id: string) => `/comenzi/${id}`;
const COSTURI = ['manopera', 'utilaj', 'subcontractare', 'transport', 'alte'];

const ziua = (v: string) => v.slice(0, 10).split('-').reverse().join('.');
export class Comenzi {
  constructor(private db: PocketBase, private actor: Actor) {}
  private async una(col: string, id: unknown, nume: string) { return this.db.collection(col).getOne<Rand>(cere(id, nume), { requestKey: null }).catch(() => { throw eroare(`${nume} nu mai există.`, 404); }); }
  private comanda(id: unknown) { return this.una('comenzi', id, 'Comanda'); }
  private rol(mesaj: string, ...roluri: string[]) { if (!are(this.actor, ...roluri)) throw eroare(mesaj, 403); }
  private toate(col: string, comanda: string, sort = 'created') { return this.db.collection(col).getFullList<Rand>({ filter: this.db.filter('comanda={:comanda}', { comanda }), sort, requestKey: null }); }
  private async agent(c: Rand): Promise<string[]> {
    const r: string[] = []; if (idValid(c.agent_vanzari_ref)) { const a = await this.db.collection('agenti_vanzari').getOne(c.agent_vanzari_ref, { requestKey: null }).catch(() => null); if (a?.user_account) r.push(a.user_account); }
    if (idValid(c.cerere_ref)) { const x = await this.db.collection('cereri').getOne(c.cerere_ref, { requestKey: null }).catch(() => null); if (x) r.push(x.agent, ...lista(x.colaboratori) as string[]); } return r;
  }
  private eticheta(c: Rand) { return `${c.ibee_id || c.numar || ''} ${c.titlu}`.trim(); }

  // ——— Articole ———
  /** Comenzile scrise direct în fișă primesc articolele urmărite la BT și livrare, o singură dată. */
  async articoleDinFisa(comanda: unknown, i: Intrare = {}) {
    const c = await this.comanda(comanda), preturi = are(this.actor, 'vanzari', 'productie') && Array.isArray(i.preturi) ? i.preturi : [], moneda = i.moneda === 'EUR' ? 'EUR' : 'RON';
    return peRand(`articole:${c.id}`, async () => {
      const linii = (Array.isArray(c.elemente_oferta) ? c.elemente_oferta as Intrare[] : []).map((l, k) => ({ nume: text(l.denumire || l.nume, 300), descriere: text(l.descriere, 5000), cantitate: Number(l.cantitate) || 0, um: text(l.um, 20) || 'buc', ...(Number(preturi[k]) > 0 ? { pret_unitar: cat(preturi[k], 'Prețul'), moneda } : {}) })).filter(l => l.nume && l.cantitate > 0);
      if (!linii.length || (await this.toate('comenzi_articole', c.id)).length) return { create: 0 };
      const b = this.db.createBatch(); linii.slice(0, 95).forEach((l, k) => b.collection('comenzi_articole').create({ comanda: c.id, ordine: k + 1, ...l, etapa: 'de_facut', bt_necesar: true, bt_stare: 'de_trimis', bt_versiune: 0, revizie: 1 }));
      await trimite(b); await this.sincronizeazaBt(c.id); if (preturi.length) await this.valoarea(c.id, moneda); return { create: linii.length };
    });
  }
  /** Prețurile pe articol: le scriu și le văd numai vânzările, directorul de producție și administratorul. */
  async preturi(comanda: unknown, i: Intrare) {
    this.rol('Prețurile se completează de vânzări sau de directorul de producție.', 'vanzari', 'productie'); const c = await this.comanda(comanda), cerut = legaturaIbee(c.ibee_link) && c.moneda_valoare_totala || i.moneda, moneda = cerut === 'EUR' ? 'EUR' : 'RON', linii = lista(i.linii).map(x => x as Intrare); if (!linii.length) throw eroare('Lipsesc prețurile.');
    return peRand(`articole:${c.id}`, async () => {
      const art = new Map((await this.toate('comenzi_articole', c.id)).map(a => [a.id, a])), b = this.db.createBatch(), scrise: string[] = [];
      for (const l of linii.slice(0, 95)) { const a = art.get(cere(l.id, 'Articolul')); if (!a) throw eroare('Articolul nu aparține comenzii.'); const pret = Math.round(cat(l.pret || 0, 'Prețul') * 1e6) / 1e6; if (pret === Number(a.pret_unitar || 0) && moneda === (a.moneda || moneda)) continue; b.collection('comenzi_articole').update(a.id, { pret_unitar: pret, moneda, revizie: Number(a.revizie) + 1 }); scrise.push(`${a.nume}: ${pret} ${moneda}`); }
      if (scrise.length) { jurnal(b, this.actor, 'comanda', c.id, 'pret', scrise.length > 3 ? `Prețuri modificate la ${scrise.length} articole` : 'Preț modificat', { dupa: scrise }); await trimite(b); await this.valoarea(c.id, moneda); } return { ok: true };
    });
  }
  /** Valoarea comenzii este suma articolelor cu preț, fără și cu TVA. La comenzile din iBee rămâne cea de acolo. */
  private async valoarea(comanda: string, moneda: 'RON' | 'EUR') {
    const art = (await this.toate('comenzi_articole', comanda)).filter(a => !a.exclus && Number(a.pret_unitar) > 0), c = await this.comanda(comanda); if (!art.length || legaturaIbee(c.ibee_link)) return;
    const s = await setari(this.db), curs = Number(c.curs_preferential) || Number(c.curs_la_data_comenzii) || s.curs; let linii;
    try { linii = art.map(a => ({ cantitate: Number(a.cantitate), pret: converteste(Number(a.pret_unitar), String(a.moneda || moneda), moneda, curs) })); } catch { return; }
    const t = totaluriOferta(linii, s.tva);
    if (t.net !== Number(c.valoare_totala) || t.brut !== Number(c.valoare_cu_tva) || c.moneda_valoare_totala !== moneda) await this.db.collection('comenzi').update(comanda, { valoare_totala: t.net, valoare_cu_tva: t.brut, moneda_valoare_totala: moneda }, { requestKey: null });
  }
  async cerePostcalcul(comanda: unknown, i: Intrare) {
    this.rol('Postcalculul se cere de vânzări sau de directorul de producție.', 'vanzari', 'productie'); const c = await this.comanda(comanda), da = i.cere !== false; if (!!c.postcalcul_cerut === da) return { ok: true };
    const b = this.db.createBatch(); b.collection('comenzi').update(c.id, { postcalcul_cerut: da, postcalcul_cerut_de: da ? this.actor.id : null, postcalcul_cerut_la: da ? new Date().toISOString() : null }); jurnal(b, this.actor, 'comanda', c.id, 'postcalcul', da ? 'Postcalcul cerut' : 'Cererea de postcalcul a fost retrasă');
    if (da) anunta(b, this.actor, 'postcalcul_cerut', await persoaneCuRol(this.db, 'productie'), `${this.actor.nume}: ${c.titlu}`, link(c.id), { comanda: c.id }); await trimite(b); return { ok: true };
  }
  /** Fișa, calendarul și modul operator citesc lista din comandă; ea urmează articolele active. */
  private async oglindeste(comanda: string) {
    const art = (await this.toate('comenzi_articole', comanda, 'ordine')).filter(a => !a.exclus);
    await this.db.collection('comenzi').update(comanda, { elemente_oferta: art.map(a => ({ id: a.ordine, denumire: a.nume, descriere: a.descriere, cantitate: a.cantitate, um: a.um })) }, { requestKey: null });
  }
  async articol(comanda: unknown, i: Intrare) {
    this.rol('Articolele se modifică de vânzări, proiectare sau producție.', 'vanzari', 'productie', 'proiectare');
    const c = await this.comanda(comanda), camp = { nume: text(i.nume, 300), descriere: text(i.descriere, 5000), cantitate: cat(i.cantitate, 'Cantitatea', { min: 0.000001 }), um: text(i.um, 20) || 'buc' };
    if (!camp.nume) throw eroare('Scrie denumirea articolului.');
    const b = this.db.createBatch();
    if (i.id) {
      const a = await this.una('comenzi_articole', i.id, 'Articolul'); if (a.comanda !== c.id) throw eroare('Articolul aparține altei comenzi.');
      const s = situatieLivrari([a as unknown as Articol], await this.toate('livrari', c.id) as unknown as Livrare[])[0];
      if (s && camp.cantitate < s.livrat + s.planificat) throw eroare(`Sunt deja livrate sau planificate ${s.livrat + s.planificat} ${camp.um}.`, 409);
      const bt = i.bt_necesar !== undefined && !!i.bt_necesar !== a.bt_necesar ? { bt_necesar: !!i.bt_necesar, bt_stare: i.bt_necesar ? (a.bt_versiune ? 'trimis' : 'de_trimis') : 'nu_necesita' } : {};
      b.collection('comenzi_articole').update(a.id, { ...camp, ...bt, revizie: cat(i.revizie, 'Revizia') + 1 });
      jurnal(b, this.actor, 'comanda', c.id, 'articol', `Articol modificat: ${camp.nume}`, { inainte: { nume: a.nume, cantitate: a.cantitate }, dupa: camp });
    } else {
      const n = (await this.toate('comenzi_articole', c.id, '-ordine'))[0], necesar = i.bt_necesar !== false;
      b.collection('comenzi_articole').create({ comanda: c.id, ordine: Number(n?.ordine || 0) + 1, ...camp, etapa: 'de_facut', bt_necesar: necesar, bt_stare: necesar ? 'de_trimis' : 'nu_necesita', revizie: 1 });
      jurnal(b, this.actor, 'comanda', c.id, 'articol', `Articol adăugat: ${camp.nume}`);
    }
    await trimite(b); await this.oglindeste(c.id); await this.sincronizeazaBt(c.id); await this.valoarea(c.id, c.moneda_valoare_totala === 'EUR' ? 'EUR' : 'RON'); return { ok: true };
  }
  async exclude(id: unknown, i: Intrare) {
    this.rol('Articolele se modifică de vânzări sau producție.', 'vanzari', 'productie');
    const a = await this.una('comenzi_articole', id, 'Articolul'), s = situatieLivrari([a as unknown as Articol], await this.toate('livrari', String(a.comanda)) as unknown as Livrare[])[0];
    if (s && s.livrat + s.planificat > 0 && !a.exclus) throw eroare('Articolul are livrări. Anulează întâi livrările.', 409);
    const b = this.db.createBatch(); b.collection('comenzi_articole').update(a.id, { exclus: !a.exclus, revizie: cat(i.revizie, 'Revizia') + 1 }); jurnal(b, this.actor, 'comanda', String(a.comanda), 'articol', `${a.exclus ? 'Reintrodus' : 'Scos din comandă'}: ${a.nume}`); await trimite(b); await this.oglindeste(String(a.comanda)); await this.sincronizeazaBt(String(a.comanda)); await this.valoarea(String(a.comanda), a.moneda === 'EUR' ? 'EUR' : 'RON'); return { ok: true };
  }
  async etapa(id: unknown, i: Intrare) {
    const a = await this.una('comenzi_articole', id, 'Articolul'), etapa = String(i.etapa); if (!['de_facut', 'in_lucru', 'gata'].includes(etapa)) throw eroare('Etapă necunoscută.');
    if (etapa !== 'de_facut' && a.bt_necesar && a.bt_stare !== 'aprobat' && i.confirma !== true) throw eroare('Articolul nu are BT aprobat. Confirmă dacă începi pe răspunderea ta.', 422);
    const b = this.db.createBatch(); b.collection('comenzi_articole').update(a.id, { etapa, revizie: Number(a.revizie) + 1 });
    if (etapa !== 'de_facut' && a.bt_necesar && a.bt_stare !== 'aprobat') jurnal(b, this.actor, 'comanda', String(a.comanda), 'fara_bt', `${a.nume}: lucru început fără BT aprobat`);
    await trimite(b); return { ok: true };
  }

  // ——— Bun de tipar: aprobarea aparține unei versiuni, nu articolului ———
  async btNou(id: unknown, i: Intrare, fisier: File | null) {
    this.rol('BT-ul se trimite de DTP, proiectare sau vânzări.', 'dtp', 'proiectare', 'vanzari', 'productie');
    const a = await this.una('comenzi_articole', id, 'Articolul'), cale = text(i.cale, 1000); if (!fisier && !cale) throw eroare('Alege fișierul BT sau scrie calea lui.');
    if (!a.bt_necesar) throw eroare('Articolul este marcat fără BT.', 409);
    return peRand(`bt:${a.id}`, async () => {
      const c = await this.comanda(a.comanda), vechi = await this.db.collection('bt_versiuni').getFullList<Rand>({ filter: this.db.filter('articol={:a}', { a: a.id }), sort: '-versiune', requestKey: null }), versiune = Number(vechi[0]?.versiune || 0) + 1, acum = await this.una('comenzi_articole', id, 'Articolul'), b = this.db.createBatch();
      for (const v of vechi) if (['ciorna', 'trimis', 'aprobat'].includes(String(v.stare))) b.collection('bt_versiuni').update(v.id, { stare: 'inlocuit' });
      b.collection('bt_versiuni').create({ articol: a.id, versiune, stare: 'trimis', trimis_la: new Date().toISOString(), autor: this.actor.id, nota: text(i.nota, 2000), cale, ...(fisier ? { fisier } : {}) });
      b.collection('comenzi_articole').update(a.id, { bt_stare: 'trimis', bt_versiune: versiune, revizie: Number(acum.revizie) + 1 });
      jurnal(b, this.actor, 'comanda', c.id, 'bt_trimis', `BT v${versiune} trimis pentru ${a.nume}`); anunta(b, this.actor, 'bt_trimis', await this.agent(c), `BT v${versiune} pentru ${a.nume} · ${c.titlu}`, link(c.id), { comanda: c.id }); await trimite(b); await this.sincronizeazaBt(c.id); return { versiune };
    });
  }
  async btDecizie(id: unknown, i: Intrare) {
    this.rol('Răspunsul clientului se notează de vânzări, DTP sau producție.', 'vanzari', 'dtp', 'productie');
    const v = await this.una('bt_versiuni', id, 'Versiunea BT'), stare = i.aprobat === true ? 'aprobat' : 'respins', nota = text(i.nota, 2000); if (stare === 'respins' && !nota) throw eroare('Scrie ce trebuie modificat.');
    return peRand(`bt:${v.articol}`, async () => {
      const a = await this.una('comenzi_articole', v.articol, 'Articolul'); if (a.bt_versiune !== v.versiune || !['trimis'].includes(String((await this.una('bt_versiuni', id, 'Versiunea BT')).stare))) throw eroare('Există o versiune mai nouă sau răspunsul este deja notat.', 409);
      const c = await this.comanda(a.comanda), b = this.db.createBatch(); b.collection('bt_versiuni').update(v.id, { stare, decizie_la: new Date().toISOString(), decizie_de: text(i.decizie_de) || String(c.client), nota: nota || v.nota });
      b.collection('comenzi_articole').update(a.id, { bt_stare: stare, revizie: Number(a.revizie) + 1 }); jurnal(b, this.actor, 'comanda', c.id, `bt_${stare}`, `BT v${v.versiune} ${stare} pentru ${a.nume}${nota ? `: ${nota}` : ''}`);
      const catre = [v.autor as string, ...(stare === 'aprobat' ? await persoaneCuRol(this.db, 'productie') : await persoaneCuRol(this.db, 'dtp'))]; anunta(b, this.actor, stare === 'aprobat' ? 'bt_aprobat' : 'bt_respins', catre, `${a.nume} v${v.versiune} · ${c.titlu}${nota ? `: ${nota}` : ''}`, link(c.id), { comanda: c.id }); await trimite(b); await this.sincronizeazaBt(c.id); return { ok: true };
    });
  }
  /** Indicatorul „Aprobare grafică” din listă și calendar urmează situația reală a articolelor. */
  private async sincronizeazaBt(comanda: string) {
    const [c, art] = [await this.comanda(comanda), await this.toate('comenzi_articole', comanda)], cu = art.filter(a => !a.exclus && a.bt_necesar); if (!art.length) return;
    const led = !cu.length || cu.every(a => a.bt_stare === 'aprobat') ? 'terminat' : cu.some(a => a.bt_stare === 'respins') ? 'oprit' : cu.some(a => a.bt_stare !== 'de_trimis') ? 'in_curs' : 'nepornit', flux = (c.status_flux || {}) as Record<string, string>;
    if (flux.aprobare_grafica !== led || !!c.bt_aprobat !== (led === 'terminat')) await this.db.collection('comenzi').update(c.id, { status_flux: { ...flux, aprobare_grafica: led }, bt_aprobat: led === 'terminat' }, { requestKey: null });
  }

  // ——— Livrări pe cantități ———
  async livrare(comanda: unknown, i: Intrare) {
    this.rol('Nu ai drept de livrare.', 'vanzari', 'productie', 'productie_hala', 'aprovizionare');
    const c = await this.comanda(comanda);
    return peRand(`livrari:${c.id}`, async () => {
      const art = await this.toate('comenzi_articole', c.id, 'ordine'), liv = await this.toate('livrari', c.id), s = situatieLivrari(art as unknown as Articol[], liv as unknown as Livrare[]);
      const linii: LinieLivrare[] = lista(i.linii).map(x => x as Intrare).filter(x => x.cantitate !== '' && Number(x.cantitate) !== 0).map(x => ({ articol: cere(x.articol, 'Articolul'), cantitate: cat(x.cantitate, 'Cantitatea', { min: 0.000001 }) }));
      if (!linii.length) throw eroare('Completează cel puțin o cantitate.'); if (new Set(linii.map(l => l.articol)).size !== linii.length) throw eroare('Articol repetat.');
      for (const l of linii) { const x = s.find(y => y.articol === l.articol); if (!x) throw eroare('Articolul nu aparține comenzii.'); if (l.cantitate > x.disponibil + 1e-6) throw eroare(`${x.nume}: mai sunt disponibile ${x.disponibil} ${x.um}.`, 409); }
      const livrata = i.livrata === true, b = this.db.createBatch(), id = idNou(), acum = new Date().toISOString();
      b.collection('livrari').create({ id, comanda: c.id, data: data(i.data) || acum, document: text(i.document), linii, stare: livrata ? 'livrata' : 'planificata', adresa: text(i.adresa, 500), destinatar: text(i.destinatar), nota: text(i.nota, 2000), autor: this.actor.id, livrata_la: livrata ? acum : null });
      const descriere = linii.map(l => `${l.cantitate} × ${s.find(x => x.articol === l.articol)!.nume}`).join(', '); jurnal(b, this.actor, 'comanda', c.id, livrata ? 'livrat' : 'livrare_planificata', `${livrata ? 'Livrat' : 'Livrare planificată'}: ${descriere}`);
      if (livrata) anunta(b, this.actor, 'livrare_efectuata', await this.agent(c), `${c.titlu}: ${descriere}`, link(c.id), { comanda: c.id }); await trimite(b); await this.starea(c.id); return { ok: true, id, ...(i.aviz === true ? { aviz: await this.aviz(id, i) } : {}) };
    });
  }
  // ——— Avize: serie proprie, continuă; un aviz anulat își păstrează numărul ———
  async aviz(livrare: unknown, i: Intrare) {
    this.rol('Nu ai drept de livrare.', 'vanzari', 'productie', 'productie_hala', 'aprovizionare'); const l = await this.una('livrari', livrare, 'Livrarea'); if (l.stare === 'anulata') throw eroare('Livrarea este anulată.', 409);
    return peRand('avize', async () => {
      if ((await this.db.collection('avize').getList(1, 1, { filter: this.db.filter('livrare={:l} && stare="emis"', { l: l.id }), requestKey: null })).totalItems) throw eroare('Livrarea are deja un aviz.', 409);
      const c = await this.comanda(l.comanda), art = new Map((await this.toate('comenzi_articole', c.id)).map(a => [a.id, a])), s = (await this.db.collection('app_settings').getList(1, 1, { requestKey: null })).items[0], serie = { model: 'AV-{NR}', cifre: 5, start: 1, ...s?.serii?.avize }, prefix = String(serie.model).replace('{AN}', String(new Date().getFullYear())).replace('{NR}', '');
      const vechi = await this.db.collection('avize').getFullList<Rand>({ filter: this.db.filter('numar~{:p}', { p: `${prefix}%` }), fields: 'numar', requestKey: null }), n = Math.max(Number(serie.start) - 1, ...vechi.map(x => String(x.numar)).filter(x => x.startsWith(prefix) && /^\d+$/.test(x.slice(prefix.length))).map(x => Number(x.slice(prefix.length)))) + 1, numar = prefix + String(n).padStart(Number(serie.cifre) || 5, '0');
      const f = idValid(c.client_ref) ? await this.db.collection('clienti').getOne<Rand>(c.client_ref, { requestKey: null }).catch(() => null) : null, client = f ? { nume: f.nume, cui: f.CUI, adresa: f.adresa, contact: f.persoana_contact, telefon: f.telefon } : { nume: c.client }, id = idNou(), b = this.db.createBatch();
      b.collection('avize').create({ id, numar, comanda: c.id, livrare: l.id, data: l.livrata_la || l.data || new Date().toISOString(), linii: (l.linii as LinieLivrare[]).map(x => { const a = art.get(x.articol); return { nume: a?.nume || 'Articol', descriere: a?.descriere || '', um: a?.um || 'buc', cantitate: x.cantitate }; }), firma: { ...s?.firma, nume: s?.nume_firma || '' }, client, adresa: text(i.adresa, 1000) || l.adresa, delegat: text(i.delegat), act: text(i.act, 100), masina: text(i.masina, 60), nota: text(i.nota_aviz, 2000) || l.nota, referinta: this.eticheta(c).slice(0, 200), stare: 'emis', autor: this.actor.id });
      b.collection('livrari').update(l.id, { document: numar }); jurnal(b, this.actor, 'comanda', c.id, 'aviz', `Aviz ${numar} emis`); await trimite(b); return { id, numar };
    });
  }
  async avizAnuleaza(id: unknown, i: Intrare) {
    this.rol('Avizul se anulează de vânzări sau producție.', 'vanzari', 'productie'); const a = await this.una('avize', id, 'Avizul'), motiv = text(i.motiv, 500); if (a.stare !== 'emis') throw eroare('Avizul este deja anulat.', 409); if (!motiv) throw eroare('Scrie motivul anulării.');
    const b = this.db.createBatch(); b.collection('avize').update(a.id, { stare: 'anulat', nota: [a.nota, `Anulat: ${motiv}`].filter(Boolean).join(' · ') }); if (idValid(a.livrare)) b.collection('livrari').update(a.livrare, { document: '' }); jurnal(b, this.actor, 'comanda', String(a.comanda), 'aviz', `Aviz ${a.numar} anulat: ${motiv}`); await trimite(b); return { ok: true };
  }
  async livrareActiune(id: unknown, actiune: string, i: Intrare) {
    this.rol('Nu ai drept de livrare.', 'vanzari', 'productie', 'productie_hala', 'aprovizionare');
    const l = await this.una('livrari', id, 'Livrarea');
    return peRand(`livrari:${l.comanda}`, async () => {
      const x = await this.una('livrari', id, 'Livrarea'), c = await this.comanda(l.comanda), b = this.db.createBatch();
      if (actiune === 'confirma') { if (x.stare !== 'planificata') throw eroare('Livrarea nu mai este planificată.', 409); b.collection('livrari').update(x.id, { stare: 'livrata', livrata_la: new Date().toISOString(), destinatar: text(i.destinatar) || x.destinatar, document: text(i.document) || x.document }); jurnal(b, this.actor, 'comanda', c.id, 'livrat', 'Livrarea planificată a fost confirmată'); anunta(b, this.actor, 'livrare_efectuata', await this.agent(c), `${c.client} · ${c.titlu}`, link(c.id), { comanda: c.id }); }
      else { const motiv = text(i.motiv, 500); if (x.stare === 'anulata') throw eroare('Livrarea este deja anulată.', 409); if (x.stare === 'livrata') { this.rol('Numai producția poate anula o livrare efectuată.', 'productie'); if (!motiv) throw eroare('Scrie motivul anulării.'); } for (const a of await this.db.collection('avize').getFullList<Rand>({ filter: this.db.filter('livrare={:l} && stare="emis"', { l: x.id }), requestKey: null })) b.collection('avize').update(a.id, { stare: 'anulat', nota: [a.nota, `Anulat odată cu livrarea${motiv ? `: ${motiv}` : ''}`].filter(Boolean).join(' · ') }); b.collection('livrari').update(x.id, { stare: 'anulata', nota: [x.nota, motiv].filter(Boolean).join(' · ') }); jurnal(b, this.actor, 'comanda', c.id, 'livrare_anulata', `Livrare anulată${motiv ? `: ${motiv}` : ''}`); }
      await trimite(b); await this.starea(c.id); return { ok: true };
    });
  }
  private async starea(id: string) {
    const c = await this.comanda(id), s = situatieLivrari(await this.toate('comenzi_articole', id) as unknown as Articol[], await this.toate('livrari', id) as unknown as Livrare[]); if (!s.length || c.status === 'anulata') return;
    const tot = s.every(x => x.ramas === 0), ceva = s.some(x => x.livrat > 0), status = tot ? 'livrat' : ceva ? 'livrat_partial' : ['livrat', 'livrat_partial'].includes(String(c.status)) ? 'in_productie' : c.status;
    if (status !== c.status) await this.db.collection('comenzi').update(id, { status, livrata_la: tot ? new Date().toISOString() : null }, { requestKey: null });
  }

  // ——— Termen: cererea agentului nu mută calendarul; decide producția ———
  async termen(id: unknown, i: Intrare) {
    this.rol('Termenul se cere de vânzări.', 'vanzari', 'productie'); const c = await this.comanda(id), nou = data(i.data, 'Termenul'), motiv = text(i.motiv, 500); if (!nou) throw eroare('Alege data cerută.');
    const b = this.db.createBatch(); b.collection('comenzi').update(c.id, { termen_solicitat: nou, termen_solicitat_motiv: motiv }); jurnal(b, this.actor, 'comanda', c.id, 'termen_cerut', `Termen cerut: ${nou.slice(0, 10)}${motiv ? ` (${motiv})` : ''}`); anunta(b, this.actor, 'termen_cerut', await persoaneCuRol(this.db, 'productie'), `${ziua(nou)} · ${c.titlu}${motiv ? `: ${motiv}` : ''}`, link(c.id), { comanda: c.id }); await trimite(b); return { ok: true };
  }
  async termenDecizie(id: unknown, i: Intrare) {
    this.rol('Termenul se stabilește de directorul de producție.', 'productie'); const c = await this.comanda(id), b = this.db.createBatch(), nota = text(i.nota, 500), ales = i.data ? data(i.data, 'Termenul') : i.accepta === true ? String(c.termen_solicitat || '') : '';
    if (ales) { b.collection('comenzi').update(c.id, { termen_limita: ales, tip_deadline: 'fix', termen_solicitat: null, termen_solicitat_motiv: '' }); jurnal(b, this.actor, 'comanda', c.id, 'termen', `Termen stabilit: ${ales.slice(0, 10)}${nota ? ` (${nota})` : ''}`, { inainte: c.termen_limita, dupa: ales }); }
    else { if (!c.termen_solicitat) throw eroare('Nu există un termen cerut.', 409); if (!nota) throw eroare('Scrie motivul pentru agent.'); b.collection('comenzi').update(c.id, { termen_solicitat: null, termen_solicitat_motiv: '' }); jurnal(b, this.actor, 'comanda', c.id, 'termen_refuzat', `Termenul cerut nu poate fi respectat: ${nota}`); }
    anunta(b, this.actor, 'termen_raspuns', await this.agent(c), ales ? `Stabilit ${ziua(ales)} · ${c.titlu}` : `Termenul cerut nu poate fi respectat: ${nota} · ${c.titlu}`, link(c.id), { comanda: c.id }); await trimite(b); return { ok: true };
  }

  // ——— Consumuri: mișcarea de stoc și costul comenzii se scriu împreună ———
  async consum(comanda: unknown, i: Intrare) {
    this.rol('Consumurile se notează de aprovizionare, producție sau hală.', 'aprovizionare', 'productie', 'productie_hala', 'operator'); const c = await this.comanda(comanda);
    return peRand('stoc', async () => {
      const x = i.id ? await this.una('consumuri', i.id, 'Consumul') : null; if (x && x.comanda !== c.id) throw eroare('Consumul aparține altei comenzi.');
      const doarHala = !are(this.actor, 'aprovizionare', 'productie');
      let nume = text(i.nume, 200) || String(x?.nume || ''), um = text(i.um, 20) || String(x?.um || 'buc'), pret = x ? Number(x.pret_unitar) : 0, moneda = String(x?.moneda || 'RON'), sursa: { col: string; id: string; camp: string; stoc: number } | null = null;
      const material = idValid(i.material) ? i.material : x?.material as string | undefined, format = idValid(i.format) ? i.format : x?.format as string | undefined;
      if (material) {
        const m = await this.una('materiale', material, 'Materialul'), f = format ? await this.una('formate', format, 'Formatul') : null; if (f && f.material_id !== m.id) throw eroare('Formatul nu aparține materialului.');
        sursa = f ? { col: 'formate', id: f.id, camp: 'stoc', stoc: Number(f.stoc) || 0 } : { col: 'materiale', id: m.id, camp: 'stoc_curent', stoc: Number(m.stoc_curent) || 0 };
        if (!x) { nume = f ? `${m.nume} · ${f.nume}` : String(m.nume); um = f ? 'buc' : String(m.unitate_masura || 'buc'); pret = f ? Number(f.pret_unitar) || Number(m.pret_unitar) * (Number(f.factor_conversie) || 0) : Number(m.pret_unitar) || 0; moneda = String((f?.pret_unitar ? f.moneda : '') || m.moneda || 'RON'); }
      }
      if (!nume) throw eroare('Alege materialul sau scrie denumirea.');
      if (!doarHala && i.pret_unitar !== undefined && i.pret_unitar !== '') { pret = cat(i.pret_unitar, 'Prețul'); moneda = i.moneda === 'EUR' ? 'EUR' : i.moneda === 'RON' ? 'RON' : moneda; }
      const v = (k: string) => i[k] === undefined || i[k] === '' ? Number(x?.[k] || 0) : cat(i[k], k), ridicat = v('ridicat'), folosit = v('folosit'), returnat = v('returnat'), pierdut = v('pierdut');
      if (folosit + returnat + pierdut > ridicat + 1e-6) throw eroare('Folosit + returnat + pierdut depășește cantitatea ridicată.');
      const delta = Math.round(((ridicat - returnat) - (Number(x?.ridicat || 0) - Number(x?.returnat || 0))) * 1e6) / 1e6; if (sursa && delta > sursa.stoc + 1e-6) throw eroare(`Stoc insuficient: mai sunt ${sursa.stoc} ${um}.`, 409);
      const s = await setari(this.db), b = this.db.createBatch(), id = x?.id || idNou(), camp = { nume, um, estimat: doarHala ? Number(x?.estimat || 0) : v('estimat'), ridicat, folosit, returnat, pierdut, pret_unitar: pret, moneda, curs: Number(x?.curs) || Number(c.curs_preferential) || Number(c.curs_la_data_comenzii) || s.curs, nota: text(i.nota, 1000) || x?.nota || '', autor: this.actor.id, articol: idValid(i.articol) ? i.articol : x?.articol || null };
      if (x) b.collection('consumuri').update(id, { ...camp, revizie: cat(i.revizie, 'Revizia') + 1 }); else b.collection('consumuri').create({ id, comanda: c.id, material: material || null, format: format || null, ...camp, revizie: 1 });
      if (sursa && delta) { b.collection(sursa.col).update(sursa.id, { [`${sursa.camp}-`]: delta }); b.collection('stoc_miscari').create({ material_id: material, format_id: format || null, comanda_id: c.id, user_id: this.actor.id, tip: delta > 0 ? 'iesire' : 'intrare', cantitate: Math.abs(delta), lucrare: this.eticheta(c).slice(0, 300) }); }
      jurnal(b, this.actor, 'comanda', c.id, 'consum', `${nume}: ridicat ${ridicat}, folosit ${folosit}, returnat ${returnat}, pierdut ${pierdut} ${um}`); await trimite(b); return { id };
    });
  }
  async cost(comanda: unknown, i: Intrare) {
    this.rol('Costurile se completează de producție.', 'productie'); const c = await this.comanda(comanda), b = this.db.createBatch();
    if (i.sterge) { const x = await this.una('costuri_comanda', i.sterge, 'Costul'); if (x.comanda !== c.id) throw eroare('Costul aparține altei comenzi.'); b.collection('costuri_comanda').delete(x.id); jurnal(b, this.actor, 'comanda', c.id, 'cost', `Cost șters: ${x.nume || x.tip}`); await trimite(b); return { ok: true }; }
    const tip = COSTURI.includes(String(i.tip)) ? String(i.tip) : 'alte', camp = { tip, nume: text(i.nume), cantitate: cat(i.cantitate || 0, 'Cantitatea'), um: text(i.um, 20), estimat: cat(i.estimat || 0, 'Estimarea'), cost_unitar: cat(i.cost_unitar || 0, 'Costul'), moneda: i.moneda === 'EUR' ? 'EUR' : 'RON', autor: this.actor.id };
    if (i.id) { const x = await this.una('costuri_comanda', i.id, 'Costul'); if (x.comanda !== c.id) throw eroare('Costul aparține altei comenzi.'); b.collection('costuri_comanda').update(x.id, camp); } else b.collection('costuri_comanda').create({ comanda: c.id, ...camp });
    jurnal(b, this.actor, 'comanda', c.id, 'cost', `Cost: ${camp.nume || tip}`); await trimite(b); return { ok: true };
  }
  private async estimarea(comanda: string, moneda: 'RON' | 'EUR', curs: number, tva: number) {
    const f = this.db.filter('comanda_id={:comanda}', { comanda }), [articole, estimari] = await Promise.all([this.db.collection('estimari_articole').getFullList<Rand>({ filter: f, sort: 'created', requestKey: null }), this.db.collection('estimari').getFullList<Rand>({ filter: f, sort: 'created', requestKey: null })]);
    return articoleEstimate(articole as unknown as { id: string; nume?: string; tiraj?: number }[], estimari as unknown as EstimarePret[], moneda, curs, tva);
  }
  async postcalcul(comanda: unknown) {
    this.rol('Postcalculul este vizibil pentru vânzări și producție.', 'vanzari', 'productie'); const c = await this.comanda(comanda), s = await setari(this.db), curs = Number(c.curs_preferential) || Number(c.curs_la_data_comenzii) || s.curs;
    const [consumuri, costuri, estimate, mutari] = await Promise.all([this.toate('consumuri', c.id) as unknown as Promise<Consum[]>, this.toate('costuri_comanda', c.id) as unknown as Promise<Cost[]>, this.estimarea(c.id, s.moneda, curs, s.tva), this.db.collection('workflow_issue_commits').getFullList<Rand>({ filter: this.db.filter('issue_key={:id} && fingerprint="procurement:stock-state"', { id: c.id }), requestKey: null })]);
    const mutate = Object.fromEntries(mutari.map(m => m.cursor as { rowId?: string; transferred?: number } | null).filter(m => m?.rowId).map(m => [m!.rowId!, Number(m!.transferred) || 0])), json = (v: unknown) => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return null; } };
    const suma = (fel: string) => estimate.reduce((t, a) => t + a.randuri.filter(r => r.fel === fel).reduce((x, r) => x + r.cost, 0) / a.tirajCalcul * a.tiraj, 0), estimat = { materiale: suma('material'), procese: suma('proces'), incomplet: estimate.some(a => a.incomplet || !a.randuri.length) };
    try {
      const achizitii = costAchizitii(lista(json(c.necesar_aprovizionare)) as RandAchizitie[], consumuri, mutate, (json(c.aprovizionare_extra) as { moneda_preturi?: string } | null)?.moneda_preturi === 'RON' ? 'RON' : 'EUR', s.moneda, curs);
      return { ...postcalcul(consumuri, costuri, c.valoare_totala ? { suma: Number(c.valoare_totala), moneda: String(c.moneda_valoare_totala || 'RON') } : null, s.moneda, curs, achizitii, estimat), moneda: s.moneda, curs };
    } catch (e) { throw eroare(`${(e as Error).message} Completează cursul în Administrare, Firma și modulele.`, 422); }
  }
  /** Operațiile din estimare devin costuri ale comenzii, care se corectează apoi cu valorile reale. */
  async costuriDinEstimare(comanda: unknown) {
    this.rol('Costurile se completează de producție.', 'productie'); const c = await this.comanda(comanda), s = await setari(this.db), curs = Number(c.curs_preferential) || Number(c.curs_la_data_comenzii) || s.curs;
    return peRand(`costuri:${c.id}`, async () => {
      const existente = new Set((await this.toate('costuri_comanda', c.id)).map(x => String(x.nume).trim().toLowerCase())), b = this.db.createBatch(); let n = 0;
      for (const a of await this.estimarea(c.id, s.moneda, curs, s.tva)) for (const r of a.randuri) {
        const nume = text(a.nume ? `${r.nume} (${a.nume})` : r.nume, 200), total = Math.round(r.cost / a.tirajCalcul * a.tiraj * 100) / 100; if (r.fel !== 'proces' || !(total > 0) || existente.has(nume.toLowerCase()) || n >= 90) continue;
        const cantitate = Math.round(r.cantitate / a.tirajCalcul * a.tiraj * 1000) / 1000 || 1; existente.add(nume.toLowerCase()); n++;
        b.collection('costuri_comanda').create({ comanda: c.id, tip: 'manopera', nume, cantitate, um: text(r.format, 20), estimat: total, cost_unitar: Math.round(total / cantitate * 1e4) / 1e4, moneda: s.moneda, autor: this.actor.id });
      }
      if (!n) throw eroare('Estimarea nu are alte operații cu preț.', 409); jurnal(b, this.actor, 'comanda', c.id, 'cost', n === 1 ? 'O operație preluată din estimare' : `${n} operații preluate din estimare`); await trimite(b); return { create: n };
    });
  }
  /** Scăderea din hală, prin scanare: stocul și mișcarea se scriu într-o singură tranzacție. */
  async scade(i: Intrare) {
    this.rol('Nu ai drept de scădere din stoc.', 'operator', 'productie_hala', 'productie', 'aprovizionare', 'dtp', 'proiectare');
    const c = await this.comanda(i.comanda), f = await this.una('formate', i.format, 'Formatul'), n = cat(i.cantitate, 'Cantitatea', { min: 0.000001 });
    await this.consum(c.id, { material: f.material_id, format: f.id, ridicat: n, folosit: n }); return { stoc: Number((await this.una('formate', f.id, 'Formatul')).stoc) };
  }

  // ——— Delegări ———
  async delegare(i: Intrare) {
    const rol = String(i.rol); if (!['productie', 'vanzari', 'aprovizionare'].includes(rol)) throw eroare('Alege rolul delegat.'); this.rol('Poți delega numai rolul tău.', rol);
    const delegat = cere(i.delegat, 'Persoana'), titular = are(this.actor) && idValid(i.titular) ? i.titular : this.actor.id, de = data(i.de_la, 'Începutul'), pana = data(i.pana_la, 'Sfârșitul'); if (delegat === titular) throw eroare('Alege altă persoană.');
    const inceput = new Date(de); inceput.setHours(0, 0, 0, 0); const sfarsit = new Date(pana); sfarsit.setHours(23, 59, 59, 0); if (!de || !pana || sfarsit <= inceput || sfarsit.getTime() - inceput.getTime() > 92 * 864e5) throw eroare('Alege un interval de cel mult trei luni.');
    const b = this.db.createBatch(); b.collection('delegari').create({ titular, delegat, rol, de_la: inceput.toISOString(), pana_la: sfarsit.toISOString(), motiv: text(i.motiv, 500), revocata: false }); jurnal(b, this.actor, 'delegare', delegat, 'delegare', `Rolul ${rol} delegat până la ${sfarsit.toISOString().slice(0, 10)}`); anunta(b, this.actor, 'delegare', [delegat], `${this.actor.nume} ți-a delegat rolul „${rol}” până la ${sfarsit.toLocaleDateString('ro-RO')}.`, '/'); await trimite(b); return { ok: true };
  }
  async revoca(id: unknown) { const d = await this.una('delegari', id, 'Delegarea'); if (d.titular !== this.actor.id && !are(this.actor)) throw eroare('Numai titularul sau administratorul poate revoca delegarea.', 403); const b = this.db.createBatch(); b.collection('delegari').update(d.id, { revocata: true }); jurnal(b, this.actor, 'delegare', String(d.delegat), 'revocare', 'Delegarea a fost revocată'); await trimite(b); return { ok: true }; }
}
