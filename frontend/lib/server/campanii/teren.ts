import type PocketBase from 'pocketbase';
import { extraLocatiei, FAZE_CAMPANIE, lucrarile, traseeleEchipei, type FazaCampanie, type LocatieTeren, type VedereEchipa, type ZiTeren } from '@/lib/campanii/teren';
import type { Echipa } from '@/lib/campanii/tipuri';
import { anunta, cere, cod, eroare, idNou, idValid, jurnal, lista, peRand, setari, text, trimite, type Actor, type Rand } from '../comercial/nucleu';
import { verificaLoc } from '@/lib/montaje';
import { adresaPunctului } from '../harta';
import { campurile, incarca, L, lucrarileCampaniei, O, planul, poza, POZE, pozele, S, type Date1 } from './date';

const MAX_POZE = 80;
/** Cine lucrează pe teren: un coleg cu cont sau o echipă cu acces temporar. Fără `echipa` înseamnă biroul, care poate lucra pe toate locațiile. */
export type Lucrator = { actor: Actor; echipa: string };
/** Echipele campaniei în care este pus contul, după eticheta lui de persoană. */
export async function etichetele(db: PocketBase, user: string) { const t = await db.collection('global_tags').getFullList<Rand>({ filter: 'tip="persoana"', fields: 'id,nume,user_associated', ...O }); return new Set(t.filter(x => lista([x.user_associated].flat()).includes(user)).flatMap(x => [x.id, S(x.nume)])); }
export const echipaMea = (e: readonly Echipa[], etichete: ReadonlySet<string>) => e.find(x => x.persoane.some(p => etichete.has(p)));
export const aleEchipei = (d: Date1, echipa: string) => new Set((planul(d.r)?.echipe[echipa]?.trasee || []).flatMap(t => t.opriri));

export async function vedereEchipa(db: PocketBase, campanie: string, echipa: string, actor: string, expira = ''): Promise<VedereEchipa> {
  const d = await incarca(db, campanie), e = d.echipe.find(x => x.id === echipa); if (!e) throw eroare('Echipa nu mai face parte din campanie.', 404); const [p, s] = await Promise.all([pozele(db, campanie), setari(db)]), plan = planul(d.r), ids = aleEchipei(d, echipa), cat = lucrarileCampaniei(d.r);
  // Locația terminată rămâne la echipa care a făcut-o, chiar dacă traseele s-au recalculat fără ea.
  for (const x of p) if (x.echipa === echipa) ids.add(S(x.locatie));
  const zile = (plan?.echipe[echipa]?.trasee || []).flatMap(t => t.zile.filter(z => z.opriri.length).map((z, i): ZiTeren & { nota: string } => ({ data: z.data, plecare: z.plecare, nota: i ? '' : t.nota || '', opriri: z.opriri.map(o => ({ locatie: o.locatie, start: o.start, stop: o.stop })) })));
  const locatii = d.locatii.filter(l => ids.has(l.id)).map((l): LocatieTeren => ({ id: l.id, denumire: l.denumire, adresa: l.adresa, navigare: l.precizie && (l.precizie !== 'localitate' || !l.adresa) ? `${l.lat}, ${l.lon}` : l.adresa, contact: l.contact, telefon: l.telefon, de_la: l.de_la, pana_la: l.pana_la, note: l.note, stare: l.stare, inceput_la: l.inceput_la, terminat_la: l.terminat_la, observatii: l.observatii, lucrari: lucrarile(l, cat), extra: extraLocatiei(l, campurile(d.r)), poze: p.filter(x => x.locatie === l.id).map(x => { const y = poza(x); return { id: y.id, faza: y.faza, foto: y.foto, nota: y.nota, problema: y.problema, autor_nume: y.autor_nume, created: y.created, loc: y.loc, a_mea: actor ? x.autor === actor : !x.autor && x.echipa === echipa }; }) }));
  return { fel: 'echipa', campanie: S(d.r.titlu), client: S(d.r.client), firma: S(s.firma.nume), semn: e.semn, culoare: e.culoare, nume: e.nume || e.sef, incheiata: d.r.stare === 'incheiata', expira, zile, locatii };
}
/** Poziția de pe telefon; dacă adresa nu a ajuns, o caută serverul. */
async function locul(v: unknown) { const l = verificaLoc(v); if (l && !l.adresa) l.adresa = (await adresaPunctului(`http://local/?lat=${l.lat}&lon=${l.lon}`)).slice(0, 600); return l; }
const imagine = (f: File[]) => { const x = f[0]; if (!x || !['image/jpeg', 'image/png', 'image/webp'].includes(x.type)) throw eroare('Alege o poză JPEG, PNG sau WebP.'); if (x.size > 5242880) throw eroare('Poza este prea mare.', 413); return x; };
export async function actiuneTeren(db: PocketBase, cine: Lucrator, campanie: string, a: string, i: Record<string, unknown>, fisiere: File[]) {
  const { actor, echipa } = cine, birou = !echipa;
  return peRand(`campanie:${cere(campanie, 'Campania')}`, async () => {
    const d = await incarca(db, campanie), l = d.locatii.find(x => x.id === i.locatie), plan = planul(d.r); if (d.r.stare === 'incheiata') throw eroare('Campania este încheiată.', 409); if (!plan) throw eroare('Traseele nu sunt încă stabilite.', 409);
    if (!l || !birou && !aleEchipei(d, echipa).has(l.id)) throw eroare('Locația nu este pe traseul echipei. Reîncarcă pagina.', 403);
    const b = db.createBatch(), acum = new Date().toISOString(), scrie = (x: Record<string, unknown>) => b.collection(L).update(l.id, x), incepe = l.stare === '' ? { stare: 'lucru', ...(l.inceput_la ? {} : { inceput_la: acum, inceput_de: actor.nume }) } : {}, noteaza = (ce: string, t: string) => jurnal(b, actor, 'campanie', campanie, ce, t.slice(0, 1900)), autor = S(d.r.autor), link = `/campanii?id=${campanie}`;
    const pozaMea = async (rau: string) => { const p = await db.collection(POZE).getOne<Rand>(cere(i.poza, 'Poza'), O).catch(() => null); if (!p || p.campanie !== campanie || p.locatie !== l.id) throw eroare(rau, 404); return p; };
    if (a === 'incepe') { if (l.stare) return { ok: true }; const loc = l.inceput_la ? null : await locul(i.loc); scrie({ ...incepe, ...(loc ? { inceput_lat: loc.lat, inceput_lon: loc.lon, inceput_adresa: loc.adresa, inceput_precizie: loc.precizie } : {}) }); }
    else if (a === 'bifa') { const x = l.lucrari[S(i.lucrare)]; if (!x) throw eroare('Lucrarea nu mai este pe listă. Reîncarcă pagina.', 404); if (l.stare === 'gata') throw eroare('Locația este terminată. Redeschide-o ca să schimbi ceva.', 409); const gata = i.gata === true; scrie({ ...incepe, lucrari: { ...l.lucrari, [S(i.lucrare)]: { ...x, gata, de: gata ? actor.nume : '', la: gata ? acum : '' } } }); }
    else if (a === 'gata') {
      if (l.stare === 'gata') return { ok: true }; scrie({ stare: 'gata', ...(l.inceput_la ? {} : { inceput_la: acum, inceput_de: actor.nume }), terminat_la: acum, terminat_de: actor.nume }); noteaza('locatie_gata', `Gata: ${l.denumire} (${actor.nume}).`); l.stare = 'gata';
      const gata = d.locatii.every(x => x.stare === 'gata'), t = d.echipe.flatMap(e => traseeleEchipei(plan, e, d.locatii).filter(x => x.t.opriri.includes(l.id) && x.gata === x.total).map(x => ({ e, x })))[0];
      if (gata) anunta(b, actor, 'campanie_terminata', [autor], `${d.r.titlu}: toate locațiile sunt gata.`, link); else if (t) anunta(b, actor, 'campanie_terminata', [autor], `${d.r.titlu}: echipa ${t.e.semn} a terminat traseul ${t.x.i + 1}.`, link);
    } else if (a === 'redeschide') { if (l.stare !== 'gata') return { ok: true }; scrie({ stare: 'lucru', terminat_la: '', terminat_de: '' }); noteaza('locatie_redeschisa', `Redeschisă: ${l.denumire} (${actor.nume}).`); }
    else if (a === 'urmeaza' && birou) scrie({ stare: '', inceput_la: '', inceput_de: '', inceput_lat: 0, inceput_lon: 0, inceput_adresa: '', inceput_precizie: 0, terminat_la: '', terminat_de: '' });
    else if (a === 'observatii') scrie({ observatii: text(i.observatii, 4000) });
    else if (a === 'poza') {
      const faza = S(i.faza) as FazaCampanie, id = idValid(i.id) ? i.id : idNou(), nota = text(i.nota, 2000); if (!Object.hasOwn(FAZE_CAMPANIE, faza)) throw eroare('Alege când a fost făcută poza.'); if (faza === 'problema' && !nota) throw eroare('Scrie care este problema.'); const loc = faza === 'geo' ? await locul(i.loc) : null, la = Date.parse(S(i.facuta_la)); if (faza === 'geo' && !loc) throw eroare('Poza cu geolocație nu are poziția. Fă-o din nou, cu locația telefonului pornită.');
      const ex = await db.collection(POZE).getOne<Rand>(id, O).catch(e => { if (cod(e) === 404) return null; throw e; }); if (ex) { if (ex.locatie !== l.id || S(ex.autor) !== actor.id) throw eroare('Identificator deja folosit.', 409); return { ok: true, poza: id }; }
      if ((await db.collection(POZE).getList(1, 1, { filter: db.filter('locatie={:l}', { l: l.id }), fields: 'id', ...O })).totalItems >= MAX_POZE) throw eroare(`O locație poate avea cel mult ${MAX_POZE} de poze.`, 409);
      const f = new FormData(), a_cui = echipa || d.echipe.find(e => aleEchipei(d, e.id).has(l.id))?.id || ''; for (const [k, v] of Object.entries({ id, campanie, locatie: l.id, faza, nota, problema: faza === 'problema' ? 'deschisa' : '', critic: String(faza === 'problema' && i.critic === true), echipa: a_cui, autor: actor.id, autor_nume: actor.nume })) f.set(k, v); if (loc) { for (const k of ['lat', 'lon', 'adresa', 'precizie'] as const) f.set(k, String(loc[k])); f.set('facuta_la', new Date(la > Date.now() - 864e5 && la <= Date.now() + 6e5 ? la : Date.now()).toISOString()); } if (fisiere.length || faza !== 'problema') f.set('foto', imagine(fisiere), 'poza.jpg'); await db.collection(POZE).create(f, O);
      if (l.stare === '') scrie(incepe); if (faza === 'problema') { noteaza('problema', `Problemă la ${l.denumire}: ${nota}`); anunta(b, actor, 'campanie_problema', [autor], `${l.denumire}${i.critic === true ? ', lucrul s-a oprit' : ''}: ${nota}`, link); } else if (l.stare !== '') return { ok: true, poza: id }; await trimite(b); return { ok: true, poza: id };
    } else if (a === 'poza-sterge') { const p = await pozaMea('Poza nu mai există.'); if (!birou && (actor.id ? p.autor !== actor.id : p.autor || p.echipa !== echipa)) throw eroare('Poza a fost pusă de altcineva.', 403); if (p.faza === 'problema' && !birou) throw eroare('O problemă semnalată se rezolvă, nu se șterge.'); b.collection(POZE).delete(p.id); b.collection('campanii').update(campanie, {}); }
    else if (a === 'rezolva') { const p = await pozaMea('Problema nu mai există.'); if (p.faza !== 'problema') throw eroare('Problema nu mai există.', 404); b.collection(POZE).update(p.id, { problema: i.deschisa === true ? 'deschisa' : 'rezolvata' }); noteaza('problema', `${i.deschisa === true ? 'Problemă redeschisă' : 'Problemă rezolvată'} la ${l.denumire}.`); }
    else if (a === 'ascunde' && birou) b.collection(POZE).update((await pozaMea('Poza nu mai există.')).id, { ascuns: i.ascuns === true });
    else throw eroare('Operație necunoscută.', 404);
    await trimite(b); return { ok: true };
  });
}
/** Poza protejată, citită de server după ce s-a verificat că are voie cine o cere. */
export async function fisierPoza(db: PocketBase, campanie: string, id: unknown, mic: boolean, voie: (p: Rand) => boolean | Promise<boolean>) {
  const p = await db.collection(POZE).getOne<Rand>(cere(id, 'Poza'), O).catch(() => null); if (!p || p.campanie !== campanie || !p.foto || !await voie(p)) throw eroare('Poza nu există.', 404);
  const x = await fetch(db.files.getURL(p, S(p.foto), { token: await db.files.getToken(O), ...(mic ? { thumb: '480x480' } : {}) }), { signal: AbortSignal.timeout(15000) }).catch(() => null); if (!x?.ok) throw eroare('Poza nu poate fi citită.', 404); return new Response(await x.arrayBuffer(), { headers: { 'Content-Type': x.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
}
