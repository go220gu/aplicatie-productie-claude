import { cuvinte } from './cautare';
import { corp, type Constructie } from './constructie';
import type { Nomenclator, Propunere } from './propunere';

const obiect = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}, lista = (v: unknown) => Array.isArray(v) ? v : [];
/** Ce nu se leagă într-o construcție: piese care intră una în alta, piese în aer, piese sub podea. Cele înclinate sau cu contur se sar, fiindcă au voie să se suprapună pe cutie. */
export function verificaConstructie(k: Pick<Constructie, 'piese'>, max = 8): string[] {
  const r: string[] = [], c = corp(k.piese), b: { nume: string; i: number; simplu: boolean; min: number[]; max: number[] }[] = []; let q = 0;
  k.piese.forEach((p, i) => { for (let n = 0; n < p.bucati; n++) b.push({ nume: `${p.cod} ${p.nume}`, i, simplu: !p.inclinare && !p.contur.length && p.forma === 'placa', ...c.cutii[q++] }); });
  const comun = (x: typeof b[number], y: typeof b[number]) => [0, 1, 2].map(a => Math.min(x.max[a], y.max[a]) - Math.max(x.min[a], y.min[a])), spus = new Set<string>(), spune = (cheie: string, t: string) => { if (!spus.has(cheie) && r.length < max) { spus.add(cheie); r.push(t); } };
  for (const x of b) if (x.min.some(v => v < -.5)) spune(`j${x.i}`, `${x.nume}: iese sub zero (${x.min.map(v => Math.round(v)).join(', ')}). Toate piesele stau la x, y, z mai mari sau egale cu 0.`);
  if (b.length <= 600) {
    const legat = b.map((_, i) => i), cap = (i: number): number => legat[i] === i ? i : legat[i] = cap(legat[i]);
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const d = comun(b[i], b[j]), m = Math.min(...d); if (m >= -1) legat[cap(i)] = cap(j);
      if (m > .6 && b[i].simplu && b[j].simplu) spune(`s${b[i].i}-${b[j].i}`, b[i].i === b[j].i ? `${b[i].nume}: bucățile intră una în alta cu ${Math.round(m * 10) / 10} mm. Verifică „pas”.` : `${b[i].nume} și ${b[j].nume} intră una în alta cu ${Math.round(m * 10) / 10} mm. Scade grosimea sau mută piesa.`);
    }
    const grupuri = new Map<number, number[]>(); b.forEach((_, i) => grupuri.set(cap(i), [...(grupuri.get(cap(i)) || []), i])); const mare = Math.max(...[...grupuri.values()].map(g => g.length));
    if (grupuri.size > 1) { let sarit = false; for (const g of grupuri.values()) { if (g.length === mare && !sarit) { sarit = true; continue; } const x = b[g[0]]; spune(`a${x.i}`, `${x.nume}: nu atinge nicio altă piesă (stă la x ${Math.round(x.min[0])}, y ${Math.round(x.min[1])}, z ${Math.round(x.min[2])}).`); } }
  }
  return r;
}
/** Greșelile pe care modelul le poate îndrepta singur. Cele care țin de lipsuri din Magazie rămân pentru coleg. */
export function verificaRanduri(brut: unknown, p: Propunere, n: Nomenclator, faraMagazie: boolean): string[] {
  const a = p.articole[0], r: string[] = [], randuri = lista(obiect(brut).randuri).map(obiect); if (!a) return ['Articolul nu are niciun rând valid. Dă cel puțin materialele și procesele necesare.']; if (a.produs) return [];
  if (!a.randuri.length) return ['Articolul nu are niciun rând. Dă materialele, procesele și ambalarea.'];
  randuri.forEach((x, i) => {
    const cod = String(x.ref || '').match(/^([mp])(\d+)$/i), nume = String(x.nume || ''); if (!cod) return; const g = cod[1].toLowerCase() === 'm' ? n.materials[Number(cod[2]) - 1] : n.processes[Number(cod[2]) - 1], sect = x.sectiune === 'procese' ? 'p' : 'm';
    if (!g) r.push(`Rândul ${i + 1} („${nume}”): codul ${x.ref} nu există. Folosește numai codurile primite; dacă niciunul nu se potrivește, lasă „ref” gol.`);
    else if (cod[1].toLowerCase() !== sect) r.push(`Rândul ${i + 1}: codul ${x.ref} nu este din secțiunea „${x.sectiune}”.`);
    else if (nume) { const u = cuvinte(nume), v = cuvinte(g.nume), gros = (t: string) => t.match(/(\d+(?:[.,]\d+)?)\s*mm/i)?.[1].replace(',', '.'); if (!u.cuvinte.some(c => v.cuvinte.some(y => y === c || y.length > 3 && c.length > 3 && (y.startsWith(c) || c.startsWith(y)))) && v.cuvinte.length) r.push(`Rândul ${i + 1}: codul ${x.ref} înseamnă „${g.nume}”, dar tu ai scris „${nume}”. Alege codul corect sau lasă „ref” gol.`); else if (sect === 'm' && gros(nume) && gros(g.nume) && gros(nume) !== gros(g.nume)) r.push(`Rândul ${i + 1}: ceri ${gros(nume)} mm, dar ${x.ref} are ${gros(g.nume)} mm.`); }
  });
  a.randuri.forEach(x => { for (const t of x.atentie) if (/nu încape|prea multe|Formatul propus|Verifică dimensiunile/.test(t)) r.push(`„${x.nume}”: ${t}`); if (x.cantitate === null && !x.atentie.some(t => /nu încape|prea multe/.test(t))) r.push(`„${x.nume}” nu are cantitate. Dă „piese” cu dimensiuni în milimetri sau „cantitate”.`); });
  const chei = a.randuri.filter(x => x.catalog).map(x => `${x.sectiune}:${x.catalog}`), dublu = a.randuri.find((x, i) => x.catalog && chei.indexOf(`${x.sectiune}:${x.catalog}`) !== chei.lastIndexOf(`${x.sectiune}:${x.catalog}`) && a.randuri.findIndex(y => y.catalog === x.catalog) === i); if (dublu && dublu.sectiune !== 'procese') r.push(`„${dublu.nume}” apare de două ori. Strânge toate piesele din același material într-un singur rând.`);
  if (!faraMagazie && n.processes.length && !a.randuri.some(x => x.sectiune === 'procese')) r.push('Lipsesc procesele. Spune ce operații se fac și cât durează.');
  return [...new Set(r)].slice(0, 8);
}
