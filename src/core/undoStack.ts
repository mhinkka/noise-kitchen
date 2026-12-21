// The undo and redo stacks of a value edited in many small steps (the song), each step labelled with what it did.
// Pure, so the rules are tested apart from React: ui/useHistory.ts keeps one in a hook.

/** Something done outside the value that Undo takes back. undo and redo say whether they could; if not, the step stays to be tried again. */
export interface Deed { undo(): boolean; redo(): boolean }

/** One step: the value as it was before the change, or a deed; and what the change did, in the user's words. */
export type UndoStep<T> = { label: string } & ({ value: T } | { deed: Deed });

/** What undo or redo did: the step's label, and the value to show, or none when the step was a deed. */
export interface UndoMove<T> {
  label: string;
  /** The value to show now; undefined after a deed. */
  value?: T;
  /** False when a deed could not be undone or redone, and stays to be tried again. */
  done: boolean;
}

/** Most undo steps kept; the oldest are dropped beyond this. */
export const MAX_UNDO_STEPS = 200;

/**
 * The past and future steps (Memento). A snapshot step keeps the value from before its change, so many changes
 * in one gesture undo together. A snapshot equal to the current value changed nothing and is skipped. Labels
 * move with their steps: undoing "Deleted the track Bass" makes it the step that Redo does again.
 */
export class UndoStack<T> {
  private past: UndoStep<T>[] = [];
  private future: UndoStep<T>[] = [];
  /** What the last begin() cleared, for discard(). */
  private clearedFuture: UndoStep<T>[] = [];

  constructor(private readonly max = MAX_UNDO_STEPS) {}

  /** Records the value as it is before the changes that follow, with what they will do. Clears redo. */
  begin(current: T, label: string): void { this.push({ value: current, label }); }

  /** Records a deed that was just done. Clears redo. */
  record(deed: Deed, label: string): void { this.push({ deed, label }); }

  /** Forgets the last snapshot recorded by begin() and brings back the redo steps it cleared. A deed done since stays. */
  discard(): void {
    let i = this.past.length - 1;
    while (i >= 0 && 'deed' in this.past[i]) i--;
    const last = i === this.past.length - 1;
    if (i >= 0) this.past.splice(i, 1);
    if (last) this.future = this.clearedFuture;
    this.clearedFuture = [];
  }

  /** Takes back the last step that changed something. */
  undo(current: T): UndoMove<T> | undefined { return this.move(this.past, this.future, 'undo', current); }

  /** Does again the last step undone. */
  redo(current: T): UndoMove<T> | undefined { return this.move(this.future, this.past, 'redo', current); }

  /** The label of the step Undo would take back, or undefined if there is none. */
  undoLabel(current: T): string | undefined { return UndoStack.next(this.past, current)?.label; }

  /** The label of the step Redo would do again. */
  redoLabel(current: T): string | undefined { return UndoStack.next(this.future, current)?.label; }

  /** The labels of the latest steps that can be undone, newest first: what was done last. */
  recentLabels(n: number): string[] { return this.past.slice(-n).reverse().map(s => s.label); }

  /** How many steps there are to undo and to redo, counting those that may turn out to have changed nothing. */
  get counts(): { past: number; future: number } { return { past: this.past.length, future: this.future.length }; }

  private push(s: UndoStep<T>) {
    this.past.push(s);
    if (this.past.length > this.max) this.past.shift();
    this.clearedFuture = this.future;
    this.future = [];
  }

  /** The step on top of a stack that changed something. */
  private static next<T>(steps: readonly UndoStep<T>[], current: T): UndoStep<T> | undefined {
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i];
      if (!('value' in s) || s.value !== current) return s;
    }
    return undefined;
  }

  /** Moves one real step from one stack to the other, dropping snapshots identical to the current value. */
  private move(from: UndoStep<T>[], to: UndoStep<T>[], way: keyof Deed, current: T): UndoMove<T> | undefined {
    let next = from.pop();
    while (next && 'value' in next && next.value === current) next = from.pop();
    if (!next) return undefined;
    if ('deed' in next) {
      const done = next.deed[way]();
      (done ? to : from).push(next);
      return { label: next.label, done };
    }
    to.push({ value: current, label: next.label });
    return { label: next.label, value: next.value, done: true };
  }
}
