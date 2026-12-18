/** Consume each scroll axis separately, then pass any remainder to ancestors. */
export function scrollFromElement(target: Element, dx: number, dy: number) {
  let x = dx, y = dy, element: Element | null = target;
  const root = document.scrollingElement;
  while (element && (Math.abs(x) > .1 || Math.abs(y) > .1)) {
    const style = getComputedStyle(element);
    const horizontal = element === root || /(auto|scroll|overlay)/.test(style.overflowX);
    const vertical = element === root || /(auto|scroll|overlay)/.test(style.overflowY);
    const left = element.scrollLeft, top = element.scrollTop;
    if (horizontal && element.scrollWidth > element.clientWidth) element.scrollLeft += x;
    if (vertical && element.scrollHeight > element.clientHeight) element.scrollTop += y;
    x -= element.scrollLeft - left; y -= element.scrollTop - top;
    // A modal must never scroll the page behind it when its content reaches an edge.
    if (element.matches('dialog[open],[aria-modal="true"]')) break;
    element = element.parentElement;
  }
}
