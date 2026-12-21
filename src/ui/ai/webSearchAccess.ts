// Whether the key's organization lets the assistant search the web, as found out by asking (an Observer store). An organization's admin
// may turn web search off in the Claude Console; the API then refuses any request that offers it, and the loop finds that out by asking
// again without it (decision 53). What is found holds for the key in use: it is forgotten with the key, or when another is given.
import { useSyncExternalStore } from 'react';
import { aiKey } from './aiKey';

/** Whether web search was refused for the key in use. */
class WebSearchAccess {
  #refused = false;
  readonly #listeners = new Set<() => void>();

  constructor() {
    // A key given or forgotten starts afresh: another key may belong to another organization
    let status = aiKey.state.status;
    aiKey.subscribe(() => {
      const now = aiKey.state.status;
      if (now !== status && now !== 'checking') this.#set(false);
      status = now;
    });
  }

  get refused() { return this.#refused; }

  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Notes that the API refused web search for this key. */
  refuse() { this.#set(true); }

  #set(v: boolean) {
    if (v === this.#refused) return;
    this.#refused = v;
    this.#listeners.forEach(fn => fn());
  }
}

/** The one store. */
export const webSearchAccess = new WebSearchAccess();

/** Whether web search was refused for the key in use, kept up to date. */
export const useWebSearchRefused = () => useSyncExternalStore(webSearchAccess.subscribe, () => webSearchAccess.refused);
