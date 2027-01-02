"use client";
import { useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as HartaGL, Marker, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { tr } from '@/lib/limba/motor';
import { LocateFixed, MapPin } from 'lucide-react';
import { apelHarta, cuCoordonate, stareaHartii, textDistanta, textDurata, type Punct, type Traseu } from '@/lib/harta';

export const ROMANIA: [[number, number], [number, number]] = [[20.2, 43.6], [29.8, 48.3]];
/** Desenul hărții: culori calme, ca traseul și punctele să iasă în evidență. */
function stil(versiune: string, numere = false): StyleSpecification {
  const o = window.location.origin, v = `?v=${versiune}`, lat = (a: number, b: number, c: number): never => ['interpolate', ['exponential', 1.5], ['zoom'], 6, a, 12, b, 18, c] as never, drum = (id: string, k: number[], culoare: string, latime: never, extra: object = {}) => ({ id, type: 'line' as const, source: 'drumuri', 'source-layer': 'drum', filter: ['in', ['get', 'k'], ['literal', k]] as never, layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const }, paint: { 'line-color': culoare, 'line-width': latime, ...extra } });
  return { version: 8, sources: { fond: { type: 'vector', tiles: [`${o}/api/harta/placa/fond/{z}/{x}/{y}${v}`], minzoom: 5, maxzoom: 13 }, drumuri: { type: 'vector', tiles: [`${o}/api/harta/placa/drumuri/{z}/{x}/{y}${v}`], minzoom: 5, maxzoom: 14, attribution: '© OpenStreetMap, Overture Maps' }, ...(numere ? { numere: { type: 'vector' as const, tiles: [`${o}/api/harta/placa/numere/{z}/{x}/{y}${v}`], minzoom: 14, maxzoom: 14 } } : {}), locuri: { type: 'geojson', data: `${o}/api/harta/locuri.json${v}` }, limite: { type: 'geojson', data: `${o}/api/harta/limite.json${v}` }, traseu: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } },
    layers: [
      { id: 'hartie', type: 'background', paint: { 'background-color': '#f6f5f1' } },
      { id: 'zona', type: 'fill', source: 'fond', 'source-layer': 'zona', paint: { 'fill-color': ['match', ['get', 'k'], 'i', '#ebe8ee', 'e', '#f3ecdd', '#ecebe7'] } },
      { id: 'verde', type: 'fill', source: 'fond', 'source-layer': 'verde', paint: { 'fill-color': ['match', ['get', 'k'], 'p', '#d5e6cd', '#deecd4'], 'fill-antialias': false } },
      { id: 'apa', type: 'fill', source: 'fond', 'source-layer': 'apa', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#b4d6ea' } },
      { id: 'rauri', type: 'line', source: 'fond', 'source-layer': 'apa', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#b4d6ea', 'line-width': lat(.6, 1.4, 4) } },
      { id: 'judete', type: 'line', source: 'limite', filter: ['==', ['get', 't'], 0], paint: { 'line-color': '#a8a3b8', 'line-width': 1, 'line-dasharray': [3, 2] } },
      { id: 'sine', type: 'line', source: 'drumuri', 'source-layer': 'sina', minzoom: 9, paint: { 'line-color': '#b9b6b0', 'line-width': lat(.4, .9, 2) } },
      { ...drum('poteci', [9], '#d8cfc0', lat(.2, .5, 2.5), { 'line-dasharray': [2, 1.5] }), minzoom: 15 }, { ...drum('servicii', [7, 8], '#e4e1da', lat(.2, .6, 6)), minzoom: 14 },
      { ...drum('strazi-margine', [6], '#d5d2ca', lat(.3, 1.4, 16)), minzoom: 13 }, drum('mari-margine', [3, 4, 5], '#d9c79a', lat(1, 3.4, 21)), drum('autostrazi-margine', [1, 2], '#cf8a4a', lat(1.8, 5.4, 26)),
      { ...drum('strazi', [6], '#ffffff', lat(.2, .9, 13)), minzoom: 12 }, drum('judetene', [4, 5], '#fffdf3', lat(.6, 2.2, 17)), drum('nationale', [3], '#fbe6a6', lat(.8, 2.6, 18)), drum('autostrazi', [1, 2], '#f6b26b', lat(1.2, 3.8, 22)),
      { id: 'tara', type: 'line', source: 'limite', filter: ['==', ['get', 't'], 1], paint: { 'line-color': '#7c7592', 'line-width': 1.6 } },
      { id: 'traseu-margine', type: 'line', source: 'traseu', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': .9 } }, { id: 'traseu', type: 'line', source: 'traseu', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0a4b51', 'line-width': 5 } },
      { id: 'nume-drum', type: 'symbol', source: 'drumuri', 'source-layer': 'drum', minzoom: 13, filter: ['has', 'n'], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': ['Inter', 'Arial', 'sans-serif'], 'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 17, 13], 'symbol-spacing': 320 }, paint: { 'text-color': '#57534e', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 } },
      ...(numere ? [{ id: 'numere', type: 'symbol' as const, source: 'numere', 'source-layer': 'nr', minzoom: 16, layout: { 'text-field': ['get', 'n'] as never, 'text-font': ['Inter', 'Arial', 'sans-serif'], 'text-size': ['interpolate', ['linear'], ['zoom'], 16, 9.5, 18.5, 13] as never, 'text-padding': 1 }, paint: { 'text-color': '#8a6d4b', 'text-halo-color': '#ffffff', 'text-halo-width': 1.2 } }] : []),
      { id: 'cartiere', type: 'symbol', source: 'locuri', minzoom: 12.5, maxzoom: 16, filter: ['==', ['get', 'g'], 0], layout: { 'text-field': ['get', 'n'], 'text-font': ['Inter', 'Arial', 'sans-serif'], 'text-size': 11 }, paint: { 'text-color': '#78716c', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 } },
      { id: 'sate', type: 'symbol', source: 'locuri', minzoom: 10.5, maxzoom: 16, filter: ['in', ['get', 'g'], ['literal', [1, 2, 3]]], layout: { 'text-field': ['get', 'n'], 'text-font': ['Inter', 'Arial', 'sans-serif'], 'text-size': 11, 'symbol-sort-key': ['-', 0, ['get', 'p']] }, paint: { 'text-color': '#44403c', 'text-halo-color': '#ffffff', 'text-halo-width': 1.4 } },
      { id: 'orase', type: 'symbol', source: 'locuri', minzoom: 7.5, maxzoom: 15, filter: ['==', ['get', 'g'], 4], layout: { 'text-field': ['get', 'n'], 'text-font': ['Inter', 'Arial', 'sans-serif'], 'text-size': ['interpolate', ['linear'], ['zoom'], 8, 11, 13, 15], 'symbol-sort-key': ['-', 0, ['get', 'p']] }, paint: { 'text-color': '#292524', 'text-halo-color': '#ffffff', 'text-halo-width': 1.6 } },
      { id: 'municipii', type: 'symbol', source: 'locuri', maxzoom: 14, filter: ['==', ['get', 'g'], 5], layout: { 'text-field': ['get', 'n'], 'text-font': ['Inter', 'Arial', 'sans-serif'], 'text-size': ['interpolate', ['linear'], ['zoom'], 5, 11, 12, 19], 'symbol-sort-key': ['-', 0, ['get', 'p']] }, paint: { 'text-color': '#1c1917', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8 } },
    ] };
}
/** Pornește harta și o închide odată cu componenta. */
export function useHartaGL(ref: React.RefObject<HTMLDivElement | null>) {
  const [harta, setHarta] = useState<HartaGL | null>(null), [mesaj, setMesaj] = useState('Se încarcă harta…'), gl = useRef<typeof import('maplibre-gl') | null>(null);
  useEffect(() => {
    let activ = true, h: HartaGL | null = null, privire: ResizeObserver | null = null;
    void (async () => {
      try {
        const s = await stareaHartii(); if (!activ) return; if (!s.disponibila) { setMesaj('lipsa'); return; } const m = await import('maplibre-gl'); if (!activ || !ref.current) return; m.setWorkerUrl(`/harta-worker.mjs?v=${m.getVersion()}`); gl.current = m;
        h = new m.Map({ container: ref.current, style: stil(s.versiune, s.numere), bounds: ROMANIA, minZoom: 5, maxZoom: 19, dragRotate: false, pitchWithRotate: false, attributionControl: { compact: true }, locale: { 'NavigationControl.ZoomIn': tr('Mărește'), 'NavigationControl.ZoomOut': tr('Micșorează'), 'FullscreenControl.Enter': tr('Ecran complet'), 'FullscreenControl.Exit': tr('Ieși din ecranul complet'), 'AttributionControl.ToggleAttribution': tr('Sursa datelor') } });
        h.touchZoomRotate.disableRotation(); h.addControl(new m.NavigationControl({ showCompass: false }), 'top-right'); h.addControl(new m.FullscreenControl(), 'top-right'); privire = new ResizeObserver(() => h?.resize()); privire.observe(ref.current);
        h.once('load', () => { if (activ) { setHarta(h); setMesaj(''); } });
      } catch (e) { if (activ) setMesaj(/webgl/i.test(String(e)) ? 'Browserul nu poate desena harta. Pornește accelerarea grafică din setările lui.' : e instanceof Error ? e.message : 'Harta nu a pornit.'); }
    })();
    return () => { activ = false; privire?.disconnect(); h?.remove(); };
  }, [ref]);
  return { harta, mesaj, gl };
}
export const Mesaj = ({ text }: { text: string }) => <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-100 p-4 text-center text-sm text-slate-600"><p>{text === 'lipsa' ? <>Harta României nu este instalată. Administratorul o adaugă din <b>Administrare, Instalare și copii</b>.</> : text}</p></div>;
const reper = (text: string, culoare = '#0a4b51') => { const e = document.createElement('div'); e.innerHTML = `<svg width="30" height="38" viewBox="0 0 30 38" aria-hidden="true"><path d="M15 1C7.3 1 1 7.2 1 14.9 1 25 15 37 15 37s14-12 14-22.1C29 7.2 22.7 1 15 1z" fill="${culoare}" stroke="#fff" stroke-width="2"/></svg><span style="position:absolute;top:6px;left:0;width:30px;text-align:center;color:#fff;font:600 13px Inter,Arial,sans-serif"></span>`; e.querySelector('span')!.textContent = text; e.style.cssText = 'width:30px;height:38px'; return e; };

/** O adresă pe hartă. Cu `onPunct`, locul exact se poate fixa cu un clic și rămâne scris în adresă. */
export function MapAddress({ address, className = 'w-full h-64 rounded-xl', onPunct }: { address: string; className?: string; onPunct?: (adresa: string) => void }) {
  const ref = useRef<HTMLDivElement>(null), semn = useRef<Marker | null>(null), { harta, mesaj, gl } = useHartaGL(ref), [punct, setPunct] = useState<Punct | null | undefined>(undefined), [alege, setAlege] = useState(false), adresa = address.trim();
  useEffect(() => { if (!harta || !adresa) return; const c = new AbortController(), t = setTimeout(() => { apelHarta<{ puncte: (Punct | null)[] }>('puncte', { adrese: [adresa] }, c.signal).then(r => setPunct(r.puncte[0])).catch(() => { if (!c.signal.aborted) setPunct(null); }); }, 400); return () => { clearTimeout(t); c.abort(); }; }, [harta, adresa]);
  useEffect(() => { if (!harta || !gl.current) return; semn.current?.remove(); semn.current = null; if (!punct || !adresa) return; semn.current = new gl.current.Marker({ element: reper('●'), anchor: 'bottom' }).setLngLat([punct.lon, punct.lat]).addTo(harta); harta.jumpTo({ center: [punct.lon, punct.lat], zoom: punct.precizie === 'punct' ? 17 : punct.precizie === 'strada' ? 15 : 12 }); }, [harta, gl, punct, adresa]);
  useEffect(() => { if (!harta) return; harta.getCanvas().style.cursor = alege ? 'crosshair' : ''; if (!alege || !onPunct) return; const f = (e: { lngLat: { lat: number; lng: number } }) => { onPunct(cuCoordonate(adresa, { lat: e.lngLat.lat, lon: e.lngLat.lng })); setAlege(false); }; harta.on('click', f); return () => { harta.off('click', f); }; }, [harta, alege, onPunct, adresa]);
  const text = alege ? 'Apasă pe hartă exact unde este adresa.' : !adresa || punct === undefined ? '' : !punct ? 'Adresa nu a fost găsită.' : punct.precizie === 'strada' ? 'Poziție aproximativă: numărul nu este pe hartă.' : punct.precizie === 'localitate' ? 'Strada nu a fost găsită; este arătată localitatea.' : '';
  return <div className={`relative overflow-hidden ${className}`} style={{ minHeight: 160 }}><div className="absolute inset-0"><div ref={ref} className="h-full w-full" role="region" aria-label="Harta adresei"/></div>{mesaj && <Mesaj text={mesaj}/>}{!mesaj && (text || onPunct) && <div className="absolute bottom-2 left-2 z-10 flex max-w-[calc(100%-4rem)] flex-wrap items-center gap-2">{text && <span role="status" className="rounded-md bg-white/95 px-2.5 py-1.5 text-xs text-slate-700 shadow-sm">{text}</span>}{onPunct && <button type="button" onClick={() => setAlege(!alege)} className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-700 shadow-sm hover:bg-indigo-50"><MapPin size={14}/>{alege ? 'Renunță' : punct?.precizie === 'punct' ? 'Mută punctul' : 'Fixează locul exact'}</button>}</div>}</div>;
}

export type RouteLeg = { from: string; to: string; distanceText: string; durationText: string; distanceM: number };
export type RouteResult = { distanceText: string; durationText: string; legs: RouteLeg[] };
const GOL: RouteResult = { distanceText: '—', durationText: '—', legs: [] };
type Raspuns = { puncte: (Punct | null)[]; folosite: number[]; traseu: Traseu | null };
export function rezumat(adrese: string[], r: Raspuns): RouteResult {
  if (!r.traseu) return GOL; const e = r.traseu.etape; return { distanceText: textDistanta(e.reduce((s, x) => s + x.metri, 0)), durationText: textDurata(e.reduce((s, x) => s + x.secunde, 0)), legs: e.map((x, i) => ({ from: adrese[r.folosite[i]], to: adrese[r.folosite[i + 1]], distanceText: textDistanta(x.metri), durationText: textDurata(x.secunde), distanceM: x.metri })) };
}
/** Traseul unei zile de transport, calculat pe calculatorul-server. Prima adresă este plecarea; celelalte sunt opririle, numerotate în ordine. */
export function MapRoute({ addresses, className = 'w-full h-64 rounded-xl', onRouteResult }: { addresses: string[]; className?: string; onRouteResult?: (r: RouteResult) => void }) {
  const ref = useRef<HTMLDivElement>(null), semne = useRef<Marker[]>([]), { harta, mesaj, gl } = useHartaGL(ref), [stare, setStare] = useState(''), incadreaza = useRef<() => void>(() => {}), [areTraseu, setAreTraseu] = useState(false);
  // Reîncărcarea programului poate schimba lista fără să schimbe traseul.
  const cheie = JSON.stringify(addresses.map((a, i) => [i, a.trim()]).filter(x => x[1]));
  useEffect(() => {
    if (!harta || !gl.current) return; const lista: [number, string][] = JSON.parse(cheie), adrese = lista.map(x => x[1]), c = new AbortController(), m = gl.current;
    const goleste = () => { semne.current.forEach(x => x.remove()); semne.current = []; (harta.getSource('traseu') as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] }); setAreTraseu(false); };
    void (async () => {
      if (!adrese.length) { goleste(); setStare(''); onRouteResult?.(GOL); return; } setStare('Se calculează traseul…');
      try {
        const r = await apelHarta<Raspuns>('traseu', { adrese }, c.signal); if (c.signal.aborted) return; goleste(); const cadru = new m.LngLatBounds();
        r.puncte.forEach((p, i) => { if (!p) return; cadru.extend([p.lon, p.lat]); semne.current.push(new m.Marker({ element: reper(lista[i][0] ? String(lista[i][0]) : 'P', lista[i][0] ? '#0a4b51' : '#0f766e'), anchor: 'bottom' }).setLngLat([p.lon, p.lat]).setPopup(new m.Popup({ offset: 34, closeButton: false }).setText(adrese[i])).addTo(harta)); });
        if (r.traseu) { (harta.getSource('traseu') as GeoJSONSource).setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: r.traseu.linie } }); for (const x of r.traseu.linie) cadru.extend(x); setAreTraseu(true); }
        if (!cadru.isEmpty()) { incadreaza.current = () => harta.fitBounds(cadru, { padding: 50, maxZoom: 15, duration: 0 }); incadreaza.current(); }
        const lipsa = r.puncte.flatMap((p, i) => p ? [] : [adrese[i]]); const doarOras = r.puncte.flatMap((p, i) => p?.precizie === 'localitate' ? [adrese[i]] : []); setStare(lipsa.length ? `Nu am găsit: ${lipsa.join('; ')}` : adrese.length > 1 && !r.traseu ? 'Nu există drum între aceste adrese.' : doarOras.length ? `Strada nu a fost găsită, este arătată localitatea: ${doarOras.join('; ')}` : ''); onRouteResult?.(rezumat(adrese, r));
      } catch (e) { if (!c.signal.aborted) { goleste(); setStare(e instanceof Error ? e.message : 'Traseul nu a putut fi calculat.'); onRouteResult?.(GOL); } }
    })();
    return () => c.abort();
  }, [harta, gl, cheie, onRouteResult]);
  return <div className={`relative overflow-hidden ${className}`} style={{ minHeight: 150 }}><div className="absolute inset-0"><div ref={ref} className="h-full w-full" role="region" aria-label="Harta traseului"/></div>{mesaj && <Mesaj text={mesaj}/>}{!mesaj && <div className="absolute bottom-2 left-2 z-10 flex max-w-[calc(100%-4rem)] flex-wrap gap-2">{stare && <span role="status" className="rounded-md bg-white/95 px-2.5 py-1.5 text-xs text-slate-700 shadow-sm">{stare}</span>}{areTraseu && <button type="button" title="Arată tot traseul" onClick={() => incadreaza.current()} className="rounded-md bg-white p-1.5 text-indigo-700 shadow-sm"><LocateFixed size={15}/></button>}</div>}</div>;
}
