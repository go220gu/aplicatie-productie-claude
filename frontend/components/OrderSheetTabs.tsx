"use client";
import { useCallback, useState, type ReactNode } from 'react';

export const ORDER_SHEET_SECTIONS = ['general', 'articole', 'estimare', 'costuri', 'fisiere'] as const;
export type OrderSheetSection = typeof ORDER_SHEET_SECTIONS[number];
const LABELS = {
  ro: { general: 'General', articole: 'Articole și BT', costuri: 'Consumuri și costuri', estimare: 'Estimare și materiale', fisiere: 'Fișiere' },
  en: { general: 'General', articole: 'Items and proofs', costuri: 'Consumption and costs', estimare: 'Estimates and materials', fisiere: 'Files' },
};
const COPY = {
  ro: { sections: 'Secțiunile comenzii', commercial: 'Date comerciale', identification: 'Identificare și valoare', production: 'Planificare și producție', estimateTitle: 'Estimare și materiale', estimateDescription: 'Calculează consumurile, pregătește oferta și gestionează materialele necesare comenzii.', openEstimate: 'Deschide estimarea și materialele', openSupply: 'Deschide aprovizionarea', saveFirst: 'Salvează comanda pentru a accesa această secțiune.', outsideProduction: 'În afara producției', inProduction: 'În producție', tranches: 'Editează tranșele' },
  en: { sections: 'Order sections', commercial: 'Commercial details', identification: 'Identification and value', production: 'Planning and production', estimateTitle: 'Estimates and materials', estimateDescription: 'Calculate consumption, prepare the quote and manage the materials required for this order.', openEstimate: 'Open estimates and materials', openSupply: 'Open procurement', saveFirst: 'Save the order to access this section.', outsideProduction: 'Not in production', inProduction: 'In production', tranches: 'Edit deliveries' },
};
export const orderSheetText = (locale: string) => COPY[locale === 'en' ? 'en' : 'ro'];

export function useOrderSheetSection(orderId: string) {
  const [state, setState] = useState<{ orderId: string; section: OrderSheetSection }>({ orderId, section: 'general' });
  if (state.orderId !== orderId) setState({ orderId, section: 'general' });
  // Funcție stabilă și stare păstrată când nu se schimbă nimic: este folosită în efecte, unde altfel ar porni o buclă de redesenare.
  const setSection = useCallback((section: OrderSheetSection) => setState(s => s.orderId === orderId && s.section === section ? s : { orderId, section }), [orderId]);
  return { section: state.orderId === orderId ? state.section : 'general' as OrderSheetSection, setSection };
}

export default function OrderSheetTabs({ active, onChange, locale, fileCount = 0, actions,hiddenSections=[] }: { active: OrderSheetSection; onChange: (section: OrderSheetSection) => void; locale: string; fileCount?: number; actions?: ReactNode;hiddenSections?:readonly OrderSheetSection[] }) {
  const labels = LABELS[locale === 'en' ? 'en' : 'ro'];
  const sections=ORDER_SHEET_SECTIONS.filter(s=>!hiddenSections.includes(s));
  return <div data-tour="sheet-tabs" className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-200 pt-2"><div role="tablist" aria-label={orderSheetText(locale).sections} className="flex min-w-0 flex-1 basis-full gap-1 overflow-x-auto sm:basis-0" onKeyDown={event => {
    const index = sections.indexOf(active);
    const next = event.key === 'ArrowRight' ? (index + 1) % sections.length : event.key === 'ArrowLeft' ? (index + sections.length - 1) % sections.length : event.key === 'Home' ? 0 : event.key === 'End' ? sections.length - 1 : null;
    if (next === null) return;
    event.preventDefault(); event.stopPropagation();
    const section = sections[next]; onChange(section);
    requestAnimationFrame(() => document.getElementById(`order-tab-${section}`)?.focus());
  }}>
    {sections.map(section => <button key={section} type="button" role="tab" id={`order-tab-${section}`} aria-controls={`order-panel-${section}`} aria-selected={active === section} tabIndex={active === section ? 0 : -1} onClick={() => onChange(section)} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${active === section ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'}`}>{labels[section]}{section === 'fisiere' && fileCount > 0 && <span className={`ml-1.5 rounded px-1 text-[10px] ${active === section ? 'bg-white/20' : 'bg-slate-200'}`}>{fileCount}</span>}</button>)}
  </div>{actions && <div className="ml-auto flex shrink-0 items-center">{actions}</div>}</div>;
}

export function OrderSheetPanel({ section, active, children }: { section: OrderSheetSection; active: OrderSheetSection; children: ReactNode }) {
  // Hide without unmounting: child editors retain drafts, file selections and subscriptions.
  return <section id={`order-panel-${section}`} role="tabpanel" aria-labelledby={`order-tab-${section}`} hidden={active !== section} style={{ display: active === section ? 'block' : 'none' }} tabIndex={0} className="min-w-0 space-y-4 outline-none md:space-y-6">{children}</section>;
}
