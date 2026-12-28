export type Rezultat = { tip: 'strada' | 'localitate' | 'firma' | 'punct'; titlu: string; adresa: string; lat: number; lon: number };
export type Punct = { lat: number; lon: number; precizie: 'punct' | 'strada' | 'localitate' };
export type Traseu = { etape: { metri: number; secunde: number }[]; linie: [number, number][] };
export const normalizeaza = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/sectorul(ui)?/g, 'sector').replace(/[^a-z0-9]+/g, ' ').trim();
/** Un punct ales pe hartă rămâne scris la sfârșitul adresei: „Strada X nr. 5, București (44.43210, 26.10250)”. */
export function dinCoordonate(t: string): { lat: number; lon: number } | null { const m = /(?:^|[(\s,])(-?\d{1,2}\.\d{3,})\s*[,; ]\s*(-?\d{1,3}\.\d{3,})\s*\)?\s*$/.exec(t.trim()); if (!m) return null; const lat = +m[1], lon = +m[2]; return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? { lat, lon } : null; }
export const faraCoordonate = (t: string) => t.replace(/\s*\(-?\d{1,2}\.\d{3,}\s*[,; ]\s*-?\d{1,3}\.\d{3,}\)\s*$/, '').trim();
export const cuCoordonate = (t: string, p: { lat: number; lon: number }) => `${faraCoordonate(t)} (${p.lat.toFixed(5)}, ${p.lon.toFixed(5)})`.trim();
/** Deschide navigația telefonului; un punct fixat pe hartă trece înaintea textului. */
export const linkNavigare = (adresa: string, traseu = false) => { const c = dinCoordonate(adresa), t = encodeURIComponent(c ? `${c.lat},${c.lon}` : adresa.trim()); return traseu ? `https://www.google.com/maps/dir/?api=1&destination=${t}` : `https://www.google.com/maps/search/?api=1&query=${t}`; };
export const textDistanta = (m: number) => m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m / 10) * 10} m`;
export const textDurata = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
