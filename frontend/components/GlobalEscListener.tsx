"use client";
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function GlobalEscListener() {
  const router = useRouter();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector('[data-machine-alert-overlay]')) return;
      // Verificam daca tasta e ESC
      if (event.key === 'Escape') {
        // Ignoram daca scriem intr-un camp de text
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

        // Inchidem tastatura virtuala / scoatem focus
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
        
        // Navigam inapoi
        router.back();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router]);
  
  return null;
}
