"use client";
import { allowAppNavigation } from '@/lib/saveFeedback';
import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthProvider';
import { usePermissions } from '@/hooks/usePermissions';
import { useUiCustomization } from '@/context/UiCustomizationProvider';
import { NAV_ITEMS, accesNav, createShortcutDispatcher, keyboardChord } from '@/lib/uiCustomization';
import {surveyToolChord} from '@/lib/surveyToolShortcuts';

export default function GlobalShortcuts() {
  const router = useRouter(), pathname = usePathname();
  const { user } = useAuth();
  const { homePage, can, loading } = usePermissions();
  const { preferences } = useUiCustomization();
  useEffect(() => {
    // «Înapoi» se execută cu întârziere (Escape poate începe și altă scurtătură), când fereastra poate fi deja închisă.
    let executed = '', escapeLocal = false;
    const blocked = () => !!document.querySelector('[data-machine-alert-overlay], [data-shortcut-capture="true"]');
    const editable = () => {
      const target = document.activeElement as HTMLElement | null;
      return !!target?.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]');
    };
    const dialog = () => !!document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"], [role="listbox"], [role="menu"]');
    const run = (action: string) => {
      if (!user || blocked()) return;
      executed = action;
      if (action === 'home') { if (pathname !== homePage && allowAppNavigation()) router.push(homePage || '/comenzi'); return; }
      if (action === 'back') { if (!escapeLocal && !editable() && !dialog() && pathname !== '/' && pathname !== '/instalare' && allowAppNavigation()) router.back(); return; }
      if (editable() || dialog()) return;
      const events: Record<string, string> = { search: 'app-command-palette-toggle', newTask: 'personal-task-quick-create', quickTasks: 'personal-task-quick-view', sidebar: 'app-sidebar-toggle' };
      if (events[action]) { window.dispatchEvent(new CustomEvent(events[action])); return; }
      const item = NAV_ITEMS.find((nav) => `nav:${nav.id}` === action);
      if (item && !loading && accesNav(item, can) && allowAppNavigation()) router.push(item.path);
    };
    const dispatcher = createShortcutDispatcher(preferences.shortcuts, run);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!user || event.defaultPrevented || event.isComposing || event.repeat) return;
      if(event.target instanceof Element){const canvas=event.target.closest('[data-survey-canvas]');if(canvas?.getAttribute('data-survey-shortcuts')?.split('|').includes(surveyToolChord(event))){dispatcher.reset();return;}}
      if(event.target instanceof Element&&event.target.closest('[data-survey-canvas]')&&(['Escape','Delete','Backspace','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||(event.ctrlKey||event.metaKey)&&['a','d','z','y'].includes(event.key.toLowerCase())))return;
      if (blocked()) { dispatcher.reset(); return; }
      const chord = keyboardChord(event);
      // Un meniu desfășurat se închide întâi el; abia următorul Escape duce înapoi.
      const meniu = chord === 'Escape' && document.querySelector<HTMLDetailsElement>('details[data-meniu][open]');
      if (meniu) { event.preventDefault(); event.stopImmediatePropagation(); dispatcher.reset(); meniu.open = false; meniu.querySelector('summary')?.focus(); return; }
      // Escape keeps its local dismissal role in dialogs and forms.
      const localEscape = chord === 'Escape' && (editable() || dialog());
      escapeLocal = localEscape;
      if ((editable() || dialog()) && !localEscape) { dispatcher.reset(); return; }
      executed = '';
      if (dispatcher.feed(chord) && (!localEscape || executed === 'home')) { event.preventDefault(); event.stopImmediatePropagation(); }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', dispatcher.reset);
    return () => { dispatcher.reset(); window.removeEventListener('keydown', handleKeyDown, true); window.removeEventListener('blur', dispatcher.reset); };
  }, [router, pathname, homePage, user, preferences, can, loading]);
  return null;
}
