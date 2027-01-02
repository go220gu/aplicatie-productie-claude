"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { createPortal } from 'react-dom';
import { Monitor, Smartphone, MousePointer2, Maximize, Keyboard, Calculator, Settings, HelpCircle } from 'lucide-react';
import VirtualTouchpad from './VirtualTouchpad';
import FloatingMobilePanel from './FloatingMobilePanel';
import VirtualKeyboard from './VirtualKeyboard';
import { desktopViewportContent, DESKTOP_WIDTH, DESKTOP_WIDTHS, MOBILE_DESKTOP_EVENT, MOBILE_VIEWPORT_COOKIE, parseDesktopViewportCookie } from '@/lib/mobileDesktop';
import { editableField, type EditableField } from '@/lib/virtualKeyboard';
import { allowAppNavigation } from '@/lib/saveFeedback';
import { suppressNativeKeyboard } from '@/lib/mobileInputPolicy';

type LockableOrientation = ScreenOrientation & { lock?: (orientation: string) => Promise<void> };
export default function MobileDesktopControls() {
  const pathname = usePathname();
  const [mobile, setMobile] = useState(false), [desktop, setDesktop] = useState(false), [touchpad, setTouchpad] = useState(false), [scale, setScale] = useState(1), [notice, setNotice] = useState('');
  const [width, setWidth] = useState(DESKTOP_WIDTH), [options, setOptions] = useState(false), [keyboard, setKeyboard] = useState<'number' | 'text' | null>(null);
  const [actualWidth, setActualWidth] = useState(0);
  const [toolHost, setToolHost] = useState<HTMLElement | null>(null);
  const [disableNativeKeyboard, setDisableNativeKeyboard] = useState(false);
  const [nativePhotoMode, setNativePhotoMode] = useState(false);
  const cursorPosition = useRef<{ x: number; y: number } | null>(null);
  const cursorState = useMemo(() => ({ read: () => cursorPosition.current, write: (point: { x: number; y: number }) => { cursorPosition.current = point; } }), []);
  const ownedFullscreen = useRef(false), focused = useRef<EditableField | null>(null);
  useEffect(() => { setMobile(navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches); try { const cookie = parseDesktopViewportCookie(document.cookie.split('; ').find(part => part.startsWith(MOBILE_VIEWPORT_COOKIE + '='))?.slice(MOBILE_VIEWPORT_COOKIE.length + 1)); setDesktop(sessionStorage.getItem('mobile-desktop') === '1' || sessionStorage.getItem('mobile-desktop') === null && !!cookie); setTouchpad(sessionStorage.getItem('mobile-touchpad') === '1'); setDisableNativeKeyboard(localStorage.getItem('mobile-disable-native-keyboard') === '1'); const saved = Number(localStorage.getItem('mobile-desktop-width')); if (DESKTOP_WIDTHS.includes(saved as typeof DESKTOP_WIDTHS[number])) setWidth(saved); else if (cookie) setWidth(cookie.width); } catch { /* Optional persistence. */ } }, []);
  useEffect(() => {
    if (!mobile || pathname !== '/login') return;
    document.querySelectorAll<HTMLMetaElement>('meta[name=viewport]').forEach(meta => { meta.content = 'width=device-width, initial-scale=1, viewport-fit=cover'; });
    document.cookie = `${MOBILE_VIEWPORT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  }, [mobile, pathname]);
  useEffect(() => { if (mobile && pathname !== '/login' && (disableNativeKeyboard || keyboard)) return suppressNativeKeyboard(); }, [disableNativeKeyboard, keyboard, mobile, pathname]);
  useEffect(() => { const update = () => { setScale(window.visualViewport?.scale || 1); setActualWidth(document.documentElement.clientWidth); }; update(); window.visualViewport?.addEventListener('resize', update); window.addEventListener('resize', update); return () => { window.visualViewport?.removeEventListener('resize', update); window.removeEventListener('resize', update); }; }, []);
  useEffect(() => {
    if (!mobile) return;
    const update = () => { const dialogs = document.querySelectorAll<HTMLDialogElement>('dialog[open]'); const next = dialogs[dialogs.length - 1] || document.body; setToolHost(previous => previous === next ? previous : next); setNativePhotoMode(!!document.querySelector('[data-native-photo-gestures]')); };
    const observer = new MutationObserver(update); observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] }); update();
    return () => observer.disconnect();
  }, [mobile]);
  useEffect(() => {
    const remember = (event: FocusEvent) => { const field = event.target as Element; if (editableField(field)) focused.current = field; };
    document.addEventListener('focusin', remember); if (editableField(document.activeElement)) remember({ target: document.activeElement } as unknown as FocusEvent);
    return () => document.removeEventListener('focusin', remember);
  }, []);
  useEffect(() => {
    const viewport = document.querySelector<HTMLMetaElement>('meta[name=viewport]'); if (!viewport || !mobile || !desktop || pathname === '/login') return;
    const original = 'width=device-width, initial-scale=1, viewport-fit=cover', root = document.documentElement;
    root.dataset.mobileDesktop = 'true'; window.dispatchEvent(new Event(MOBILE_DESKTOP_EVENT));
    root.style.setProperty('--mobile-desktop-width', `${width}px`);
    let orientationTimer: ReturnType<typeof setTimeout>, releaseTimer: ReturnType<typeof setTimeout> | undefined;
    let expected = '', minimumScale = 1, physicalWidth = 0;
    const ensureMetadata = () => {
      document.querySelectorAll<HTMLMetaElement>('meta[name=viewport]').forEach(meta => { if (meta.content !== expected) meta.content = expected; });
    };
    const deviceWidth = () => (window.visualViewport?.width || innerWidth) * (window.visualViewport?.scale || 1);
    const apply = () => {
      clearTimeout(releaseTimer);
      physicalWidth = deviceWidth(); minimumScale = Math.min(1, Math.max(240, physicalWidth) / width);
      document.cookie = `${MOBILE_VIEWPORT_COOKIE}=${encodeURIComponent(JSON.stringify({width,screen:physicalWidth}))}; Path=/; SameSite=Lax`;
      expected = desktopViewportContent(physicalWidth, width, true); ensureMetadata();
      releaseTimer = setTimeout(() => {
        expected = desktopViewportContent(physicalWidth, width); ensureMetadata(); releaseTimer = undefined;
        window.dispatchEvent(new Event('resize'));
      }, 300);
    };
    const updateScale = () => {
      root.style.setProperty('--mobile-desktop-height', `${window.visualViewport?.height || window.innerHeight}px`);
      // Native dialogs or replaced metadata may change the browser's fit. Preserve
      // intentional zoom-in, but never shrink below the selected desktop resolution.
      if (!releaseTimer && (window.visualViewport?.scale || 1) < minimumScale * .95) apply();
    };
    const resize = () => { if (Math.abs(deviceWidth() - physicalWidth) > 2) apply(); updateScale(); };
    const focus = () => { ensureMetadata(); updateScale(); };
    const rotate = () => { clearTimeout(orientationTimer); orientationTimer = setTimeout(() => { apply(); updateScale(); }, 180); };
    apply(); updateScale();
    // Next.js can replace viewport tags after navigation. Watching only the head
    // avoids tying resolution changes to jobs, portals or ordinary UI renders.
    const observer = new MutationObserver(ensureMetadata);
    observer.observe(document.head, { subtree: true, childList: true, attributes: true, attributeFilter: ['content', 'name'] });
    window.addEventListener('orientationchange', rotate); window.addEventListener('resize', resize); window.addEventListener('focus', focus);
    window.visualViewport?.addEventListener('resize', updateScale);
    return () => {
      observer.disconnect(); clearTimeout(releaseTimer); clearTimeout(orientationTimer);
      window.removeEventListener('orientationchange', rotate); window.removeEventListener('resize', resize); window.removeEventListener('focus', focus);
      window.visualViewport?.removeEventListener('resize', updateScale);
      document.querySelectorAll<HTMLMetaElement>('meta[name=viewport]').forEach(meta => { meta.content = original; });
      document.cookie = `${MOBILE_VIEWPORT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
      delete root.dataset.mobileDesktop; root.style.removeProperty('--mobile-desktop-height'); root.style.removeProperty('--mobile-desktop-width');
      window.dispatchEvent(new Event(MOBILE_DESKTOP_EVENT));
    };
  }, [mobile, desktop, pathname, width]);
  const fullscreen = async () => {
    try { if (!document.fullscreenElement && document.documentElement.requestFullscreen) { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); ownedFullscreen.current = true; } const orientation = screen.orientation as LockableOrientation; if (!orientation?.lock) throw Error(); await orientation.lock('landscape'); setNotice(''); }
    catch { setNotice('Dacă browserul nu permite fullscreen sau blocarea orientării, rotește telefonul manual. Poți reîncerca din butonul de ecran complet.'); }
  };
  const toggle = () => {
    const next = !desktop; setDesktop(next); setNotice('');
    try { sessionStorage.setItem('mobile-desktop', next ? '1' : '0'); } catch { /* Optional persistence. */ }
    if (next) void fullscreen();
    else { try { screen.orientation?.unlock?.(); } catch { /* Unsupported. */ } if (ownedFullscreen.current && document.fullscreenElement) void document.exitFullscreen().catch(() => {}); ownedFullscreen.current = false; }
  };
  if (!mobile || pathname === '/login' || pathname.startsWith('/acces/')) return null;
  const controlScale = scale;
  const button = (active = false) => ({ width: 29, height: 29, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid ' + (active ? '#93c5fd' : '#dce4ef'), borderRadius: 5, background: active ? '#dbeafe' : 'white', color: '#334155' } as const);
  return createPortal(<>{touchpad && !nativePhotoMode && <VirtualTouchpad scale={controlScale} position={cursorState}/>}<FloatingMobilePanel dockable scale={controlScale} storageKey="mobile-toolbar-position" initialX={64} initialY={9999} label="bara mobilă"><div style={{ display: 'flex', gap: 2, flexWrap: 'wrap', maxWidth: 245 }}>
    <button title={desktop ? 'Mod mobil' : 'Mod desktop'} aria-label={desktop ? 'Mod mobil' : 'Mod desktop'} aria-pressed={desktop} style={button(desktop)} onClick={toggle}>{desktop ? <Smartphone size={15}/> : <Monitor size={15}/>}</button>
    <button title={nativePhotoMode?'În modul photo folosește gesturile direct pe fotografie':'Cursor / touchpad'} aria-label="Activează sau dezactivează cursorul" disabled={nativePhotoMode} aria-pressed={touchpad&&!nativePhotoMode} style={button(touchpad&&!nativePhotoMode)} onClick={() => { const next = !touchpad; setTouchpad(next); try { sessionStorage.setItem('mobile-touchpad', next ? '1' : '0'); } catch { /* Optional. */ } }}><MousePointer2 size={15}/></button>{desktop && <button title="Fullscreen și landscape" aria-label="Fullscreen și landscape" style={button()} onClick={() => void fullscreen()}><Maximize size={15}/></button>}
    <button onPointerDown={event => event.preventDefault()} onMouseDown={event => event.preventDefault()} title="Numpad" aria-label="Numpad" aria-pressed={keyboard === 'number'} style={button(keyboard === 'number')} onClick={() => setKeyboard(value => value === 'number' ? null : 'number')}><Calculator size={15}/></button>
    <button onPointerDown={event => event.preventDefault()} onMouseDown={event => event.preventDefault()} title="Tastatură" aria-label="Tastatură" aria-pressed={keyboard === 'text'} style={button(keyboard === 'text')} onClick={() => setKeyboard(value => value === 'text' ? null : 'text')}><Keyboard size={15}/></button>
    <button title="Opțiuni" aria-label="Opțiuni mobile" aria-expanded={options} style={button(options)} onClick={() => setOptions(value => !value)}><Settings size={15}/></button>
  </div>{options && <div style={{ maxWidth: 245, padding: '8px 3px 3px', fontSize: 11, lineHeight: 1.5 }}><label>Lățime desktop <select aria-label="Lățime desktop" value={width} onChange={event => { const next = Number(event.target.value); setWidth(next); try { localStorage.setItem('mobile-desktop-width', String(next)); } catch { /* Optional. */ } }} style={{ border: '1px solid #cbd5e1', borderRadius: 4, padding: 3 }}>{DESKTOP_WIDTHS.map(value => <option key={value} value={value}>{value} px</option>)}</select></label><label style={{ display: 'flex', gap: 6, marginTop: 6, alignItems: 'center' }}><input type="checkbox" aria-label="Dezactivează tastatura Android" checked={disableNativeKeyboard} onChange={event => { setDisableNativeKeyboard(event.target.checked); try { localStorage.setItem('mobile-disable-native-keyboard', event.target.checked ? '1' : '0'); } catch { /* Optional. */ } }}/><span>Dezactivează tastatura Android</span></label><p>{desktop ? `Lățime efectivă: ${actualWidth} px` : 'Lățimea se aplică doar în modul desktop.'}</p>{desktop && <button type="button" className="mt-1 underline" onClick={() => { if (allowAppNavigation()) location.reload(); }}>Aplică lățimea prin reîncărcare</button>}<p>{notice || 'Alege lățimea monitorului. Trage bara de mâner spre o margine pentru ancorare; trage spre centru pentru desprindere. Butonul din dreapta o minimizează.'}</p><p>Un deget: cursor · două: scroll · apăsare lungă: click dreapta. Dublă atingere, menține a doua atingere și glisează pentru tragere.</p><button onClick={() => window.dispatchEvent(new CustomEvent('app-recovery-request'))} style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 4 }}><HelpCircle size={13}/>Repară aplicația</button></div>}</FloatingMobilePanel>
    {keyboard && <VirtualKeyboard key={keyboard} mode={keyboard} scale={controlScale} target={focused.current} onClose={() => setKeyboard(null)}/>}
  </>, toolHost || document.body);
}
