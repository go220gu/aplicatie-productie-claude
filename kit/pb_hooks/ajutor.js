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
  pastreazaAdministrator: (e, ramane) => {
    if (ramane || !e.record.original().getStringSlice('roluri').includes('admin')) return;
    const altii = $app.countRecords('users', $dbx.exp("roluri LIKE '%\"admin\"%' AND dezactivat != 1 AND id != {:id}", { id: e.record.id }));
    if (altii < 1) throw new BadRequestError('Acesta este singurul administrator activ. Desemnează întâi alt administrator.');
  },
};
