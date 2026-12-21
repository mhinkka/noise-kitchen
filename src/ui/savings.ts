// Saving in this browser as a step that can be undone and done again (the Command pattern, as ui/deletions.ts does for deleting): Undo
// puts back the one saved over, in its place in the list, or takes out the one saved new. The assistant saves this way, so that its
// saves are part of the one step of its answer (decision 52); the user's own Save buttons save as before.
import type { Deed } from './useHistory';

/** A place that saves by name and gives what takes a save back, as SavedStore does. */
export interface UndoableSaves<T> { saveUndoably(name: string, value: T): (() => boolean) | null }

/** One save. */
export class Saving<T> implements Deed {
  private constructor(private readonly into: UndoableSaves<T>, private readonly name: string, private readonly value: T, private back: (() => boolean) | null) {}

  /** Saves the thing under that name; null if the browser would not store it. */
  static of<T>(into: UndoableSaves<T>, name: string, value: T): Saving<T> | null {
    const back = into.saveUndoably(name, value);
    return back && new Saving(into, name, value, back);
  }

  undo(): boolean {
    const ok = this.back?.() ?? false;
    this.back = null;
    return ok;
  }

  redo(): boolean {
    this.back = this.into.saveUndoably(this.name, this.value);
    return !!this.back;
  }
}
