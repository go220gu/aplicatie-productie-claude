// Fabrica de elemente a aplicației: aceeași din React, cu textele trecute prin dicționar (vezi motor.ts).
import * as R from 'react/jsx-runtime';
import type { ElementType, Key } from 'react';
import { traduce } from './motor';
import { tip } from './tip';
export type { JSX } from 'react/jsx-runtime';
export const Fragment = R.Fragment;
export const jsx = (t: ElementType, p: Record<string, unknown>, k?: Key) => R.jsx(t, traduce(tip(t), p), k);
export const jsxs = (t: ElementType, p: Record<string, unknown>, k?: Key) => R.jsxs(t, traduce(tip(t), p), k);
