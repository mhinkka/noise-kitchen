// Undo and redo for a value edited in many small steps (the song), and for deeds outside it that share its Undo.
import { useCallback, useMemo, useRef, useState } from 'react';
import { useLatest } from './hooks';

/** Most undo steps kept; the oldest are dropped beyond this. */
const MAX_STEPS = 200;

/** Something done outside the value that Undo takes back. undo and redo say whether they could; if not, the step stays to be tried again. */
export interface Deed { undo(): boolean; redo(): boolean }

/** One step on a stack: the value as it was, or a deed. */
type Step<T> = { value: T } | { deed: Deed };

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
  /** Records a deed that was just done. Clears redo. */
  record(deed: Deed): void;
  /** Forgets the last step recorded by begin() and brings back the redo steps it cleared. */
  discard(): void;
  /** Goes back one step. Returns the value it brought back, or undefined if there was none or the step was a deed. */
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
  const past = useRef<Step<T>[]>([]);
  const future = useRef<Step<T>[]>([]);
  const clearedFutureRef = useRef<Step<T>[]>([]); // what the last begin() cleared, for discard()
  const [counts, setCounts] = useState({ past: 0, future: 0 });
  const recount = useCallback(() => setCounts({ past: past.current.length, future: future.current.length }), []);

  const push = useCallback((s: Step<T>) => {
    past.current.push(s);
    if (past.current.length > MAX_STEPS) past.current.shift();
    clearedFutureRef.current = future.current;
    future.current = [];
    recount();
  }, [recount]);
  const begin = useCallback(() => push({ value: valueRef.current }), [push, valueRef]);
  const record = useCallback((deed: Deed) => push({ deed }), [push]);

  const discard = useCallback(() => {
    // A deed done since begin() stays, and what it cleared stays cleared
    let i = past.current.length - 1;
    while (i >= 0 && 'deed' in past.current[i]) i--;
    const last = i === past.current.length - 1;
    if (i >= 0) past.current.splice(i, 1);
    if (last) future.current = clearedFutureRef.current;
    clearedFutureRef.current = [];
    recount();
  }, [recount]);

  /** Moves one real step from one stack to the other, skipping snapshots identical to the current value. */
  const step = useCallback((from: Step<T>[], to: Step<T>[], way: keyof Deed) => {
    const cur = valueRef.current;
    let next = from.pop();
    while (next && 'value' in next && next.value === cur) next = from.pop();
    if (next && 'deed' in next) (next.deed[way]() ? to : from).push(next);
    else if (next) { to.push({ value: cur }); setValue(next.value); }
    recount();
    return next && 'value' in next ? next.value : undefined;
  }, [valueRef, recount]);

  const undo = useCallback(() => step(past.current, future.current, 'undo'), [step]);
  const redo = useCallback(() => step(future.current, past.current, 'redo'), [step]);
  const change = useCallback((fn: (v: T) => T) => { begin(); setValue(fn); }, [begin]);

  return useMemo(() => ({
    value, set: setValue, begin, change, record, discard, undo, redo,
    canUndo: counts.past > 0, canRedo: counts.future > 0,
  }), [value, begin, change, record, discard, undo, redo, counts]);
}
