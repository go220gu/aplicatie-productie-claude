/** AI-ul care rulează pe un calculator din firmă, prin Ollama. Nimic de aici nu pleacă pe internet. */
export type Regim = 'cloud' | 'local_intai' | 'local';
export const REGIMURI: Record<Regim, { nume: string; ajutor: string }> = {
  cloud: { nume: 'Numai cloud', ajutor: 'Claude și ChatGPT, ca până acum. Modelul local nu se folosește.' },
  local_intai: { nume: 'Întâi local', ajutor: 'Pornește cu modelul din firmă. La Claude sau ChatGPT se trece numai după ce colegul vede costul și confirmă.' },
  local: { nume: 'Numai local', ajutor: 'Nimic nu pleacă din firmă: serverul refuză orice cerere către Claude sau ChatGPT, chiar dacă au cheie.' },
};
export type Memorie = 8 | 12 | 16 | 24;
export type SetariLocal = { adresa: string; model: string; memorie: Memorie; imagini: string };
export const ADRESA_OLLAMA = 'http://127.0.0.1:11434', ADRESA_IMAGINI = 'http://127.0.0.1:8368';
export const SETARI_LOCAL: SetariLocal = { adresa: '', model: '', memorie: 16, imagini: '' };
/** Modele cu licență Apache 2.0, care citesc imagini și folosesc unelte. `memorie` este placa video de la care merg comod. */
export const MODELE_LOCALE: { id: string; nume: string; firma: string; gb: number; memorie: Memorie; descriere: string }[] = [
  { id: 'qwen3.5:4b', nume: 'Qwen3.5 4B', firma: 'Alibaba', gb: 3.4, memorie: 8, descriere: 'Cel mai rapid. Bun la cereri simple și la citit documente.' },
  { id: 'qwen3.5:9b', nume: 'Qwen3.5 9B', firma: 'Alibaba', gb: 6.6, memorie: 12, descriere: 'Devize obișnuite, verificate de tine. Lasă loc și pentru un text mai lung.' },
  { id: 'gemma4:12b', nume: 'Gemma 4 12B', firma: 'Google', gb: 7.6, memorie: 12, descriere: 'Alternativa la Qwen3.5 9B. Probează-le pe amândouă cu devizele tale.' },
  { id: 'qwen3.6:27b', nume: 'Qwen3.6 27B', firma: 'Alibaba', gb: 17, memorie: 24, descriere: 'Cel mai atent, dar are nevoie de o placă de 24 GB.' },
];
export const recomandat = (m: Memorie) => m >= 24 ? 'qwen3.6:27b' : m >= 12 ? 'qwen3.5:9b' : 'qwen3.5:4b';
/** Ollama citește implicit numai 4.000 de tokeni sub 24 GB, prea puțin pentru un deviz; cerem noi cât încape. */
export const context = (m: Memorie) => m >= 16 ? 32768 : m >= 12 ? 24576 : 16384;
/** Unele modele din Ollama rulează de fapt pe serverele lor; pentru noi acelea nu sunt locale. */
export const inCloud = (x: { name?: unknown; model?: unknown; remote_host?: unknown; remote_model?: unknown }) => !!x.remote_host || !!x.remote_model || /[:-]cloud$/i.test(String(x.name || x.model || ''));
const obiect = (v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
export function adresaCurata(v: unknown): string {
  const t = String(v ?? '').trim(); if (!t || /^(?!https?:)[a-z][a-z\d+.-]*:\/\//i.test(t)) return '';
  try { const u = new URL(/^https?:\/\//i.test(t) ? t : `http://${t}`); return /^https?:$/.test(u.protocol) && u.hostname && !u.username && !u.password ? u.origin : ''; } catch { return ''; }
}
export function citesteLocal(v: unknown): SetariLocal {
  const d = obiect(v), model = String(d.model || '').trim(), m = Number(d.memorie);
  return { adresa: adresaCurata(d.adresa), model: /^[\w./:-]{2,120}$/.test(model) && !inCloud({ name: model }) ? model : '', memorie: m === 8 || m === 12 || m === 24 ? m : 16, imagini: adresaCurata(d.imagini) };
}
export const areLocal = (l: SetariLocal) => !!l.adresa && !!l.model;
