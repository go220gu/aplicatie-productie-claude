import * as R from 'react/jsx-dev-runtime';
import type { ElementType, Key } from 'react';
import { traduce } from './motor';
import { tip } from './tip';
export type { JSX } from 'react/jsx-runtime';
export const Fragment = R.Fragment;
export const jsxDEV = (t: ElementType, p: Record<string, unknown>, k: Key | undefined, s: boolean, src?: R.JSXSource, self?: unknown) => R.jsxDEV(t, traduce(tip(t), p), k, s, src, self);
