import type { Plan } from './tipuri';
import type { Specificatie } from './trasee';

/** Unde ajunge oprirea: înaintea alteia sau la sfârșitul unei zile. Fără `traseu` se face un traseu nou. */
export type Tinta = { echipa: string; traseu?: number; zi?: number; inainte?: string };
const spec = (p: Plan, e: string): Specificatie[] => (p.echipe[e]?.trasee || []).map(t => specificatie(t));
export const specificatie = (t: Specificatie): Specificatie => ({ opriri: [...t.opriri], zi_noua: [...(t.zi_noua || [])], ...(t.fixata ? { fixata: t.fixata } : {}), ...(t.nota ? { nota: t.nota } : {}) });
export function muta(p: Plan, oprire: string, t: Tinta): Record<string, Specificatie[]> {
  const de = Object.keys(p.echipe).find(e => p.echipe[e].trasee.some(x => x.opriri.includes(oprire))); if (!de || t.inainte === oprire) return {}; const r: Record<string, Specificatie[]> = { [de]: spec(p, de) }; if (t.echipa !== de) r[t.echipa] = spec(p, t.echipa);
  const tinta = r[t.echipa], traseu = t.traseu === undefined ? undefined : tinta[t.traseu], zile = t.traseu === undefined ? [] : p.echipe[t.echipa].trasee[t.traseu].zile.filter(z => z.opriri.length), zi = t.zi === undefined ? undefined : zile[t.zi]?.opriri.map(x => x.locatie);
  for (const s of r[de]) { const i = s.opriri.indexOf(oprire); if (i < 0) continue; s.opriri.splice(i, 1); // ziua începută cu oprirea mutată începe acum cu următoarea
    if (s.zi_noua!.includes(oprire)) { s.zi_noua = s.zi_noua!.filter(x => x !== oprire); const urm = s.opriri[i], ziua = p.echipe[de].trasee.flatMap(x => x.zile).find(z => z.opriri.some(x => x.locatie === oprire)); if (urm && ziua?.opriri.some(x => x.locatie === urm) && !s.zi_noua.includes(urm)) s.zi_noua.push(urm); } }
  if (!traseu) tinta.push({ opriri: [oprire], zi_noua: [] });
  else { const inZi = zi?.filter(x => x !== oprire) || [], ultima = inZi[inZi.length - 1], i = t.inainte ? traseu.opriri.indexOf(t.inainte) : ultima ? traseu.opriri.indexOf(ultima) + 1 : traseu.opriri.length; traseu.opriri.splice(i < 0 ? traseu.opriri.length : i, 0, oprire); // pusă prima într-o zi, oprirea rămâne în ziua aceea
    if (t.zi && t.inainte && inZi[0] === t.inainte) traseu.zi_noua = [...traseu.zi_noua!.filter(x => x !== t.inainte), oprire]; }
  for (const e of Object.keys(r)) r[e] = r[e].filter(x => x.opriri.length); return r;
}
/** Oprirea începe o zi nouă sau revine la așezarea calculată. */
export function ziNoua(p: Plan, oprire: string, da: boolean): Record<string, Specificatie[]> {
  const e = Object.keys(p.echipe).find(x => p.echipe[x].trasee.some(t => t.opriri.includes(oprire))); if (!e) return {}; return { [e]: spec(p, e).map(s => !s.opriri.includes(oprire) ? s : { ...s, zi_noua: [...s.zi_noua!.filter(x => x !== oprire), ...(da ? [oprire] : [])] }) };
}
