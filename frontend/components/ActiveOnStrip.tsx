"use client";

import React from 'react';
import Link from 'next/link';
import { useActivity } from '@/hooks/useActivity';
import { useLanguage } from '@/context/LanguageContext';

/** Banda "Activ pe: #ibee - client - denumire" sau "Activ pe: N/A" pentru dashboard și lista comenzi */
export default function ActiveOnStrip() {
  const { t } = useLanguage();
  const { currentSession, loading } = useActivity();

  const comanda = currentSession?.expand?.comanda;
  const taskLabel = currentSession?.task_label;
  const label = t('activ_pe_label');

  if (loading) {
    return (
      <div className="text-slate-400 text-sm font-medium py-1.5 truncate">
        {label} <span className="animate-pulse">...</span>
      </div>
    );
  }

  if (!comanda) {
    if (taskLabel) {
      return (
        <div className="text-sm font-medium py-1.5 flex items-center gap-1.5 min-w-0">
          <span className="text-slate-600 shrink-0">{label}</span>
          <span className="text-green-700 truncate font-semibold">{taskLabel}</span>
        </div>
      );
    }

    return (
      <div className="text-slate-500 text-sm font-medium py-1.5">
        {label} <span className="text-slate-400 font-normal">{t('activ_pe_na')}</span>
      </div>
    );
  }

  const ibee = comanda.ibee_id ? `#${comanda.ibee_id}` : '—';
  const client = comanda.client || '—';
  const titlu = taskLabel || comanda.titlu || '—';
  const text = `${ibee} · ${client} · ${titlu}`;

  return (
    <div className="text-sm font-medium py-1.5 flex items-center gap-1.5 min-w-0">
      <span className="text-slate-600 shrink-0">{label}</span>
      <Link
        href={`/comenzi/${comanda.id}`}
        className="text-green-700 hover:text-green-800 hover:underline truncate font-semibold flex items-center gap-1"
        title={text}
      >
        <span className="w-2 h-2 rounded-full bg-green-500 shrink-0 animate-pulse" />
        <span className="truncate">{text}</span>
      </Link>
    </div>
  );
}
