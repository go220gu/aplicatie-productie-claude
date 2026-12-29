/** O fereastră se închide la apăsarea în afara ei numai dacă și apăsarea, și ridicarea butonului au fost pe fundal.
 *  Browserul trimite „click” părintelui comun: textul selectat cu mouse-ul, dus peste marginea ferestrei, ajungea ca un click pe fundal și o închidea. */
export type Suprafata = { fundal: boolean };
export const clicStrain = (tinta: Suprafata, jos: unknown, sus: unknown) => tinta.fundal && !!jos && (jos !== tinta || !!sus && sus !== tinta);

/** Fundalul: un element care acoperă tot ecranul, sau fereastra nativă (al cărei fundal îi aparține). */
export function esteFundal(el: Element) {
  if (el instanceof HTMLDialogElement) return true;
  const c = el.getBoundingClientRect(); if (c.width < innerWidth * .9 || c.height < innerHeight * .9) return false;
  for (let x: Element | null = el; x && x !== document.body; x = x.parentElement) if (x instanceof HTMLDialogElement || getComputedStyle(x).position === 'fixed') return true;
  return false;
}
