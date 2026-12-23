"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const client = () => true;
const server = () => false;

/** Match the server snapshot until React has hydrated this component. */
export function useHydrated() {
  return useSyncExternalStore(subscribe, client, server);
}
