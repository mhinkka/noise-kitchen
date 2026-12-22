// What is typed for the assistant and not sent, with the files attached to it (an Observer store): kept while the panel is folded, and added
// to from outside the field, by a suggestion, a file dropped or guidance that comes back unread. In memory only.
import { useSyncExternalStore } from 'react';
import type { Attached, Said } from '../../core/ai/attachments';

/** The text in the field, the files over it, and why a file could not be attached. */
export class DraftStore {
  #text = '';
  #files: readonly Attached[] = [];
  #problem = '';
  readonly #listeners = new Set<() => void>();

  /** The text now. */
  get text() { return this.#text; }
  /** The files attached now. */
  get files() { return this.#files; }
  /** Why a file could not be attached, for the user; '' when there is nothing to say. */
  get problem() { return this.#problem; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Sets the whole text, as typing does. */
  set(text: string) { this.#text = text; this.#tell(); }

  /** Adds a text on a line of its own after what is typed, which is never lost, and files after those attached. */
  add(text: string, files: readonly Attached[] = []) {
    if (files.length) this.addFiles(files);
    if (text) this.set(this.#text.trim() ? `${this.#text.trimEnd()}\n${text}` : text);
  }

  /** Attaches files. */
  addFiles(files: readonly Attached[]) { this.#files = [...this.#files, ...files]; this.#tell(); }

  /** Takes one file away. */
  removeFile(name: string) { this.#files = this.#files.filter(f => f.name !== name); this.#problem = ''; this.#tell(); }

  /** Says why a file could not be attached; '' takes it away. */
  setProblem(text: string) { this.#problem = text; this.#tell(); }

  /** Takes all of it to be sent, and leaves the draft empty. */
  take(): Said {
    const said = { text: this.#text, files: this.#files };
    this.#text = this.#problem = '';
    this.#files = [];
    this.#tell();
    return said;
  }

  #tell() { this.#listeners.forEach(fn => fn()); }
}

/** The app's one draft. */
export const draft = new DraftStore();

/** The draft's text, redrawn when it changes. */
export const useDraftText = () => useSyncExternalStore(draft.subscribe, () => draft.text);
/** The files attached to the draft, likewise. */
export const useDraftFiles = () => useSyncExternalStore(draft.subscribe, () => draft.files);
/** Why a file could not be attached, likewise. */
export const useDraftProblem = () => useSyncExternalStore(draft.subscribe, () => draft.problem);
