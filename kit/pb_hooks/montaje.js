// Montajele urmează calendarul: ziua cartonașului devine data montajului, iar departamentul pe care este tras își aduce oamenii.
const esteMontaj = (id) => /^mtj[a-z0-9]{12}$/.test(String(id || '')), zi = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const json = (r, camp, altfel) => { try { return JSON.parse(toString(r.get(camp))) || altfel; } catch (_) { return altfel; } };
const montajul = (app, comanda) => { try { return app.findFirstRecordByFilter('montaje', 'comanda = {:c}', { c: comanda }); } catch (_) { return null; } };
const ziua = (z) => z.split('-').reverse().join('.'), dinPlan = (p) => { const d = new Date(String((p && p.start) || '')); return p && p.start && !isNaN(d.getTime()) ? zi(d) : ''; };
/** Zilele fac un singur interval și când lipsește numai sfârșitul de săptămână dintre ele. */
function interval(zile) {
  for (let i = 1; i < zile.length; i++) for (const d = new Date(`${zile[i - 1]}T12:00:00Z`); ;) { d.setUTCDate(d.getUTCDate() + 1); const z = d.toISOString().slice(0, 10); if (z >= zile[i]) break; if (![0, 6].includes(d.getUTCDay())) return null; }
  return { data: zile[0], pana_la: zile.length > 1 ? zile[zile.length - 1] : '' };
}
function anunta(app, auth, event, conturi, comanda, mesaj) {
  const firesc = [...new Set(conturi)].filter(u => u && u !== auth.id); if (!firesc.length) return;
  app.save(new Record(app.findCollectionByNameOrId('notification_outbox'), { kind: 'cursor', state: 'pending', attempts: 0, user_id: auth.id, due: new DateTime(), data: { notice: true, event, mesaj: mesaj.slice(0, 1000), link: `/montaje?id=${comanda}`, firesc, comanda } }));
}
const conturile = (app, nume) => app.findRecordsByFilter('global_tags', 'tip = "persoana"', '', 0, 0).filter(t => nume.includes(t.getString('nume')) || nume.includes(t.id)).flatMap(t => t.getStringSlice('user_associated'));
/** Mașina merge odată cu montajul; cea aleasă înainte de dată intră acum în programul ei. */
function transport(app, m, comanda, data, veche) {
  const T = 'transport_program_entries', o = app.findRecordsByFilter(T, 'comanda_id = {:c}', 'data', 0, 0, { c: comanda }), x = o.find(y => y.getString('data').slice(0, 10) === veche) || o[0], masina = x ? x.getString('vehicle_id') : m.getString('masina'); if (!masina || x && x.getString('data').slice(0, 10) === data) return;
  const ultima = app.findRecordsByFilter(T, 'vehicle_id = {:v} && data ~ {:d}', '-ordine', 1, 0, { v: masina, d: data })[0], r = x || new Record(app.findCollectionByNameOrId(T), { vehicle_id: masina, comanda_id: comanda, adresa: m.getString('adresa') }); r.set('data', data); r.set('ordine', ultima ? ultima.getInt('ordine') + 1 : 0); app.save(r);
}
function pune(app, auth, m, comanda, x, inCalendar) {
  const veche = m.getString('data'), schimbat = veche !== x.data || m.getString('pana_la') !== x.pana_la; if (!schimbat && m.getBool('in_calendar') === inCalendar) return;
  m.set('data', x.data); m.set('pana_la', x.pana_la); m.set('in_calendar', inCalendar); m.set('revizie', m.getInt('revizie') + 1); app.save(m); if (!schimbat) return; transport(app, m, comanda, x.data, veche);
  const c = app.findRecordById('comenzi', comanda); c.set('tip_deadline', x.pana_la ? 'flexibil' : 'fix'); c.set('data_start', `${x.data} 12:00:00.000Z`); c.set('termen_limita', `${x.pana_la || x.data} 12:00:00.000Z`); app.save(c);
  anunta(app, auth, 'montaj_modificat', conturile(app, c.getStringSlice('tags_persoane')), comanda, [`${c.getString('titlu')}: ${c.getString('client')}`, x.pana_la ? `${ziua(x.data)} – ${ziua(x.pana_la)}` : ziua(x.data), m.getString('adresa')].filter(Boolean).join(' · '));
}
const cartonase = (app, comanda) => [...new Set(app.findRecordsByFilter('calendar_entries', 'comanda = {:c} && group_id !~ "machine-task:" && day != "0000-00-00"', 'day', 0, 0, { c: comanda }).map(x => x.getString('day')).filter(z => /^\d{4}-\d{2}-\d{2}$/.test(z)))].sort();
module.exports = {
  /** Numai mutările făcute de om: serverul aplicației scrie data și cartonașele împreună. */
  deOm: (e) => !!e.auth && e.auth.collection().name === 'users',
  esteMontaj,
  dinCalendar: (app, auth, comanda) => {
    if (!esteMontaj(comanda)) return; const m = montajul(app, comanda); if (!m || m.getString('stare') !== 'programat') return;
    const zile = cartonase(app, comanda), x = zile.length ? interval(zile) : null; if (x) pune(app, auth, m, comanda, x, true);
  },
  /** Departamentul nou își aduce oamenii; cei puși deja rămân, iar cei scoși din formular nu revin. */
  oamenii: (app, r) => {
    const vechi = r.original(), chei = (x) => [...x.getStringSlice('tags_utilaje').map(t => t.trim()), ...Object.keys(json(x, 'planificare_resurse', {}))], avea = chei(vechi), noi = chei(r).filter(k => !avea.includes(k)); if (!noi.length) return [];
    const u = app.findRecordsByFilter('global_tags', 'tip = "utilaj"', '', 0, 0), al = (k) => u.filter(t => k === t.getString('nume').trim() || k.startsWith(`${t.getString('nume').trim()}_`)).sort((a, b) => b.getString('nume').length - a.getString('nume').length)[0], dep = [...new Map(noi.map(al).filter(Boolean).filter(t => !avea.some(k => { const v = al(k); return v && v.id === t.id; })).map(t => [t.id, t])).values()];
    const are = r.getStringSlice('tags_persoane'), ids = [...new Set(dep.flatMap(t => t.getStringSlice('linked_operators')))], adauga = ids.length ? app.findRecordsByIds('global_tags', ids).filter(t => t && t.getString('tip') === 'persoana' && !are.includes(t.getString('nume')) && !are.includes(t.id)).map(t => t.getString('nume')) : []; if (adauga.length) r.set('tags_persoane', [...are, ...adauga]); return adauga;
  },
  /** Fără dată și fără cartonaș, montajul ia ziua în care a fost pus pe departament și o urmează cât timp nu are altă dată. */
  dinDepartament: (app, auth, r, inainte, oameni) => {
    const m = montajul(app, r.id); if (!m || m.getString('stare') !== 'programat') return; const plan = json(r, 'planificare_resurse', {}), cheie = Object.keys(plan).find(k => dinPlan(plan[k]) && dinPlan(plan[k]) !== dinPlan(inainte[k])), data = m.getString('data');
    if (oameni.length) { m.set('revizie', m.getInt('revizie') + 1); app.save(m); anunta(app, auth, 'montaj_atribuit', conturile(app, oameni), r.id, [`${r.getString('titlu')}: ${r.getString('client')}`, data && ziua(data), m.getString('adresa')].filter(Boolean).join(' · ')); }
    if (cheie && (!data || data === dinPlan(inainte[cheie])) && !cartonase(app, r.id).length) pune(app, auth, m, r.id, { data: dinPlan(plan[cheie]), pana_la: '' }, false);
  },
  planul: (r) => json(r, 'planificare_resurse', {}),
};
