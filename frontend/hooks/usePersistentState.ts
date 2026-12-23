"use client";
import { useState } from 'react';
import { useHydrated } from './useHydrated';

function readValue<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? fallback : JSON.parse(saved);
  } catch {
    return fallback;
  }
}

export function usePersistentState<T>(key: string, initialValue: T) {
  const hydrated = useHydrated();
  const [entry, setEntry] = useState(() => ({ key, value: readValue(key, initialValue) }));
  if (entry.key !== key) setEntry({ key, value: readValue(key, initialValue) });
  const state = hydrated && entry.key === key ? entry.value : initialValue;

  const setPersistentState = (value: T | ((previous: T) => T)) => {
    const next = typeof value === 'function' ? (value as (previous: T) => T)(state) : value;
    setEntry({ key, value: next });
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch (error) {
      console.error('Nu s-a putut salva preferința', error);
    }
  };
  return [state, setPersistentState, hydrated] as const;
}
