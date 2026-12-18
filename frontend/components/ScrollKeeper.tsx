"use client";

import { useScrollRestoration } from '../hooks/useScrollRestoration'; // Ajustează calea

export default function ScrollKeeper() {
  useScrollRestoration();
  return null; // Această componentă nu randează nimic vizual
}