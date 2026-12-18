"use client";
import React, { useState, useEffect, useRef } from "react";
import pb from "@/lib/pocketbase";
import { useGoogleMaps } from "@/components/TransportMap";

type PlacePredictionNew = { text: { toString(): string }; toPlace(): Promise<{ fetchFields(opts: { fields: string[] }): Promise<void>; formattedAddress?: string }> };

export function AddressAutocomplete({
  value,
  onChange,
  placeholder = "Adresă (caută în librărie sau Google)",
  className = "",
  id,
  onBlur,
}: {
  value: string;
  onChange: (address: string) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  onBlur?: () => void;
}) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState<{ id: string; alias: string; adresa: string }[]>([]);
  const [googleSuggestions, setGoogleSuggestions] = useState<PlacePredictionNew[]>([]);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const lastRequestRef = useRef<string>("");
  const sessionTokenRef = useRef<any>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const { loaded: mapsLoaded, hasKey: hasMapsKey } = useGoogleMaps();

  useEffect(() => { setQuery(value); }, [value]);

  useEffect(() => {
    if (!open) return;
    pb.collection("transport_address_library").getFullList({ sort: "alias" }).then((list) => setLibrary(list)).catch(() => setLibrary([]));
  }, [open]);

  const q = query.trim().toLowerCase();
  const libraryFiltered = q.length >= 2 ? library.filter((a) => (a.alias || "").toLowerCase().includes(q) || (a.adresa || "").toLowerCase().includes(q)).slice(0, 6) : [];

  useEffect(() => {
    if (!mapsLoaded || !hasMapsKey || !query.trim() || query.trim().length < 3) {
      setGoogleSuggestions([]);
      setGoogleError(null);
      return;
    }
    const requestQuery = query.trim();
    lastRequestRef.current = requestQuery;
    setLoadingGoogle(true);
    setGoogleError(null);
    (async () => {
      try {
        const placesLib = await (window as any).google?.maps?.importLibrary("places");
        if (!placesLib?.AutocompleteSuggestion) {
          setGoogleError("Places API (New) nu e disponibil.");
          setGoogleSuggestions([]);
          setLoadingGoogle(false);
          return;
        }
        if (!sessionTokenRef.current) sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        const request: any = {
          input: requestQuery,
          sessionToken: sessionTokenRef.current,
        };
        const { suggestions } = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(request);
        if (lastRequestRef.current !== requestQuery) return;
        setGoogleError(null);
        setGoogleSuggestions((suggestions || []).map((s: any) => s.placePrediction).filter(Boolean));
      } catch (err: any) {
        if (lastRequestRef.current !== requestQuery) return;
        const msg = err?.message || String(err);
        const is403 = msg.includes("403") || (err?.status === 403);
        const hint = is403
          ? "Acces interzis (403). În Google Cloud: Places API (New) activat, domeniul tău (*.vercel.app sau domeniul exact) la restricții referrer pentru cheie, facturare activată."
          : msg.includes("not enabled") || msg.includes("Legacy")
            ? "Folosește Places API (New) în Google Cloud."
            : "Eroare la căutare.";
        setGoogleError(hint);
        setGoogleSuggestions([]);
      } finally {
        if (lastRequestRef.current === requestQuery) setLoadingGoogle(false);
      }
    })();
  }, [query, mapsLoaded, hasMapsKey]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, []);

  const selectLibrary = (item: { adresa: string }) => {
    onChange(item.adresa);
    setQuery(item.adresa);
    setOpen(false);
  };

  const selectGoogle = async (placePrediction: PlacePredictionNew) => {
    try {
      const place = await placePrediction.toPlace();
      await place.fetchFields({ fields: ["formattedAddress"] });
      const addr = (place as any).formattedAddress || placePrediction.text?.toString?.() || "";
      if (addr) {
        onChange(addr);
        setQuery(addr);
      }
      sessionTokenRef.current = null;
    } catch (_) {}
    setOpen(false);
  };

  const hasQuery = query.trim().length >= 2;
  const showDropdown = open && (hasQuery || libraryFiltered.length > 0 || googleSuggestions.length > 0 || loadingGoogle);

  const handleInputBlur = () => {
    if (query.trim() !== value) onChange(query.trim());
    onBlur?.();
  };

  return (
    <div ref={wrapperRef} className="relative">
      <input
        id={id}
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={handleInputBlur}
        placeholder={placeholder}
        className={className}
        autoComplete="off"
      />
      {showDropdown && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          {libraryFiltered.length > 0 && (
            <>
              <div className="px-2 py-1.5 text-[10px] font-bold text-slate-400 uppercase border-b border-slate-100">Din librăria ta</div>
              {libraryFiltered.map((item) => (
                <button key={item.id} type="button" onClick={() => selectLibrary(item)} className="w-full text-left px-3 py-2 hover:bg-teal-50 border-b border-slate-50 text-sm">
                  <span className="font-medium text-slate-800">{item.alias}</span>
                  <span className="text-slate-500 block truncate text-xs">{item.adresa}</span>
                </button>
              ))}
            </>
          )}
          {hasMapsKey && (hasQuery || libraryFiltered.length > 0 || googleSuggestions.length > 0 || loadingGoogle) && (
            <>
              <div className="px-2 py-1.5 text-[10px] font-bold text-slate-400 uppercase border-b border-slate-100 select-none pointer-events-none">Google Maps</div>
              {loadingGoogle && googleSuggestions.length === 0 && !googleError && <div className="px-3 py-2 text-slate-500 text-sm">Se caută...</div>}
              {googleError && <div className="px-3 py-2 text-amber-600 text-sm">{googleError}</div>}
              {!loadingGoogle && googleSuggestions.length === 0 && hasQuery && !googleError && <div className="px-3 py-2 text-slate-500 text-sm">Nu s-au găsit rezultate.</div>}
              {googleSuggestions.slice(0, 5).map((p, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => selectGoogle(p)}
                  className="w-full text-left px-3 py-2 hover:bg-blue-50 border-b border-slate-50 text-sm text-slate-700"
                >
                  {typeof p.text?.toString === "function" ? p.text.toString() : String(p)}
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
