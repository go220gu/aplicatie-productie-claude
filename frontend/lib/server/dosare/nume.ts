/** Aceeași regulă ca în lansator: nume acceptate de Windows, NAS și cloud, plus fără „#” și „%”, care strică legăturile din Excel. */
export function numeFisier(v: unknown, max = 80) {
  const t = String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[<>:"/\\|?*#%]/g, ' ').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).replace(/[. ]+$/, '').replace(/^[. ]+/, '');
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(t) ? `_${t}` : t;
}
/** Nume unice, fără deosebire între litere mari și mici: al doilea primește „(2)”. */
export function unice() { const luate = new Set<string>(); return (baza: string, ext = '') => { let n = `${baza}${ext}`; for (let i = 2; luate.has(n.toLowerCase()); i++) n = `${baza} (${i})${ext}`; luate.add(n.toLowerCase()); return n; }; }
const doua = (n: number) => String(n).padStart(2, '0');
export const clipa = (v: unknown) => { const d = new Date(String(v || '').replace(' ', 'T')); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${doua(d.getMonth() + 1)}-${doua(d.getDate())} ${doua(d.getHours())}-${doua(d.getMinutes())}-${doua(d.getSeconds())}`; };
export const extensia = (f: unknown, implicit = '') => /\.[A-Za-z0-9]{1,8}$/.exec(String(f || ''))?.[0].toLowerCase() || implicit;
