// The list of all undo steps, opened by holding Undo or Redo: choosing one goes straight to the song as it was after that step. The newest is
// at the top; those above the marked one were undone, and can be done again.
import { useEffect, useRef } from 'react';
import { MAX_UNDO_STEPS, type UndoSteps } from '../core/undoStack';
import { focusEntry } from './menuLists';
import { ModuleMenu } from './moduleMenu';

/** The list at a point of the screen. onJump: goes some steps back (below 0) or ahead. */
export function UndoList({ x, y, steps, onJump, onClose }: { x: number; y: number; steps: UndoSteps; onJump(by: number): void; onClose(): void }) {
  const list = useRef<HTMLDivElement>(null), now = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // After the menu, which gives the keyboard to its first entry
    const t = requestAnimationFrame(() => { now.current?.focus({ preventScroll: true }); now.current?.scrollIntoView({ block: 'center' }); });
    return () => cancelAnimationFrame(t);
  }, []);
  const { past, future } = steps;
  const entries = [
    ...future.map((label, i) => ({ by: i + 1, label })).reverse(),
    ...past.map((label, i) => ({ by: -i, label })),
    { by: -past.length, label: past.length >= MAX_UNDO_STEPS ? 'Before the oldest step kept' : 'The start' },
  ];
  return (
    <ModuleMenu x={x} y={y} title="Go to the song as it was after…" items={[]} onPick={() => { /* its entries are below */ }} onClose={onClose}>
      <div className="undo-list" ref={list} onKeyDown={e => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (step && list.current) { e.preventDefault(); focusEntry(list.current, step, 'button'); }
      }}>
        {entries.map(({ by, label }) => (
          <button key={by} ref={by ? undefined : now} role="menuitemradio" aria-checked={by === 0} className={by > 0 ? 'undone' : undefined} aria-label={by > 0 ? `${label}, undone` : undefined}
            onClick={() => { onClose(); if (by) onJump(by); }}>
            <span>{label}</span>{by === 0 && <i className="modmenu-on">Now</i>}
          </button>
        ))}
      </div>
    </ModuleMenu>
  );
}
