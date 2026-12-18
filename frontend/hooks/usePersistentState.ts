"use client";
import { useState, useEffect } from 'react';

// Hook care salvează starea în LocalStorage automat
export function usePersistentState<T>(key: string, initialValue: T) {
  // Inițializăm cu valoarea default
  const [state, setState] = useState<T>(initialValue);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    // Când componenta se montează în browser, citim din storage
    if (typeof window !== 'undefined') {
        const saved = localStorage.getItem(key);
        if (saved !== null) {
        try {
            setState(JSON.parse(saved));
        } catch (e) {
            console.error("Eroare la citirea din localStorage", e);
        }
        }
        setIsHydrated(true);
    }
  }, [key]);

  // Funcție wrapper care salvează și în state și în storage
  const setPersistentState = (value: T | ((val: T) => T)) => {
    try {
      const valueToStore = value instanceof Function ? value(state) : value;
      setState(valueToStore);
      if (typeof window !== 'undefined') {
          localStorage.setItem(key, JSON.stringify(valueToStore));
      }
    } catch (e) {
      console.error("Eroare la scrierea în localStorage", e);
    }
  };

  return [state, setPersistentState, isHydrated] as const;
}