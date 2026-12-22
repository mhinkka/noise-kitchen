// What is typed for the assistant and not sent (an Observer store): kept while the panel is folded, and added to from outside the field, by a
// suggestion or by guidance that comes back unread. In memory only.
import { useSyncExternalStore } from 'react';

/** The text in the field. */
export class DraftStore {
  #text = '';
  readonly #listeners = new Set<() => void>();

  /** The text now. */
  get text() { return this.#text; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Sets the whole text, as typing does. */
  set(text: string) { this.#text = text; this.#listeners.forEach(fn => fn()); }

  /** Adds a text on a line of its own after what is typed, which is never lost. */
  add(text: string) { if (text) this.set(this.#text.trim() ? `${this.#text.trimEnd()}\n${text}` : text); }
}

/** The app's one draft. */
export const draft = new DraftStore();

/** The draft's text, redrawn when it changes. */
export const useDraftText = () => useSyncExternalStore(draft.subscribe, () => draft.text);
