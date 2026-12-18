"use client";

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export const useScrollRestoration = () => {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Ref-uri pentru a păstra starea internă fără re-randări
  const state = useRef({
    isRestoring: false,
    key: '',
    cleanupListener: (() => {}) as (() => void) | null,
    activeTarget: null as HTMLElement | Window | null
  });

  useEffect(() => {
    // Configurare cheie
    const key = `scrollPos:${pathname}`;
    state.current.key = key;

    // Dezactivare scroll nativ
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }

    // --- LOGICĂ SCROLL ---

    const saveScroll = (e: Event) => {
      // Nu salvăm cât timp încercăm să restaurăm (evităm suprascrierea cu 0)
      if (state.current.isRestoring) return;

      const target = e.target as HTMLElement | Document;
      let currentY = 0;

      if (target instanceof Document) {
        currentY = window.scrollY;
      } else if (target instanceof HTMLElement) {
        currentY = target.scrollTop;
      }

      sessionStorage.setItem(state.current.key, currentY.toString());
    };

    const attachLogic = (target: HTMLElement | Window) => {
      // Evităm atașarea dublă
      if (state.current.activeTarget === target) return;
      
      // Curățăm vechiul listener dacă există (ex: dacă trecem de la Window la Div)
      if (state.current.cleanupListener) state.current.cleanupListener();

      console.log("🔗 [Scroll] Attached to:", target instanceof Window ? "WINDOW" : "CONTAINER (app-scroll-container)");
      state.current.activeTarget = target;

      // Citim ținta
      const savedStr = sessionStorage.getItem(state.current.key);
      const targetY = savedStr ? parseInt(savedStr, 10) : 0;

      // Adăugăm listener de salvare
      target.addEventListener('scroll', saveScroll, { passive: true });

      // Start Restaurare
      let intervalId: NodeJS.Timeout;
      let timeoutId: NodeJS.Timeout;

      if (targetY > 0) {
        state.current.isRestoring = true;
        
        // Polling rapid (50ms) pentru a prinde momentul când datele se încarcă
        intervalId = setInterval(() => {
          let currentHeight = 0;
          let currentScroll = 0;

          if (target instanceof Window) {
            currentHeight = document.documentElement.scrollHeight;
            currentScroll = window.scrollY;
          } else {
            currentHeight = (target as HTMLElement).scrollHeight;
            currentScroll = (target as HTMLElement).scrollTop;
          }

          // Dacă containerul a crescut suficient
          if (currentHeight >= targetY) {
            if (target instanceof Window) {
              window.scrollTo(0, targetY);
            } else {
              (target as HTMLElement).scrollTop = targetY;
            }

            // Verificare succes
            const newScroll = target instanceof Window ? window.scrollY : (target as HTMLElement).scrollTop;
            if (Math.abs(newScroll - targetY) < 50) {
              console.log("✅ [Scroll] Success! Restored to:", targetY);
              state.current.isRestoring = false;
              clearInterval(intervalId);
              clearTimeout(timeoutId);
            }
          }
        }, 50);

        // Timeout 5 secunde
        timeoutId = setTimeout(() => {
          if (state.current.isRestoring) {
            console.warn("⚠️ [Scroll] Timeout. Stopping restore.");
            state.current.isRestoring = false;
            clearInterval(intervalId);
          }
        }, 5000);

      } else {
        state.current.isRestoring = false;
      }

      // Salvăm funcția de cleanup pentru acest target specific
      state.current.cleanupListener = () => {
        target.removeEventListener('scroll', saveScroll);
        clearInterval(intervalId);
        clearTimeout(timeoutId);
      };
    };

    // --- LOGICĂ DETECTIE (THE HUNTER) ---
    
    // 1. Încercăm imediat
    const el = document.getElementById('app-scroll-container');
    if (el) {
      attachLogic(el);
    } else {
      // Fallback la window temporar
      attachLogic(window);
    }

    // 2. Monitorizăm DOM-ul pentru apariția containerului real
    const observer = new MutationObserver(() => {
      const container = document.getElementById('app-scroll-container');
      // Dacă a apărut containerul și noi suntem încă pe Window (sau null), facem schimbul
      if (container && state.current.activeTarget !== container) {
        console.log("👀 [Scroll] Found container! Switching target.");
        attachLogic(container);
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    // Cleanup final la unmount-ul paginii
    return () => {
      observer.disconnect();
      if (state.current.cleanupListener) state.current.cleanupListener();
    };

  }, [pathname, searchParams]);
};