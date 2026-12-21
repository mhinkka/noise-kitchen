// The Undo and Redo buttons, which say what they would take back or do again, and a message after each saying what they did.
import { useCallback } from 'react';
import { useLatest } from './hooks';
import type { History } from './useHistory';

/** Undo and redo that say for a moment what they did, by the label of the step. */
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
  return { undo, redo };
}

/** The two buttons, whose tooltips name the step they would take back or do again. */
export function UndoButtons<T>({ history, onUndo, onRedo }: { history: History<T>; onUndo(): void; onRedo(): void }) {
  const tip = (what: string, label: string | undefined, keys: string) => (label ? `${what}: ${label} (${keys})` : `${what} (${keys})`);
  return (
    <>
      <button className="icon" onClick={onUndo} disabled={!history.canUndo} aria-label={history.undoLabel ? `Undo: ${history.undoLabel}` : 'Undo'}
        data-tip={tip('Undo', history.undoLabel, 'Ctrl+Z')}>↶</button>
      <button className="icon" onClick={onRedo} disabled={!history.canRedo} aria-label={history.redoLabel ? `Redo: ${history.redoLabel}` : 'Redo'}
        data-tip={tip('Redo', history.redoLabel, 'Ctrl+Y')}>↷</button>
    </>
  );
}
