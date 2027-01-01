// Poza cu geolocație: poziția vine de la telefon, adresa din harta firmei, iar textul se scrie pe poză, jos.
import { apel } from './apel';
import { reportPhoto } from './operatorReportsClient';
import { textLoc, type LocGeo } from './montaje';

export type AdresaLa = (p: { lat: number; lon: number }) => Promise<string>;
const intreaba = (baza: string): AdresaLa => async p => (await apel<{ adresa: string }>(`${baza}?lat=${p.lat}&lon=${p.lon}`).catch(() => ({ adresa: '' }))).adresa || '';
export const adresaDinHarta = intreaba('/api/harta/adresa'), adresaPrinLink = (token: string) => intreaba(`/api/acces/${token}/adresa`);

const MOTIVE: Record<number, string> = { 1: 'Telefonul nu are voie să dea poziția. Permite locația pentru acest site din setările browserului, apoi reîncearcă.', 2: 'Telefonul nu își găsește poziția. Pornește locația și ieși în aer liber, apoi reîncearcă.', 3: 'Poziția întârzie. Ieși în aer liber și reîncearcă.' };
export const FARA_HTTPS = 'Poziția se poate afla numai pe adresa https a aplicației. Deschide aplicația la acea adresă și reîncearcă.';
/** O poziție de cel mult un minut este destul de nouă: omul abia a făcut poza. */
export function pozitia(): Promise<Omit<LocGeo, 'adresa'>> {
  return new Promise((ok, nu) => { if (typeof window !== 'undefined' && !window.isSecureContext) return nu(Error(FARA_HTTPS)); if (!navigator.geolocation) return nu(Error('Acest browser nu poate afla poziția.')); navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lon: p.coords.longitude, precizie: Math.round(p.coords.accuracy || 0) }), e => nu(Error(MOTIVE[e.code] || MOTIVE[2])), { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }); });
}
export async function pozitiaCuAdresa(adresaLa: AdresaLa): Promise<LocGeo> { const p = await pozitia(); return { ...p, adresa: await adresaLa(p) }; }

const doua = (n: number) => String(n).padStart(2, '0');
export const textData = (d: Date) => `${doua(d.getDate())}.${doua(d.getMonth() + 1)}.${d.getFullYear()}, ${doua(d.getHours())}:${doua(d.getMinutes())}:${doua(d.getSeconds())}`;
/** Textul se rupe la spații, pe cel mult `max` rânduri. */
export function randuriText(t: string, incape: (x: string) => boolean, max: number): string[] {
  const r: string[] = []; let acum = ''; for (const c of t.split(/\s+/).filter(Boolean)) { const nou = acum ? `${acum} ${c}` : c; if (!acum || incape(nou)) acum = nou; else { r.push(acum); acum = c; } } if (acum) r.push(acum);
  if (r.length <= max) return r; let ultim = r.slice(max - 1).join(' '); while (ultim && !incape(`${ultim}…`)) ultim = ultim.slice(0, -1); return [...r.slice(0, max - 1), `${ultim.trimEnd()}…`];
}
export const pozaCuLoc = (f: File, loc: LocGeo, la: Date) => reportPhoto(f, (c, w, h) => {
  const m = Math.max(15, Math.round(Math.min(w, h) * .032)), marg = Math.round(m * .8), font = (gros: boolean) => `${gros ? 600 : 400} ${m}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`; c.font = font(true);
  const sus = loc.adresa ? randuriText(loc.adresa, t => c.measureText(t).width <= w - 2 * marg, 3) : [], [lat, lon] = textLoc(loc).split(', '), jos = [...randuriText(`Lat ${lat} · Long ${lon}${loc.precizie ? ` (±${loc.precizie} m)` : ''}`, t => c.measureText(t).width <= w - 2 * marg, 2), textData(la)], rand = Math.round(m * 1.35), inalt = (sus.length + jos.length) * rand + marg * 1.4;
  c.fillStyle = 'rgba(15,23,42,.72)'; c.fillRect(0, h - inalt, w, inalt); c.fillStyle = '#fff'; c.textBaseline = 'top'; let y = h - inalt + marg * .8; for (const t of sus) { c.fillText(t, marg, y); y += rand; } c.font = font(false); for (const t of jos) { c.fillText(t, marg, y); y += rand; }
});
