// Undo and redo for a value edited in many small steps (the patch).
import { useCallback, useMemo, useRef, useState } from 'react';
import { useLatest } from './hooks';

/** Most undo steps kept; the oldest are dropped beyond this. */
const MAX_STEPS = 200;

/** The history controls returned by useHistory. */
export interface History<T> {
  /** The current value. */
  value: T;
  /** Changes the value without recording a step: use after begin() for a gesture made of many changes. */
  set(next: T | ((v: T) => T)): void;
  /** Records the current value as an undo step, before the changes that follow. Clears redo. */
  begin(): void;
  /** Records an undo step and applies one change. */
  change(fn: (v: T) => T): void;
  /** Forgets the last step recorded by begin() and brings back the redo steps it cleared. */
  discard(): void;
  /** Goes back one step. Returns the value it brought back, or undefined if there was none. */
  undo(): T | undefined;
  /** Goes forward one undone step, and returns the value likewise. */
  redo(): T | undefined;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * Keeps a value with undo and redo stacks. Steps are snapshots, so many changes inside one
 * gesture (a knob drag, a cable move) undo together. Steps that changed nothing are skipped.
 */
export function useHistory<T>(initial: T): History<T> {
  const [value, setValue] = useState(initial);
  const valueRef = useLatest(value);
  const past = useRef<T[]>([]);
  const future = useRef<T[]>([]);
  const clearedFutureRef = useRef<T[]>([]); // what the last begin() cleared, for discard()
  const [counts, setCounts] = useState({ past: 0, future: 0 });
  const recount = useCallback(() => setCounts({ past: past.current.length, future: future.current.length }), []);

  const begin = useCallback(() => {
    past.current.push(valueRef.current);
    if (past.current.length > MAX_STEPS) past.current.shift();
    clearedFutureRef.current = future.current;
    future.current = [];
    recount();
  }, [valueRef, recount]);

  const discard = useCallback(() => {
    past.current.pop();
    future.current = clearedFutureRef.current;
    clearedFutureRef.current = [];
    recount();
  }, [recount]);

  /** Moves one real step from one stack to the other, skipping snapshots identical to the current value. */
  const step = useCallback((from: T[], to: T[]) => {
    const cur = valueRef.current;
    let next = from.pop();
    while (next === cur) next = from.pop();
    if (next !== undefined) { to.push(cur); setValue(next); }
    recount();
    return next;
  }, [valueRef, recount]);

  const undo = useCallback(() => step(past.current, future.current), [step]);
  const redo = useCallback(() => step(future.current, past.current), [step]);
  const change = useCallback((fn: (v: T) => T) => { begin(); setValue(fn); }, [begin]);

  return useMemo(() => ({
    value, set: setValue, begin, change, discard, undo, redo,
    canUndo: counts.past > 0, canRedo: counts.future > 0,
  }), [value, begin, change, discard, undo, redo, counts]);
}
