"use client";

import React from "react";
import type { AprovMoneda } from "@/lib/aprovizionareExtras";

type Props = {
  value: AprovMoneda;
  onChange: (m: AprovMoneda) => void;
  disabled?: boolean;
  className?: string;
};

export default function AprovMonedaToggle({ value, onChange, disabled, className = "" }: Props) {
  return (
    <div
      className={`inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold ${className}`}
      role="group"
      aria-label="Monedă prețuri"
    >
      {(["EUR", "RON"] as const).map((m) => (
        <button
          key={m}
          type="button"
          disabled={disabled}
          onClick={() => onChange(m)}
          className={`px-2.5 py-1 rounded-md transition ${
            value === m
              ? m === "EUR"
                ? "bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-200"
                : "bg-white text-indigo-700 shadow-sm ring-1 ring-indigo-200"
              : "text-slate-500 hover:text-slate-700"
          }`}
        >
          {m}
        </button>
      ))}
    </div>
  );
}
