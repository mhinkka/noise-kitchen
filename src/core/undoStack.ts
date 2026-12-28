// The undo and redo stacks of a value edited in many small steps (the song), each step labelled with what it did.
// Pure, so the rules are tested apart from React: ui/useHistory.ts keeps one in a hook.

/** Something done outside the value that Undo takes back. undo and redo say whether they could; if not, the step stays to be tried again. */
export interface Deed { undo(): boolean; redo(): boolean }

/** What a step is called, and when it was made, in ms as Date.now() gives it: missing for one stored before steps had a time. */
export interface StepName { label: string; at?: number }

/**
 * One step: the value as it was before the change, or a deed; and what the change did, in the user's words. A transaction's step
 * (Composite) holds both the value from before and the deeds done meanwhile, in the order they were done.
 */
export type UndoStep<T> = StepName & ({ value: T; deeds?: Deed[] } | { deed: Deed });

/** A step that is only the value from before its change, which can be stored; a deed cannot. */
export interface Snapshot<T> extends StepName { value: T }
/** Steps to keep, or kept: those to undo and to redo, each with the next one last. */
export interface KeptSteps<T> { past: Snapshot<T>[]; future: Snapshot<T>[] }

/** A transaction open: the value when it began and the deeds done since. */
interface Open<T> { value: T; deeds: Deed[]; at: number }

/** What undo or redo did: the step's label, and the value to show, or none when the step was a deed. */
export interface UndoMove<T> {
  label: string;
  /** The value to show now; undefined after a deed. */
  value?: T;
  /** False when a deed could not be undone or redone, and stays to be tried again. */
  done: boolean;
}

/** All steps by name: those that can be undone, the last done first, and those that can be redone, the next first. */
export interface UndoSteps { past: StepName[]; future: StepName[] }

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
  /** The transaction open, if any: while it is, every change and deed joins it. */
  private open: Open<T> | null = null;

  /** Told after every change of the steps. */
  onChange?: () => void;

  /** kept: steps to go on with, as kept() gave them; now: the clock that says when a step is made. */
  constructor(private readonly max = MAX_UNDO_STEPS, kept?: KeptSteps<T>, private readonly now = () => Date.now()) {
    if (kept) { this.past = [...kept.past]; this.future = [...kept.future]; }
  }

  /**
   * The nearest steps, at most so many each way, that can be stored: up to the first with a deed, as those beyond it cannot be reached without it. A transaction
   * still open counts as a step, so that one cut short can be undone.
   */
  kept(most: number): KeptSteps<T> {
    const near = (steps: readonly UndoStep<T>[], room: number) => {
      const out: Snapshot<T>[] = [];
      for (let i = steps.length - 1; i >= 0 && out.length < room; i--) {
        const s = steps[i];
        if ('deed' in s || s.deeds?.length) break;
        out.unshift({ ...UndoStack.nameOf(s), value: s.value });
      }
      return out;
    };
    if (!this.open) return { past: near(this.past, most), future: near(this.future, most) };
    return { past: this.open.deeds.length ? [] : [...near(this.past, most - 1), { label: 'Changes cut short', at: this.open.at, value: this.open.value }], future: [] };
  }

  /** Records the value as it is before the changes that follow, with what they will do. Clears redo. In a transaction, the changes join it. */
  begin(current: T, label: string): void { if (!this.open) this.push({ value: current, label, at: this.now() }); }

  /** Records a deed that was just done. Clears redo. In a transaction, the deed joins it. */
  record(deed: Deed, label: string): void {
    if (this.open) { this.open.deeds.push(deed); this.onChange?.(); } else this.push({ deed, label, at: this.now() });
  }

  /** Whether a transaction is open. */
  get transacting() { return this.open !== null; }

  /** Opens a transaction: what changes from now until commit() is one step. Does nothing if one is open. */
  openTransaction(current: T): void { this.open ??= { value: current, deeds: [], at: this.now() }; this.onChange?.(); }

  /** Ends the transaction as one step with this label, unless it changed nothing. Clears redo if it did. */
  commit(current: T, label: string): void {
    const t = this.open;
    this.open = null;
    if (t && (t.deeds.length || t.value !== current)) this.push({ value: t.value, deeds: t.deeds, label, at: this.now() });
    else this.onChange?.();
  }

  /** Ends the transaction by taking back its deeds, the last first, and returns the value to go back to; undefined if none was open. */
  cancel(): T | undefined {
    const t = this.open;
    this.open = null;
    if (!t) return undefined;
    for (const d of [...t.deeds].reverse()) d.undo();
    return t.value;
  }

  /** Forgets the last snapshot recorded by begin() and brings back the redo steps it cleared. A deed done since stays. */
  discard(): void {
    if (this.open) return;
    let i = this.past.length - 1;
    while (i >= 0 && 'deed' in this.past[i]) i--;
    const last = i === this.past.length - 1;
    if (i >= 0) this.past.splice(i, 1);
    if (last) this.future = this.clearedFuture;
    this.clearedFuture = [];
    this.onChange?.();
  }

  /** Takes back the last step that changed something. Nothing while a transaction is open. */
  undo(current: T): UndoMove<T> | undefined { return this.open ? undefined : this.move(this.past, this.future, 'undo', current); }

  /** Does again the last step undone. Nothing while a transaction is open. */
  redo(current: T): UndoMove<T> | undefined { return this.open ? undefined : this.move(this.future, this.past, 'redo', current); }

  /**
   * Undoes (by below 0) or redoes several steps in a row. Returns the value to show, if any step brought one. Stops at a deed that could not
   * be done, or where there are no more steps.
   */
  jump(current: T, by: number): T | undefined {
    let value: T | undefined;
    for (let n = Math.abs(by); n > 0; n--) {
      const m = by < 0 ? this.undo(value ?? current) : this.redo(value ?? current);
      if (m?.value !== undefined) value = m.value;
      if (!m?.done) break;
    }
    return value;
  }

  /** Every step that would change something, by name, as jump() counts them. */
  steps(current: T): UndoSteps { return { past: UndoStack.names(this.past, current), future: UndoStack.names(this.future, current) }; }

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
    this.onChange?.();
  }

  /** A step's name and time alone. */
  private static nameOf({ label, at }: StepName): StepName { return at === undefined ? { label } : { label, at }; }

  /** The names of a stack's steps from its top, without those that would change nothing once the ones above them are gone. */
  private static names<T>(steps: readonly UndoStep<T>[], current: T): StepName[] {
    const out: StepName[] = [];
    let value = current;
    for (const s of [...steps].reverse()) {
      if (UndoStack.idle(s, value)) continue;
      out.push(UndoStack.nameOf(s));
      if ('value' in s) value = s.value;
    }
    return out;
  }

  /** The step on top of a stack that changed something. */
  private static next<T>(steps: readonly UndoStep<T>[], current: T): UndoStep<T> | undefined {
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i];
      if (!UndoStack.idle(s, current)) return s;
    }
    return undefined;
  }

  /** Whether a step would change nothing: a snapshot, without deeds, of the value as it is. */
  private static idle<T>(s: UndoStep<T>, current: T) { return 'value' in s && s.value === current && !s.deeds?.length; }

  /** Moves one real step from one stack to the other, dropping snapshots identical to the current value. */
  private move(...of: Parameters<UndoStack<T>['moved']>): UndoMove<T> | undefined {
    const m = this.moved(...of);
    this.onChange?.();
    return m;
  }

  private moved(from: UndoStep<T>[], to: UndoStep<T>[], way: keyof Deed, current: T): UndoMove<T> | undefined {
    let next = from.pop();
    while (next && UndoStack.idle(next, current)) next = from.pop();
    if (!next) return undefined;
    if ('deed' in next) {
      const done = next.deed[way]();
      (done ? to : from).push(next);
      return { label: next.label, done };
    }
    if (next.deeds?.length && !UndoStack.runAll(next.deeds, way)) {
      from.push(next);
      return { label: next.label, done: false };
    }
    to.push({ value: current, ...UndoStack.nameOf(next), ...(next.deeds?.length ? { deeds: next.deeds } : {}) });
    return { label: next.label, value: next.value, done: true };
  }

  /**
   * Undoes a transaction's deeds, the last first, or redoes them, the first first. If one fails, those already done are put back as they
   * were, so that the step can be tried again whole.
   */
  private static runAll(deeds: readonly Deed[], way: keyof Deed): boolean {
    const order = way === 'undo' ? [...deeds].reverse() : deeds, back = way === 'undo' ? 'redo' : 'undo';
    for (let i = 0; i < order.length; i++) {
      if (order[i][way]()) continue;
      for (let j = i - 1; j >= 0; j--) order[j][back]();
      return false;
    }
    return true;
  }
}
