import { numar } from './comercial';
export type CursZi = { curs: number; data: string; sursa: 'BNR' | 'manual'; preluat: string; de?: string };
export type RaspunsCurs = { rate?: number; date?: string; source?: string; azi?: boolean; offline?: boolean; ultim?: { rate: number; date: string; source: string } | null };
export const ziBucuresti = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' });
export function valoareCurs(v: unknown): number | null { const n = numar(v); return n !== null && n >= 1 && n <= 20 ? Math.round(n * 1e4) / 1e4 : null; }
