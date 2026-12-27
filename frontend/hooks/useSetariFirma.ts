"use client";
import pb from '@/lib/pocketbase';
import { useAuth } from '@/context/AuthProvider';
import { useDate } from '@/hooks/useDate';
import { setarileMele, type IdSetare } from '@/lib/setariRoluri';

/** Tipologiile firmei și setările la care are acces utilizatorul. */
export function useSetariFirma() {
  const { user } = useAuth();
  const { date, incarcat, reincarca } = useDate(user ? async () => (await pb.collection('app_settings').getList(1, 1, { fields: 'id,tipologii,setari_roluri,ramase', requestKey: null })).items[0] || null : null, ['app_settings'], user?.id);
  const mele = incarcat ? setarileMele(date?.setari_roluri, (user?.roluri || []) as string[]) : [];
  return { setari: date, incarcat, reincarca, mele, poate: (id: IdSetare) => mele.some(s => s.id === id) };
}
