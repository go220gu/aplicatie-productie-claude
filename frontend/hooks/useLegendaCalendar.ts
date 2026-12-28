"use client";
import { createContext, useContext, useMemo } from 'react';
import pb from '@/lib/pocketbase';
import { useDate } from '@/hooks/useDate';
import { legendaCalendar, LEGENDA_IMPLICITA, type CuloareLegenda } from '@/lib/calendarLegenda';

const Context = createContext<readonly CuloareLegenda[]>(LEGENDA_IMPLICITA);
export const LegendaCalendar = Context.Provider;
export const useLegenda = () => useContext(Context);
/** O singură citire pe pagină; cartonașele primesc legenda prin context. */
export function useLegendaFirmei(utilizator?: string) {
  const { date, reincarca } = useDate(utilizator ? async () => (await pb.collection('app_settings').getList<{ id: string; calendar_legenda?: unknown }>(1, 1, { fields: 'id,calendar_legenda', requestKey: null })).items[0] || null : null, ['app_settings'], utilizator);
  const legenda = useMemo(() => legendaCalendar(date?.calendar_legenda), [date]);
  const salveaza = async (l: CuloareLegenda[]) => { if (!date) throw new Error('Setările firmei nu au putut fi citite.'); await pb.collection('app_settings').update(date.id, { calendar_legenda: l }, { requestKey: null }); await reincarca(); };
  return { legenda, salveaza };
}
