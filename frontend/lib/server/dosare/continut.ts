import type PocketBase from 'pocketbase';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { incarca, poza as pozaCampanie, pozele } from '../campanii/date';
import { cere, eroare, type Rand } from '../comercial/nucleu';
import { Montaje } from '../montaje/serviciu';
import { esteMontaj, type Montaj } from '@/lib/montaje';
import { procesMontaj, type Imagine } from '@/lib/montajPdf';
import { isSurveyJob, type SurveyJob, type SurveyJobPhoto } from '@/lib/surveyJobs';
import { excelCampanie, numestePoze } from './campanie';
import { clipa, extensia, numeFisier, unice } from './nume';

const O = { requestKey: null }, S = (v: unknown) => String(v ?? '');
export const FELURI = ['montaj', 'releveu', 'campanie'] as const;
export type Fel = typeof FELURI[number];
/** `automat`: fișierul este scris de aplicație și se înlocuiește când se schimbă `semn`. Restul se copiază o singură dată. */
export type Fisier = { cheie: string; cale: string; semn: string; automat?: true };
export type Continut = { fel: Fel; id: string; client: string; titlu: string; creat: string; dosare: string[]; fisiere: Fisier[] };
const semn = (x: unknown) => createHash('sha1').update(`1:${JSON.stringify(x)}`).digest('hex').slice(0, 16), sistem = (db: PocketBase) => new Montaje(db, { id: '', nume: '', roluri: ['admin'], pb: db }, 'edit');
const FAZA = { inainte: 'Inainte', dupa: 'Dupa', geo: 'Geolocatie', problema: 'Problema', referinta: '' } as const;
const firma = async (db: PocketBase) => S((await db.collection('app_settings').getList(1, 1, { fields: 'nume_firma', ...O })).items[0]?.nume_firma);
let scris: Promise<{ regular: string; bold: string }> | null = null;
const fonturi = () => scris ??= Promise.all(['Regular', 'Bold'].map(s => readFile(path.join(process.cwd(), `public/fonts/open-sans/OpenSans-${s}.ttf`), 'base64'))).then(([regular, bold]) => ({ regular, bold })).catch(e => { scris = null; throw e; });

async function adu(db: PocketBase, r: Rand, nume: unknown, thumb = '') {
  if (!nume) throw eroare('Fișierul nu există.', 404); const x = await fetch(db.files.getURL(r, S(nume), { token: await db.files.getToken(O), ...(thumb ? { thumb } : {}) }), { signal: AbortSignal.timeout(60000) }).catch(() => null);
  if (!x?.ok) throw eroare('Fișierul nu poate fi citit.', x?.status === 404 ? 404 : 503); return { date: Buffer.from(await x.arrayBuffer()), tip: x.headers.get('content-type') || 'application/octet-stream' };
}
/** Releveul citit de server, fără drepturile unui om. */
async function releveul(db: PocketBase, id: string) {
  const [s, c, photos] = await Promise.all([db.collection('workflow_issue_commits').getList<Rand>(1, 1, { filter: db.filter('issue_key={:id} && fingerprint="surveys:job"', { id }), sort: '-revision', ...O }), db.collection('comenzi').getOne<Rand>(id, { expand: 'agent_vanzari_ref', ...O }).catch(() => null), db.collection('site_survey_items').getFullList<SurveyJobPhoto>({ filter: db.filter('project={:id}', { id }), sort: 'at,id', ...O })]), r = s.items[0]; if (!r || !c) throw eroare('Releveul nu mai există.', 404);
  const cur = r.cursor as unknown as SurveyJob, mama = cur.parentOrder ? await db.collection('comenzi').getOne(cur.parentOrder, { fields: 'titlu,numar,ibee_id', ...O }).catch(() => null) : null;
  return { creat: S(c.created), photos, job: { ...cur, id, revision: Number(r.revision) || 0, client: S(c.client), agentName: S((c.expand?.agent_vanzari_ref as Rand | undefined)?.nume), parentTitle: mama ? [mama.ibee_id || mama.numar, mama.titlu].filter(Boolean).join(' · ') : '' } as SurveyJob };
}
export async function continut(db: PocketBase, fel: Fel, id: string): Promise<Continut> {
  const f = unice(), fisiere: Fisier[] = [], pune = (cheie: string, cale: string, ext: string, s = '1', automat = false) => { fisiere.push({ cheie, cale: f(cale, ext), semn: s, ...(automat ? { automat: true as const } : {}) }); };
  if (fel === 'montaj') {
    if (!esteMontaj(id)) throw eroare('Montajul nu există.', 404); const m = await sistem(db).citeste(id), c = await db.collection('comenzi').getOne(id, { fields: 'created', ...O }), nume = await firma(db), s = semn([m, nume]);
    pune('fisa', '1 Informatii/Fisa montajului - automat', '.pdf', s, true); if (m.stare === 'terminat' || m.semnat_la) pune('proces', '1 Informatii/Proces-verbal - automat', '.pdf', s, true);
    for (const p of m.poze) if (p.faza === 'referinta') { const e = extensia(p.nume); pune(p.id, `2 Referinte si simulari/${numeFisier(e ? p.nume.slice(0, -e.length) : p.nume, 100) || 'Fisier'}`, p.foto ? '.jpg' : e); } else if (p.foto) pune(p.id, `3 Poze/${FAZA[p.faza]} ${clipa(p.facuta_la || p.created)}`, '.jpg');
    return { fel, id, client: m.client, titlu: m.titlu, creat: S(c.created), dosare: ['1 Informatii', '2 Referinte si simulari', '3 Poze', '4 Documente'], fisiere };
  }
  if (fel === 'releveu') {
    if (!isSurveyJob(id)) throw eroare('Releveul nu există.', 404); const { job, photos, creat } = await releveul(db, id);
    pune('raport', '1 Informatii si schite/Releveu cu schite - automat', '.pdf', semn([job, photos.map(p => [p.id, p.revision, p.data])]), true);
    photos.forEach(p => { if (p.photo) pune(p.id, `2 Poze/${[numeFisier(p.data?.title, 60) || 'Foto', clipa(p.at)].join(' ')}`, extensia(p.photo, '.jpg')); });
    return { fel, id, client: job.client, titlu: job.title, creat, dosare: ['1 Informatii si schite', '2 Poze', '3 Documente'], fisiere };
  }
  const d = await incarca(db, id), poze = numestePoze(d.locatii, (await pozele(db, id)).map(pozaCampanie), '2 Poze', false); const r = { ...d.r, expand: null, updated: '', arhiva: null };
  pune('tabel', '1 Informatii/Campanie - automat', '.xlsx', semn([r, d.locatii, d.echipe, poze, await firma(db)]), true); for (const { p, cale } of poze) fisiere.push({ cheie: p.id, cale, semn: '1' });
  return { fel, id, client: S(d.r.client), titlu: S(d.r.titlu), creat: S(d.r.created), dosare: ['1 Informatii', '2 Poze', '3 Documente', '4 Arhiva client'], fisiere };
}
const MAX_POZE_PDF = 24;
async function pozePdf(db: PocketBase, m: Montaj) {
  const { jsPDF } = await import('@/lib/limba/jspdf'), d = new jsPDF(), masoara = (b: Buffer): Imagine | null => { try { const date = new Uint8Array(b), x = d.getImageProperties(date); return { date: date as unknown as string, l: x.width, h: x.height }; } catch { return null; } };
  const iau = async (faza: string) => { const r: Imagine[] = []; for (const p of m.poze.filter(x => x.faza === faza && x.foto).slice(0, MAX_POZE_PDF)) { const rand = await db.collection('montaje_poze').getOne<Rand>(p.id, O), i = masoara((await adu(db, rand, rand.foto, '1100x1100f')).date); if (i) r.push(i); } return r; };
  const rand = (await db.collection('montaje').getList<Rand>(1, 1, { filter: db.filter('comanda={:id}', { id: m.id }), ...O })).items[0]; return { inainte: await iau('inainte'), dupa: await iau('dupa'), geo: await iau('geo'), semnatura: m.semnat_la && rand?.semnatura ? masoara((await adu(db, rand, rand.semnatura)).date) || undefined : undefined };
}
export async function fisierul(db: PocketBase, fel: Fel, id: string, cheie: string): Promise<{ date: Buffer; tip: string }> {
  const pdf = (b: ArrayBuffer | Uint8Array) => ({ date: Buffer.from(b as Uint8Array), tip: 'application/pdf' });
  if (fel === 'montaj') {
    if (cheie === 'fisa' || cheie === 'proces') { const m = await sistem(db).citeste(id); return pdf(new Uint8Array(procesMontaj(m, await firma(db), await pozePdf(db, m), await fonturi(), cheie === 'fisa').output('arraybuffer'))); }
    const p = await db.collection('montaje_poze').getOne<Rand>(cere(cheie, 'Poza'), { expand: 'montaj', ...O }); if ((p.expand?.montaj as Rand | undefined)?.comanda !== id) throw eroare('Poza nu există.', 404); return adu(db, p, p.foto || p.fisier);
  }
  if (fel === 'releveu') {
    if (cheie !== 'raport') { const p = await db.collection('site_survey_items').getOne<Rand>(cere(cheie, 'Poza'), O); if (p.project !== id) throw eroare('Poza nu există.', 404); return adu(db, p, p.photo); }
    const { job, photos } = await releveul(db, id), { buildInteractiveSurveyPdf, buildSurveyJobPdf } = await import('@/lib/surveyJobsPdf'), images: Record<string, string> = {}, cu = photos.filter(p => p.photo && p.data?.version === 2); for (const p of cu) { const x = await adu(db, p as unknown as Rand, p.photo); images[p.id] = `data:${x.tip};base64,${x.date.toString('base64')}`; }
    return pdf(await buildInteractiveSurveyPdf(buildSurveyJobPdf(job, cu, images, await fonturi())));
  }
  if (cheie === 'tabel') { const d = await incarca(db, id), poze = numestePoze(d.locatii, (await pozele(db, id)).map(pozaCampanie), '2 Poze', false); return { date: await excelCampanie(d, poze, { client: false, probleme: true, observatii: true }, { firma: await firma(db), inapoi: '../' }), tip: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }; }
  const p = await db.collection('campanii_poze').getOne<Rand>(cere(cheie, 'Poza'), O); if (p.campanie !== id) throw eroare('Poza nu există.', 404); return adu(db, p, p.foto);
}
/** Ce intră în arhiva pentru client: pozele numite după locație și fel, apoi tabelul cu legături către ele. */
async function dateArhiva(db: PocketBase, id: string, o: { probleme: boolean }) { const d = await incarca(db, id); return { d, poze: numestePoze(d.locatii, (await pozele(db, id)).map(pozaCampanie).filter(p => !p.ascuns && (o.probleme || p.faza !== 'problema')), 'Poze', true) }; }
export async function arhiva(db: PocketBase, id: string, o: { probleme: boolean }) { const { d, poze } = await dateArhiva(db, id, o); return { nume: numeFisier([d.r.client, d.r.titlu].filter(Boolean).join(' - '), 100) || 'Campanie', excel: 'Locatii si poze.xlsx', fisiere: poze.map(({ p, cale }) => ({ cheie: p.id, cale })) }; }
export async function excelArhiva(db: PocketBase, id: string, o: { probleme: boolean; observatii: boolean; lipsa: string[] }) { const { d, poze } = await dateArhiva(db, id, o); return excelCampanie(d, poze, { client: true, probleme: o.probleme, observatii: o.observatii }, { firma: await firma(db), lipsa: new Set(o.lipsa) }); }
/** Ce s-a schimbat de la o clipă încoace; fără clipă, tot. */
export async function modificate(db: PocketBase, dupa: string) {
  const r = new Map<string, { fel: Fel; id: string; la: string }>(), pune = (fel: Fel, id: unknown, la: unknown) => { const k = `${fel}:${id}`, x = r.get(k); if (!x || x.la < S(la)) r.set(k, { fel, id: S(id), la: S(la) }); }, ia = (col: string, fields: string, f = '') => db.collection(col).getFullList<Rand>({ fields: `${fields},updated`, filter: [f, dupa && db.filter('updated>={:d}', { d: dupa })].filter(Boolean).join(' && '), ...O });
  const [c, m, p, s, k, kl, ke, kp] = await Promise.all([ia('comenzi', 'id', '(id~"mtj%" || id~"rv2%")'), ia('montaje', 'comanda'), ia('site_survey_items', 'project', 'project~"rv2%"'), ia('site_surveys', 'id', 'id~"rv2%"'), ia('campanii', 'id'), ia('campanii_locatii', 'campanie'), ia('campanii_echipe', 'campanie'), ia('campanii_poze', 'campanie')]);
  for (const x of c) pune(x.id.startsWith('mtj') ? 'montaj' : 'releveu', x.id, x.updated); for (const x of m) pune('montaj', x.comanda, x.updated); for (const x of p) pune('releveu', x.project, x.updated); for (const x of s) pune('releveu', x.id, x.updated); for (const x of k) pune('campanie', x.id, x.updated); for (const x of [...kl, ...ke, ...kp]) pune('campanie', x.campanie, x.updated);
  return [...r.values()].filter(x => x.fel === 'montaj' ? esteMontaj(x.id) : x.fel === 'releveu' ? isSurveyJob(x.id) : true).sort((a, b) => a.la.localeCompare(b.la));
}
