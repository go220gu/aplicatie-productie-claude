"use client";
import React, { useEffect, useRef, useState } from "react";

const API_KEY = typeof process !== "undefined" ? process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY : "";

let scriptLoadPromise: Promise<void> | null = null;
function loadGoogleMapsScript(key: string): Promise<void> {
  if (typeof window === "undefined" || !key) return Promise.reject(new Error("No API key"));
  if (window.google?.maps?.Map) return Promise.resolve();
  if (scriptLoadPromise) return scriptLoadPromise;
  scriptLoadPromise = (async () => {
    const g = window.google;
    if (g?.maps?.importLibrary) {
      await g.maps.importLibrary("maps");
      return;
    }
    const bootstrap = `(g=>{var h,a,k,p="The Google Maps JavaScript API",c="google",l="importLibrary",q="__ib__",m=document,b=window;b=b[c]||(b[c]={});var d=b.maps||(b.maps={}),r=new Set,e=new URLSearchParams,u=()=>h||(h=new Promise(async(f,n)=>{await (a=m.createElement("script"));e.set("libraries",[...r]+"");for(k in g)e.set(k.replace(/[A-Z]/g,t=>"_"+t[0].toLowerCase()),g[k]);e.set("callback",c+".maps."+q);a.src="https://maps."+c+"apis.com/maps/api/js?"+e;d[q]=f;a.onerror=()=>h=n(Error(p+" could not load."));a.nonce=m.querySelector("script[nonce]")?.nonce||"";m.head.append(a)}));d[l]?console.warn(p+" only loads once. Ignoring:",g):d[l]=(f,...n)=>r.add(f)&&u().then(()=>d[l](f,...n))})({key:"${key.replace(/"/g, '\\"')}",v:"weekly"});`;
    const script = document.createElement("script");
    script.textContent = bootstrap;
    document.head.appendChild(script);
    await window.google.maps.importLibrary("maps");
  })();
  return scriptLoadPromise;
}

export function useGoogleMaps() {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!API_KEY) return;
    loadGoogleMapsScript(API_KEY)
      .then(() => setLoaded(true))
      .catch((e) => setError(e?.message || "Eroare încărcare Google Maps"));
  }, []);
  return { loaded, error: API_KEY ? error : "NEXT_PUBLIC_GOOGLE_MAPS_API_KEY nu este configurat", hasKey: !!API_KEY };
}

export function MapAddress({ address, className = "w-full h-64 rounded-xl" }: { address: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markerRef = useRef<google.maps.Marker | null>(null);
  const { loaded, error, hasKey } = useGoogleMaps();

  useEffect(() => {
    if (!loaded || !ref.current || !address.trim()) return;
    const g = window.google;
    if (!g?.maps) return;

    if (!mapRef.current) {
      mapRef.current = new g.maps.Map(ref.current, {
        zoom: 14,
        center: { lat: 44.4268, lng: 26.1025 },
        mapTypeControl: true,
        fullscreenControl: true,
      });
    }

    let active = true;
    const geocoder = new g.maps.Geocoder();
    geocoder.geocode({ address: address.trim() }, (results, status) => {
      if (!active || status !== "OK" || !results?.[0] || !mapRef.current) return;
      const loc = results[0].geometry.location;
      mapRef.current.setCenter(loc);
      mapRef.current.setZoom(15);
      if (markerRef.current) markerRef.current.setMap(null);
      markerRef.current = new g.maps.Marker({ map: mapRef.current, position: loc });
    });
    return () => { active = false; };
  }, [loaded, address]);

  if (!hasKey) return <div className={`bg-slate-100 rounded-xl border border-slate-200 flex items-center justify-center text-slate-500 text-sm ${className}`}>Adaugă NEXT_PUBLIC_GOOGLE_MAPS_API_KEY în .env.local pentru hartă.</div>;
  if (error) return <div className={`bg-red-50 rounded-xl border border-red-200 flex items-center justify-center text-red-600 text-sm ${className}`}>{error}</div>;
  if (!loaded) return <div className={`bg-slate-100 rounded-xl border border-slate-200 flex items-center justify-center text-slate-500 text-sm ${className}`}>Se încarcă harta...</div>;
  return <div ref={ref} className={className} style={{ minHeight: 256 }} />;
}

export type RouteLeg = { from: string; to: string; distanceText: string; durationText: string; distanceM: number };
export type RouteResult = { distanceText: string; durationText: string; legs: RouteLeg[] };

export function MapRoute({
  addresses,
  className = "w-full h-64 rounded-xl",
  onRouteResult,
}: {
  addresses: string[];
  className?: string;
  onRouteResult?: (result: RouteResult) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const directionsRendererRef = useRef<google.maps.DirectionsRenderer | null>(null);
  const { loaded, error, hasKey } = useGoogleMaps();
  // Reloading the schedule can replace the array without changing the route.
  const routeKey = JSON.stringify(addresses.map(address => address.trim()).filter(Boolean));

  useEffect(() => {
    if (!loaded || !ref.current) return;
    const g = window.google;
    if (!g?.maps) return;

    if (!mapRef.current) {
      mapRef.current = new g.maps.Map(ref.current, {
        zoom: 10,
        center: { lat: 44.4268, lng: 26.1025 },
        mapTypeControl: true,
        fullscreenControl: true,
      });
    }

    const valid: string[] = JSON.parse(routeKey);
    const emptyResult: RouteResult = { distanceText: "—", durationText: "—", legs: [] };
    if (valid.length < 2) {
      if (directionsRendererRef.current) {
        directionsRendererRef.current.setMap(null);
        directionsRendererRef.current = null;
      }
      if (onRouteResult) onRouteResult(emptyResult);
      return;
    }

    const origin = valid[0];
    const destination = valid[valid.length - 1];
    const waypoints = valid.slice(1, -1).map((addr) => ({ location: addr, stopover: true }));

    const service = new g.maps.DirectionsService();
    const renderer = directionsRendererRef.current || new g.maps.DirectionsRenderer({ map: mapRef.current, suppressMarkers: false });
    directionsRendererRef.current = renderer;

    let active = true;
    service.route(
      { origin, destination, waypoints, travelMode: g.maps.TravelMode.DRIVING },
      (result, status) => {
        if (!active) return;
        if (status !== "OK" || !result?.routes?.[0]) {
          if (onRouteResult) onRouteResult(emptyResult);
          return;
        }
        renderer.setDirections(result);
        const route = result.routes[0];
        let totalDistance = 0;
        let totalDuration = 0;
        const legs: RouteLeg[] = [];
        route.legs?.forEach((leg, idx) => {
          const distM = leg.distance?.value ?? 0;
          const durV = leg.duration?.value ?? 0;
          totalDistance += distM;
          totalDuration += durV;
          const fromAddr = idx === 0 ? origin : valid[idx];
          const toAddr = idx === valid.length - 2 ? destination : valid[idx + 1];
          legs.push({
            from: fromAddr,
            to: toAddr,
            distanceText: distM ? `${(distM / 1000).toFixed(1)} km` : "—",
            durationText: durV ? (durV >= 3600 ? `${Math.floor(durV / 3600)} h ${Math.round((durV % 3600) / 60)} min` : `${Math.round(durV / 60)} min`) : "—",
            distanceM: distM,
          });
        });
        const distanceText = totalDistance ? `${(totalDistance / 1000).toFixed(1)} km` : "—";
        const durationText = totalDuration ? (totalDuration >= 3600 ? `${Math.floor(totalDuration / 3600)} h ${Math.round((totalDuration % 3600) / 60)} min` : `${Math.round(totalDuration / 60)} min`) : "—";
        if (onRouteResult) onRouteResult({ distanceText, durationText, legs });
      }
    );
    return () => { active = false; };
  }, [loaded, routeKey, onRouteResult]);

  if (!hasKey) return <div className={`bg-slate-100 rounded-xl border border-slate-200 flex items-center justify-center text-slate-500 text-sm ${className}`}>Adaugă NEXT_PUBLIC_GOOGLE_MAPS_API_KEY pentru traseu și statistici.</div>;
  if (error) return <div className={`bg-red-50 rounded-xl border border-red-200 flex items-center justify-center text-red-600 text-sm ${className}`}>{error}</div>;
  if (!loaded) return <div className={`bg-slate-100 rounded-xl border border-slate-200 flex items-center justify-center text-slate-500 text-sm ${className}`}>Se încarcă harta...</div>;
  return <div ref={ref} className={className} style={{ minHeight: 256 }} />;
}
