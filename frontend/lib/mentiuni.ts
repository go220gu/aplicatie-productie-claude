const CAUTARE = /@([\p{L}\d_]*)$/u;
/** Ce s-a scris după ultimul @ de la finalul mesajului; null dacă nu se caută un coleg. */
export const cautareMentiune = (text: string) => text.match(CAUTARE)?.[1].toLowerCase() ?? null;
export const puneMentiunea = (text: string, nume: string) => text.replace(CAUTARE, () => `@${nume} `);

export type Alegere = { fel: 'muta'; la: number } | { fel: 'alege'; la: number } | { fel: 'inchide' } | null;
/** Tastele listei cu colegi. Enter alege colegul; numele scris deja complet se trimite. */
export function tastaMentiuni(tasta: string, shift: boolean, nume: readonly string[], activ: number, cautat: string): Alegere {
  if (!nume.length) return null;
  const la = Math.min(activ, nume.length - 1);
  if (tasta === 'ArrowDown') return { fel: 'muta', la: (la + 1) % nume.length };
  if (tasta === 'ArrowUp') return { fel: 'muta', la: (la - 1 + nume.length) % nume.length };
  if (tasta === 'Escape') return { fel: 'inchide' };
  if (tasta === 'Tab' && !shift) return { fel: 'alege', la };
  if (tasta === 'Enter' && !shift) return nume[la].toLowerCase() === cautat.toLowerCase() ? null : { fel: 'alege', la };
  return null;
}
