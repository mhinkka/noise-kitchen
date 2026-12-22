// The Undo and Redo buttons, which say what they would take back or do again, and a message after each saying what they did. Held down,
// either opens the list of all steps (undoList.tsx).
import { useCallback, useState } from 'react';
import type { UndoSteps } from '../core/undoStack';
import { useLatest } from './hooks';
import { UndoList } from './undoList';
import type { History } from './useHistory';
import { useHold } from './useHold';

/** Undo, redo and jumping several steps, which say for a moment what they did, by the label of the step. */
export function useToldUndo<T>(history: History<T>, flash: (text: string) => void) {
  const latest = useLatest({ history, flash });
  // The message is shown first, so that a deed's own message (as for a deletion brought back) replaces it
  const move = useCallback((way: 'undo' | 'redo') => {
    const { history: h, flash: say } = latest.current, label = way === 'undo' ? h.undoLabel : h.redoLabel;
    if (label) say(`${way === 'undo' ? 'Undid' : 'Redid'}: ${label}`);
    return h[way]();
  }, [latest]);
  const undo = useCallback(() => move('undo'), [move]);
  const redo = useCallback(() => move('redo'), [move]);
  const jump = useCallback((by: number) => {
    if (Math.abs(by) === 1) { move(by < 0 ? 'undo' : 'redo'); return; }
    latest.current.flash(`${by < 0 ? 'Undid' : 'Redid'} ${Math.abs(by)} steps`);
    latest.current.history.jump(by);
  }, [latest, move]);
  return { undo, redo, jump };
}

/** The two buttons, whose tooltips name the step they would take back or do again. onJump: goes some steps back (below 0) or ahead. */
export function UndoButtons<T>({ history, onUndo, onRedo, onJump }: { history: History<T>; onUndo(): void; onRedo(): void; onJump(by: number): void }) {
  /** The list of steps, while it is open, and where. */
  const [list, setList] = useState<{ x: number; y: number; steps: UndoSteps } | null>(null);
  const open = (button: HTMLElement) => {
    const r = button.getBoundingClientRect();
    setList({ x: r.left, y: r.bottom + 4, steps: history.steps() });
  };
  const close = useCallback(() => setList(null), []);
  const undo = useHold(open, onUndo), redo = useHold(open, onRedo);
  const tip = (what: string, label: string | undefined, keys: string) => (list ? undefined : `${label ? `${what}: ${label}` : what} (${keys}). Hold for all steps.`);
  return (
    <>
      <button className="icon undo-btn" {...undo} disabled={!history.canUndo} aria-haspopup="menu" aria-label={history.undoLabel ? `Undo: ${history.undoLabel}` : 'Undo'}
        data-tip={tip('Undo', history.undoLabel, 'Ctrl+Z')}>↶</button>
      <button className="icon undo-btn" {...redo} disabled={!history.canRedo} aria-haspopup="menu" aria-label={history.redoLabel ? `Redo: ${history.redoLabel}` : 'Redo'}
        data-tip={tip('Redo', history.redoLabel, 'Ctrl+Y')}>↷</button>
      {list && <UndoList {...list} onJump={onJump} onClose={close} />}
    </>
  );
}
