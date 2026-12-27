import { normalizeSidebarScale } from './uiCustomization';

// Desktop windows (including browser zoom) retain a small navigation rail with its own column.
// Small touch screens navigate from the account popover, unless desktop mode is enabled.
export const SIDEBAR_PHONE_QUERY = '(max-width: 767px) and (hover: none) and (pointer: coarse), (max-height: 500px) and (hover: none) and (pointer: coarse)';

export function sidebarLayoutStyles(value: unknown = 100) {
  const scale = normalizeSidebarScale(value) / 100;
  return `
    :root { --rail-scale: ${scale}; --rail-gutter: ${Math.round(480 * scale) / 10}px; }
    html[data-rail-wide] { --rail-gutter: ${Math.round(2120 * scale) / 10}px; }
    /* Meniul are locul lui: tot ce este în pagină începe la dreapta, indiferent cum este construită pagina. */
    body { padding-left: var(--rail-gutter); }
    main:not(main main) { margin-left: 0 !important; width: auto !important; }
    main[data-sidebar-page-gutter] { padding-left: 20px !important; padding-right: 24px !important; }
    @media ${SIDEBAR_PHONE_QUERY} {
      html:not([data-mobile-desktop="true"]) body { padding-left: 0; }
      html:not([data-mobile-desktop="true"]) main[data-sidebar-page-gutter] { padding-left: 12px !important; padding-right: 12px !important; }
      html:not([data-mobile-desktop="true"]) .ui-rail { display: none; }
      html:not([data-mobile-desktop="true"]) .ui-mobile-account { display: flex; }
      html:not([data-mobile-desktop="true"]) .ui-account-navigation { display: block; }
    }
  `;
}
