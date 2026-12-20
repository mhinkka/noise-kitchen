// Tells the panels that stay on screen when what is saved in this browser has changed: instruments, categories,
// sub-patches, libraries and favourites. Menus need none of this, as they read everything afresh when opened.
import { useSyncExternalStore } from 'react';

let version = 0;
const listeners = new Set<() => void>();

/** To be called by a store after it has written something. */
export function savedChanged() {
  version++;
  listeners.forEach(cb => cb());
}

/** Calls cb after every change, in this tab or another one. Returns a function that stops listening. */
export function subscribeSaved(cb: () => void) {
  if (!listeners.size) globalThis.addEventListener?.('storage', savedChanged);
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
    if (!listeners.size) globalThis.removeEventListener?.('storage', savedChanged);
  };
}

/** A number that changes with every change, re-rendering the component: for reading saved things again only then. */
export const useSavedVersion = () => useSyncExternalStore(subscribeSaved, () => version);
