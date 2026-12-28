"use client";
import pb from '@/lib/pocketbase';
import { useDate } from '@/hooks/useDate';
import { materialeEstimate, materialeNecesar } from '@/lib/comercial';

type Estimare = Parameters<typeof materialeEstimate>[0][number];
/** Materialele estimate și cele din aprovizionare, aceleași în „Consumuri și costuri” și în postcalcul. */
export const useMaterialeComanda = (comanda: string) => useDate(async () => {
  const o = { requestKey: null }, [c, articole, estimari] = await Promise.all([pb.collection('comenzi').getOne(comanda, { fields: 'id,necesar_aprovizionare', ...o }), pb.collection('estimari_articole').getFullList<{ id: string; nume: string; tiraj: number }>({ filter: pb.filter('comanda_id={:comanda}', { comanda }), ...o }), pb.collection('estimari').getFullList<Estimare>({ filter: pb.filter('comanda_id={:comanda} && selectata=true', { comanda }), ...o })]);
  let necesar: unknown = c.necesar_aprovizionare; if (typeof necesar === 'string') try { necesar = JSON.parse(necesar); } catch { necesar = []; }
  return { estimate: materialeEstimate(estimari, articole), necesar: materialeNecesar(necesar) };
}, ['comenzi', 'estimari', 'estimari_articole'], comanda);
