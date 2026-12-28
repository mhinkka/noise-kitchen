// The list of all undo steps, opened by holding Undo or Redo: choosing one goes straight to the song as it was after that step. The newest is
// at the top; those above the marked one were undone, and can be done again. Each tells how long ago it was made.
import { useEffect, useRef, useState } from 'react';
import { timeAgo } from '../core/timeAgo';
import { MAX_UNDO_STEPS, type StepName, type UndoSteps } from '../core/undoStack';
import { focusEntry } from './menuLists';
import { ModuleMenu } from './moduleMenu';

/** How often the times are told anew while the list is open, in ms. */
const RETELL_MS = 5000;

/** The time now, kept current. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), RETELL_MS); return () => clearInterval(t); }, []);
  return now;
}

/** The list at a point of the screen. onJump: goes some steps back (below 0) or ahead. */
export function UndoList({ x, y, steps, onJump, onClose }: { x: number; y: number; steps: UndoSteps; onJump(by: number): void; onClose(): void }) {
  const list = useRef<HTMLDivElement>(null), here = useRef<HTMLButtonElement>(null), now = useNow();
  useEffect(() => {
    // After the menu, which gives the keyboard to its first entry
    const t = requestAnimationFrame(() => { here.current?.focus({ preventScroll: true }); here.current?.scrollIntoView({ block: 'center' }); });
    return () => cancelAnimationFrame(t);
  }, []);
  const { past, future } = steps;
  const entries: (StepName & { by: number })[] = [
    ...future.map((s, i) => ({ ...s, by: i + 1 })).reverse(),
    ...past.map((s, i) => ({ ...s, by: -i })),
    { by: -past.length, label: past.length >= MAX_UNDO_STEPS ? 'Before the oldest step kept' : 'The start' },
  ];
  return (
    <ModuleMenu x={x} y={y} title="Go to the song as it was after…" items={[]} onPick={() => { /* its entries are below */ }} onClose={onClose}>
      <div className="undo-list" ref={list} onKeyDown={e => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (step && list.current) { e.preventDefault(); focusEntry(list.current, step, 'button'); }
      }}>
        {entries.map(({ by, label, at }) => (
          <button key={by} ref={by ? undefined : here} role="menuitemradio" aria-checked={by === 0} className={by > 0 ? 'undone' : undefined} aria-label={by > 0 ? `${label}, undone${at === undefined ? '' : `, ${timeAgo(at, now)}`}` : undefined}
            onClick={() => { onClose(); if (by) onJump(by); }}>
            <span>{label}</span>{by === 0 && <i className="modmenu-on">Now</i>}
            {at !== undefined && <time className="undo-ago" dateTime={new Date(at).toISOString()} data-tip={new Date(at).toLocaleString()}>{timeAgo(at, now)}</time>}
          </button>
        ))}
      </div>
    </ModuleMenu>
  );
}
