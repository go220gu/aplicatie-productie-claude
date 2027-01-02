"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, ClipboardList, FileText } from "lucide-react";

export type HalaLinieOferta = {
  id?: number | string;
  denumire?: string;
  descriere?: string;
  cantitate?: number;
  um?: string;
};

type Props = {
  articole: HalaLinieOferta[];
  observatii?: string;
};

export default function HalaComandaDetaliiExpand({ articole, observatii }: Props) {
  const [open, setOpen] = useState(false);
  const obs = observatii?.trim() || "";
  const hasArticole = articole.length > 0;
  const hasObservatii = obs.length > 0;

  const summaryParts: string[] = [];
  if (hasArticole) summaryParts.push(`${articole.length} articol${articole.length === 1 ? "" : "e"}`);
  if (hasObservatii) summaryParts.push("observații");

  return (
    <div className="mb-4">
      <button data-tour="details"
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full bg-white rounded-2xl border border-slate-200 shadow-sm px-4 py-3 flex items-center gap-3 text-left active:bg-slate-50 transition"
        aria-expanded={open}
      >
        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
          <ClipboardList size={20} className="text-slate-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-base font-bold text-slate-900">Detalii comandă</p>
          <p className="text-sm text-slate-500 truncate">
            {summaryParts.length > 0 ? summaryParts.join(" · ") : "Fără articole sau observații"}
          </p>
        </div>
        {open ? (
          <ChevronUp size={22} className="text-slate-400 shrink-0" />
        ) : (
          <ChevronDown size={22} className="text-slate-400 shrink-0" />
        )}
      </button>

      {open && (
        <div className="mt-2 space-y-2">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-sm font-bold text-slate-700 flex items-center gap-2">
              <ClipboardList size={16} className="text-indigo-600" />
              Articole
            </div>
            {!hasArticole ? (
              <p className="px-4 py-4 text-sm text-slate-500">Nu există articole la această comandă.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {articole.map((linie, idx) => (
                  <div key={linie.id ?? idx} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-xs font-bold text-slate-400 shrink-0 pt-0.5">#{idx + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-base font-semibold text-slate-900 leading-snug">
                          {linie.denumire?.trim() || "—"}
                        </p>
                        <p className="text-sm font-bold text-indigo-700 mt-1">
                          {linie.cantitate ?? "—"} {linie.um || "buc"}
                        </p>
                        {linie.descriere?.trim() && (
                          <p className="text-sm text-slate-500 mt-1.5 leading-snug whitespace-pre-wrap">
                            {linie.descriere}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-sm font-bold text-slate-700 flex items-center gap-2">
              <FileText size={16} className="text-amber-600" />
              Observații
            </div>
            {!hasObservatii ? (
              <p className="px-4 py-4 text-sm text-slate-500">Nu există observații la această comandă.</p>
            ) : (
              <p className="px-4 py-3 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{obs}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
