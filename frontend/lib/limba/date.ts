import { inEngleza, tr } from './motor';
// În engleză, zilele și lunile scrise cu litere trec în engleză. Datele numerice și numerele își păstrează forma românească (29.12.2026; 1.250,50), pentru că aceeași formă se și citește din câmpuri.
let pus = false;
const roman = (l: unknown) => (Array.isArray(l) ? l[0] : l) === 'ro-RO' || l === 'ro';
const cuLitere = (o?: Intl.DateTimeFormatOptions) => !!o && (o.weekday || o.month === 'long' || o.month === 'short' || o.month === 'narrow' || (o.dateStyle && o.dateStyle !== 'short'));
export function potrivesteDate(limba: 'ro' | 'en') {
  if (pus || limba !== 'en' || typeof window === 'undefined') return; pus = true;
  const ales = (l: Intl.LocalesArgument, o?: Intl.DateTimeFormatOptions) => inEngleza() && roman(l) && cuLitere(o) ? 'en-GB' : l;
  const D = Intl.DateTimeFormat;
  Intl.DateTimeFormat = new Proxy(D, { construct: (T, [l, o]) => new T(ales(l, o), o), apply: (T, _, [l, o]) => T(ales(l, o), o) });
  for (const k of ['toLocaleDateString', 'toLocaleString', 'toLocaleTimeString'] as const) { const vechi = Date.prototype[k]; Date.prototype[k] = function (this: Date, l?: Intl.LocalesArgument, o?: Intl.DateTimeFormatOptions) { return vechi.call(this, ales(l, o) as string, o); }; }
  const I = Intl as { -readonly [K in keyof typeof Intl]: (typeof Intl)[K] }, R = I.RelativeTimeFormat; if (R) I.RelativeTimeFormat = new Proxy(R, { construct: (T, [l, o]) => new T(inEngleza() && roman(l) ? 'en-GB' : l, o) });
  // Ferestrele simple ale browserului.
  const { alert, confirm, prompt } = window;
  window.alert = m => alert.call(window, typeof m === 'string' ? tr(m) : m); window.confirm = m => confirm.call(window, m && tr(m)); window.prompt = (m, d) => prompt.call(window, m && tr(m), d);
}
