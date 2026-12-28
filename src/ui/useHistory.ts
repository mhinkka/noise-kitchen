// Undo and redo for a value edited in many small steps (the song), and for deeds outside it that share its Undo.
// The rules are core/undoStack.ts; this hook keeps one with the value, for React.
import { useCallback, useMemo, useState } from 'react';
import { UndoStack, type Deed, type UndoSteps } from '../core/undoStack';
import { useLatest } from './hooks';

export type { Deed } from '../core/undoStack';

/** The history controls returned by useHistory. Every step carries a label saying what it did, in the user's words. */
export interface History<T> {
  /** The current value. */
  value: T;
  /** Changes the value without recording a step: use after begin() for a gesture made of many changes. */
  set(next: T | ((v: T) => T)): void;
  /** Records the current value as an undo step, before the changes that follow, which the label tells. Clears redo. */
  begin(label: string): void;
  /** Records an undo step and applies one change, which the label tells. */
  change(fn: (v: T) => T, label: string): void;
  /** Records a deed that was just done. Clears redo. */
  record(deed: Deed, label: string): void;
  /** Forgets the last step recorded by begin() and brings back the redo steps it cleared. */
  discard(): void;
  /** Goes back one step. Returns the value it brought back, or undefined if there was none or the step was a deed. */
  undo(): T | undefined;
  /** Goes forward one undone step, and returns the value likewise. */
  redo(): T | undefined;
  /** Goes several steps at once: back by a number below 0, ahead by one above. */
  jump(by: number): void;
  /** The labels of all steps to undo and to redo, the nearest first. */
  steps(): UndoSteps;
  canUndo: boolean;
  canRedo: boolean;
  /** What Undo would take back, or undefined if nothing. */
  undoLabel?: string;
  /** What Redo would do again. */
  redoLabel?: string;
  /** The labels of the latest n steps that can be undone, newest first: what was done last. */
  recent(n: number): string[];
  /**
   * Opens a transaction (Composite): every change and deed from now until commit() is one step, and Undo and Redo wait. Does nothing if
   * one is open. See decision 51.
   */
  openTransaction(): void;
  /** Ends the transaction as one step with this label (none if it changed nothing). */
  commit(label: string): void;
  /** Whether a transaction is open. */
  transacting: boolean;
}

/**
 * Keeps a value with undo and redo stacks. Steps are snapshots, so many changes inside one
 * gesture (a knob drag, a cable move) undo together. Steps that changed nothing are skipped. given: a stack to go on with.
 */
export function useHistory<T>(initial: T, given?: UndoStack<T>): History<T> {
  const [value, setValue] = useState(initial);
  const valueRef = useLatest(value);
  // One stack for the hook's life; its steps change, the object never does
  const [stack] = useState(() => given ?? new UndoStack<T>());
  const [counts, setCounts] = useState(stack.counts);
  const [transacting, setTransacting] = useState(false);
  const recount = useCallback(() => setCounts(stack.counts), [stack]);

  const begin = useCallback((label: string) => { stack.begin(valueRef.current, label); recount(); }, [stack, valueRef, recount]);
  const record = useCallback((deed: Deed, label: string) => { stack.record(deed, label); recount(); }, [stack, recount]);
  const discard = useCallback(() => { stack.discard(); recount(); }, [stack, recount]);
  const change = useCallback((fn: (v: T) => T, label: string) => { begin(label); setValue(fn); }, [begin]);

  /** Undoes or redoes one step, and shows the value it brought back. */
  const move = useCallback((way: 'undo' | 'redo') => {
    const m = stack[way](valueRef.current);
    if (m?.value !== undefined) setValue(m.value);
    recount();
    return m?.value;
  }, [stack, valueRef, recount]);
  const undo = useCallback(() => move('undo'), [move]);
  const jump = useCallback((by: number) => {
    const next = stack.jump(valueRef.current, by);
    if (next !== undefined) setValue(next);
    recount();
  }, [stack, valueRef, recount]);
  const steps = useCallback(() => stack.steps(valueRef.current), [stack, valueRef]);
  const openTransaction = useCallback(() => { stack.openTransaction(valueRef.current); setTransacting(true); }, [stack, valueRef]);
  const commit = useCallback((label: string) => { stack.commit(valueRef.current, label); setTransacting(false); recount(); }, [stack, valueRef, recount]);
  const redo = useCallback(() => move('redo'), [move]);

  // The labels depend on the value too: a step that changed nothing is skipped
  const recent = useCallback((n: number) => stack.recentLabels(n), [stack]);
  const undoLabel = useMemo(() => (counts.past ? stack.undoLabel(value) : undefined), [stack, counts, value]);
  const redoLabel = useMemo(() => (counts.future ? stack.redoLabel(value) : undefined), [stack, counts, value]);

  return useMemo(() => ({
    value, set: setValue, begin, change, record, discard, undo, redo, jump, steps,
    canUndo: !transacting && counts.past > 0, canRedo: !transacting && counts.future > 0, undoLabel, redoLabel, recent, openTransaction, commit, transacting,
  }), [value, begin, change, record, discard, undo, redo, jump, steps, counts, undoLabel, redoLabel, recent, openTransaction, commit, transacting]);
}
