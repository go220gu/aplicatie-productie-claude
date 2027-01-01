const BIROU = ['admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'aprovizionare'];
const are = (auth, rol) => !!auth && auth.collection().name === 'users' && auth.getStringSlice('roluri').includes(rol);
// Ce setări poate schimba fiecare tip de utilizator, până când administratorul alege altfel. Aceeași listă este în frontend/lib/setariRoluri.ts.
const SETARI_ROL = { birou: ['aspect', 'meniu', 'servicii', 'workflows', 'statusuri', 'tipologii'], hala: ['aspect'] };
const norma = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/[\s-]+/g, '_');
const stareComanda = (app, slug) => { let r = null; try { r = app.findFirstRecordByFilter('workflow_statuses', 'slug = {:s}', { s: slug }); } catch (_) { /* status necunoscut */ } return { livrata: [slug, r && r.getString('nume')].some(x => /^(livrat|livrata|livrate|delivered)$/.test(norma(x))), ordine: r ? r.getInt('ordine') : 0 }; };
module.exports = {
  are,
  poateSetarea: (app, auth, id) => {
    if (are(auth, 'admin')) return true; if (!auth || auth.collection().name !== 'users' || auth.getBool('dezactivat')) return false;
    let alese = {}; try { alese = JSON.parse(toString(app.findRecordsByFilter('app_settings', 'id != ""', '', 1, 0)[0].get('setari_roluri'))) || {}; } catch (_) { /* nealese încă */ }
    return auth.getStringSlice('roluri').some(r => (Array.isArray(alese[r]) ? alese[r] : BIROU.includes(r) ? SETARI_ROL.birou : SETARI_ROL.hala).includes(id));
  },
  /** Cursul zilei se păstrează la fiecare cerere devizată, ofertă trimisă și necesar trimis; de două ori în aceeași zi, cu același curs, rămâne un singur rând. */
  cursIstoric: (app, rand) => {
    let zi = {}, curs = 0; try { const s = app.findRecordsByFilter('app_settings', 'id != ""', '', 1, 0)[0]; zi = JSON.parse(toString(s.get('curs_zi'))) || {}; curs = Number(zi.curs) || s.getFloat('curs_eur'); } catch (_) { /* fără setări */ }
    if (!(curs > 0)) return; const c = rand.comanda || '', q = rand.cerere || '', azi = new DateTime().string().slice(0, 10);
    if (app.countRecords('curs_istoric', $dbx.exp('eveniment = {:e} AND comanda = {:c} AND cerere = {:q} AND curs = {:k} AND created >= {:z}', { e: rand.eveniment, c, q, k: curs, z: azi })) > 0) return;
    app.save(new Record(app.findCollectionByNameOrId('curs_istoric'), Object.assign({ curs, data_curs: String(zi.data || '').slice(0, 10), sursa: String(zi.sursa || 'setări') }, rand)));
  },
  /** Contul care este al agentului: aceeași adresă de e-mail sau același nume, în orice ordine și fără diacritice. Dacă se potrivesc mai multe conturi, alege administratorul. */
  contulAgentului: (app, agent) => {
    const cheie = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).sort().join(' '), mail = agent.getString('email').trim().toLowerCase(), nume = cheie(agent.getString('nume'));
    const conturi = app.findRecordsByFilter('users', 'dezactivat != true', '', 0, 0), una = (l) => l.length === 1 ? l[0].id : '';
    return mail && una(conturi.filter(u => u.email().toLowerCase() === mail)) || nume && una(conturi.filter(u => [u.getString('nume_complet'), u.getString('name'), u.getString('login_name')].some(n => cheie(n) === nume))) || '';
  },
  CAMPURI_COMERCIALE: {
    comenzi: ['valoare_totala', 'valoare_cu_tva', 'moneda_valoare_totala', 'elemente_oferta', 'curs_la_data_comenzii', 'curs_preferential', 'oferta_ref'],
    comenzi_articole: ['pret_unitar', 'moneda', 'cost_estimat'],
    materiale: ['pret_unitar', 'pret_baza'], formate: ['pret_unitar'], clienti: ['info_extra', 'CUI'],
  },
  CAMPURI_PROTEJATE_COMANDA: ['titlu', 'client', 'client_ref', 'agent_vanzari_ref', 'este_ferma', 'ibee_id', 'ibee_link', 'valoare_totala', 'valoare_cu_tva', 'elemente_oferta', 'termen_limita', 'cerere_ref', 'oferta_ref', 'numar'],
  doarHala: (info) => {
    const auth = info && info.auth;
    if (!auth || auth.collection().name !== 'users') return false;
    const roluri = auth.getStringSlice('roluri');
    return !roluri.some(r => BIROU.includes(r));
  },
  inProductie: (record) => {
    let plan = {}; try { plan = JSON.parse(toString(record.get('planificare_resurse'))) || {}; } catch (_) { /* fără plan */ }
    return !Array.isArray(plan) && Object.keys(plan).length > 0 && !/^(cerere|livrat|livrata|livrate|anulata)$/.test(record.getString('status'));
  },
  /** Data livrării urmează statusul: se pune când comanda devine livrată și se șterge când iese din livrate. Un status al firmei aflat după „Livrată” (de exemplu „Facturată”) păstrează data. */
  dataLivrarii: (app, record, inainte) => {
    const acum = record.getString('status'); if (acum === inainte) return;
    const nou = stareComanda(app, acum), vechi = stareComanda(app, inainte); if (nou.livrata) { if (!vechi.livrata && !record.getString('livrata_la')) record.set('livrata_la', new DateTime()); return; }
    if (!record.getString('livrata_la')) return; if (acum !== 'anulata' && nou.ordine > app.findRecordsByFilter('workflow_statuses', 'slug = "livrat" || slug = "livrata"', '', 1, 0).reduce((m, r) => r ? r.getInt('ordine') : m, 1e9)) return;
    record.set('livrata_la', '');
  },
  /** Singura colorare automată din calendar: când comanda devine livrată, cartonașele ei se fac verzi, orice culoare ar avea. La orice altă schimbare culoarea rămâne cea aleasă de om. Montajele (`mtj…`) nu se livrează, deci nu se colorează. Aceeași alegere a verdelui este în frontend/lib/calendarLegenda.ts. */
  cartonaseLivrate: (app, id, acum, inainte) => {
    if (/^mtj/.test(String(id)) || acum === inainte || !stareComanda(app, acum).livrata || stareComanda(app, inainte).livrata) return;
    let legenda = null; try { legenda = JSON.parse(toString(app.findRecordsByFilter('app_settings', 'id != ""', '', 1, 0)[0].get('calendar_legenda'))); } catch (_) { /* legenda implicită */ }
    const c = Array.isArray(legenda) && legenda.find(x => x && String(x.id).trim().toLowerCase() === 'done'), [r, g, b] = c ? [1, 3, 5].map(i => parseInt(String(c.culoare).slice(i, i + 2), 16)) : [0, 1, 0], verde = g > r && g > b ? 'done' : 'green';
    for (const x of app.findRecordsByFilter('calendar_entries', 'comanda = {:id} && group_id !~ "machine-task:"', '', 0, 0, { id })) { if (x.getString('color') === verde) continue; x.set('color', verde); app.save(x); }
  },
  json: (record, camp) => {
    try { return JSON.parse(toString(record.get(camp))) || {}; } catch (_) { return {}; }
  },
  /** Adevărat numai dacă o legătură a fost golită pentru că înregistrarea spre care ducea a fost ștearsă. */
  legaturaDisparuta: (app, record) => {
    const vechi = record.original();
    for (const nume of record.collection().fields.fieldNames()) {
      const camp = record.collection().fields.getByName(nume); if (camp.type() !== 'relation') continue;
      const ramase = record.getStringSlice(nume).map(String), scoase = vechi.getStringSlice(nume).map(String).filter(id => !ramase.includes(id));
      if (scoase.length && scoase.every(id => app.countRecords(camp.collectionId, $dbx.hashExp({ id })) === 0)) return true;
    }
    return false;
  },
  pastreazaAdministrator: (e, ramane) => {
    if (ramane || !e.record.original().getStringSlice('roluri').includes('admin')) return;
    const altii = $app.countRecords('users', $dbx.exp("roluri LIKE '%\"admin\"%' AND dezactivat != 1 AND id != {:id}", { id: e.record.id }));
    if (altii < 1) throw new BadRequestError('Acesta este singurul administrator activ. Desemnează întâi alt administrator.');
  },
};
