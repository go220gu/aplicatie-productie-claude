"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, ChevronDown, Copy, FileDown, FileSpreadsheet } from 'lucide-react';

export default function QuickQuoteActions({ busy, hasItems, canEdit, canCreateOrder, canPdf, onOrder, onPdf, onExcel, onText }: {
  busy: boolean; hasItems: boolean; canEdit: boolean; canCreateOrder: boolean; canPdf: boolean;
  onOrder: () => void; onPdf: () => void; onExcel: () => void; onText: () => void;
}) {
  const [open, setOpen] = useState<'continue' | 'export' | null>(null), [position, setPosition] = useState({ top: 0, left: 0 });
  const group = useRef<HTMLDivElement>(null), nextButton = useRef<HTMLButtonElement>(null), exportButton = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);
  const menuId = useId(), unavailable = busy || !hasItems || !canEdit;
  const close = useCallback((focus = false) => { if (focus) (open === 'continue' ? nextButton : exportButton).current?.focus(); setOpen(null); }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const anchor = (open === 'continue' ? nextButton : exportButton).current!.getBoundingClientRect();
    const width = Math.min(280, document.documentElement.clientWidth - 16), height = menu.current?.offsetHeight || 190;
    const viewportHeight = Math.min(window.innerHeight, window.visualViewport?.height ?? window.innerHeight);
    setPosition({ left: Math.max(8, Math.min(anchor.right - width, document.documentElement.clientWidth - width - 8)), top: Math.max(8, Math.min(anchor.top - height - 6, viewportHeight - height - 8)) });
    menu.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!group.current?.contains(event.target as Node) && !menu.current?.contains(event.target as Node)) close(); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(true); } };
    const scroll = (event: Event) => { if (!menu.current?.contains(event.target as Node)) close(); };
    const resize = () => close();
    window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', escape, true); window.addEventListener('scroll', scroll, true); window.addEventListener('resize', resize);
    return () => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', escape, true); window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', resize); };
  }, [open, close]);
  const actions = open === 'continue' ? [
    { name: 'Transformă în comandă', help: canCreateOrder ? 'Deschide formularul · prețurile pot lipsi' : 'Necesită drept de editare pentru fișe de comandă.', allowed: canCreateOrder, run: onOrder, Icon: ArrowRight },
    { name: 'Pregătește oferta PDF', help: canPdf ? 'Deschide configurarea ofertei pentru client' : 'Completează estimarea și bifează verificarea de mai jos.', allowed: canPdf, run: onPdf, Icon: FileDown },
  ] : [
    { name: 'Excel cu autocomplete', help: 'Consumuri, prețuri și formule editabile', allowed: true, run: onExcel, Icon: FileSpreadsheet },
    { name: 'Text pentru email', help: 'Descriere și lista de materiale, de copiat', allowed: true, run: onText, Icon: Copy },
  ];
  return <div ref={group} className="flex flex-wrap gap-2">
    <button ref={exportButton} type="button" disabled={unavailable} aria-haspopup="menu" aria-expanded={open === 'export' && !unavailable} aria-controls={open === 'export' ? menuId : undefined} onClick={() => setOpen(current => current === 'export' ? null : 'export')} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen('export'); } }} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-40">Exportă<ChevronDown size={14} /></button>
    <button ref={nextButton} type="button" disabled={unavailable} aria-haspopup="menu" aria-expanded={open === 'continue' && !unavailable} aria-controls={open === 'continue' ? menuId : undefined} onClick={() => setOpen(current => current === 'continue' ? null : 'continue')} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen('continue'); } }} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-40">Continuă<ChevronDown size={14} /></button>
    {open && !unavailable && createPortal(<div id={menuId} ref={menu} role="menu" aria-label={open === 'continue' ? 'Continuă estimarea' : 'Exportă estimarea'} data-shortcut-capture="true" style={{ ...position, width: 'min(280px, calc(100vw - 16px))' }} className="fixed z-[80] max-h-[calc(100dvh-16px)] overflow-y-auto rounded-lg border bg-white p-1 shadow-xl" onKeyDown={event => {
      const items = [...menu.current!.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')], index = items.indexOf(document.activeElement as HTMLButtonElement); let next = -1;
      if (event.key === 'ArrowDown') next = (index + 1) % items.length; if (event.key === 'ArrowUp') next = (index + items.length - 1) % items.length;
      if (event.key === 'Home') next = 0; if (event.key === 'End') next = items.length - 1;
      if (next >= 0) { event.preventDefault(); items[next]?.focus(); }
      if ((event.key === 'Enter' || event.key === ' ') && index >= 0) { event.preventDefault(); items[index].click(); } if (event.key === 'Tab') close();
    }}>{actions.map(({ name, help, allowed, run, Icon }) => <button key={name} role="menuitem" type="button" disabled={!allowed} onClick={() => { close(true); run(); }} className="flex w-full items-start gap-2 rounded-md px-3 py-2.5 text-left text-slate-700 hover:bg-slate-100 focus:bg-indigo-50 disabled:opacity-50"><Icon size={16} className="mt-0.5 shrink-0 text-indigo-600" /><span><span className="block text-xs font-semibold">{name}</span><span className="mt-0.5 block text-[10px] leading-relaxed text-slate-500">{help}</span></span></button>)}</div>, document.body)}
  </div>;
}
