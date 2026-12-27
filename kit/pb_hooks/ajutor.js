const BIROU = ['admin', 'vanzari', 'proiectare', 'dtp', 'productie', 'aprovizionare'];
const are = (auth, rol) => !!auth && auth.collection().name === 'users' && auth.getStringSlice('roluri').includes(rol);
module.exports = {
  are,
  CAMPURI_COMERCIALE: {
    comenzi: ['valoare_totala', 'moneda_valoare_totala', 'elemente_oferta', 'curs_la_data_comenzii', 'curs_preferential', 'oferta_ref'],
    comenzi_articole: ['pret_unitar', 'moneda', 'cost_estimat'],
    materiale: ['pret_unitar', 'pret_baza'], formate: ['pret_unitar'], clienti: ['info_extra', 'CUI'],
  },
  CAMPURI_PROTEJATE_COMANDA: ['titlu', 'client', 'client_ref', 'agent_vanzari_ref', 'este_ferma', 'ibee_id', 'valoare_totala', 'elemente_oferta', 'termen_limita', 'cerere_ref', 'oferta_ref', 'numar'],
  doarHala: (info) => {
    const auth = info && info.auth;
    if (!auth || auth.collection().name !== 'users') return false;
    const roluri = auth.getStringSlice('roluri');
    return !roluri.some(r => BIROU.includes(r));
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
