// Deleting what is saved in this browser, so that Undo brings it back. Menus, palettes and dialogs delete through here,
// and the app, which has the undo history, is told of each deletion and records it there.
import type { PutBack, Removable } from '../core/savings';
import type { Deed } from './useHistory';

/** One deletion, as a step that can be undone and done again (the Command pattern). */
export class Deletion implements Deed {
  private constructor(private readonly from: Removable, private called: string, private putBack: PutBack | null) {}

  /** Deletes the thing of that name; null if it could not be. */
  static of(from: Removable, name: string): Deletion | null {
    const putBack = from.takeOut(name);
    return putBack && new Deletion(from, name, putBack);
  }

  /** What it is called. Undo gives it a new name if the old one has been taken since. */
  get name() { return this.called; }

  undo(): boolean {
    const name = this.putBack ? this.putBack() : this.called;
    if (name === null) return false;
    this.called = name;
    this.putBack = null;
    return true;
  }

  redo(): boolean {
    this.putBack = this.from.takeOut(this.called);
    return true; // one that is gone already, deleted in another tab, needs nothing more
  }
}

let told: ((d: Deletion) => void) | null = null;

/** Calls cb with each deletion, for recording it. Returns a function that stops. */
export function onDeletion(cb: (d: Deletion) => void) {
  told = cb;
  return () => { if (told === cb) told = null; };
}

/** Deletes the thing of that name, as a step Undo takes back; false if the browser would not change its stored data. */
export function deleteSaved(from: Removable, name: string): boolean {
  const d = Deletion.of(from, name);
  if (d) told?.(d);
  return !!d;
}
