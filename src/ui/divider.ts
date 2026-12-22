// Dragging a divider that sizes something, with the pointer or the keys: the one between the tracks and the instrument (splitView.tsx),
// the edge of the assistant's panel (ai/assistantPanel.tsx) and the one over its field (ai/askForm.tsx). The size follows the pointer as a draft, and is kept once, when the drag ends.
import { useRef, useState } from 'react';
import { clamp } from '../core/params';

/** How a divider sizes what it borders. */
export interface DividerWay {
  /** The way it moves: up and down, or sideways. */
  axis: 'x' | 'y';
  /** The size kept, and its least and greatest. */
  value: number; min: number; max: number;
  /** The size after moving px pixels, down or to the right, from the size a drag began with (Strategy). */
  place(from: number, px: number): number;
  /** What one press of the Down or Right arrow adds: negative where that way makes it smaller. */
  step: number;
  /** What it is called, and its tooltip. */
  label: string; tip: string;
  /** What one unit of the size is in the whole numbers it is told in: 100 for a share told in percent. */
  told?: number;
  /** Keeps a size. */
  onSet(value: number): void;
}

/** A divider: the size to show now, and what to spread on its element: its looks (.split-bar, the same for every divider), what it tells, the drag and the keys. */
export function useDivider({ axis, value, min, max, place, step, label, tip, told = 1, onSet }: DividerWay) {
  const [draft, setDraft] = useState<number | null>(null);
  const drag = useRef<{ at: number; from: number } | null>(null);
  const along = (e: React.PointerEvent) => (axis === 'x' ? e.clientX : e.clientY);
  const end = () => {
    drag.current = null;
    if (draft !== null) onSet(draft);
    setDraft(null);
  };
  return {
    now: draft ?? value,
    bar: {
      className: 'split-bar' + (axis === 'x' ? ' side' : '') + (draft !== null ? ' on' : ''),
      role: 'separator', tabIndex: 0, 'aria-orientation': axis === 'x' ? 'vertical' : 'horizontal',
      'aria-label': label, 'aria-valuemin': Math.round(min * told), 'aria-valuemax': Math.round(max * told), 'aria-valuenow': Math.round((draft ?? value) * told),
      'data-tip': tip, 'data-tip-title': 'Divider',
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { at: along(e), from: value };
      },
      onPointerMove: (e: React.PointerEvent) => {
        const d = drag.current;
        if (d && (draft !== null || along(e) !== d.at)) setDraft(place(d.from, along(e) - d.at));
      },
      onPointerUp: end, onPointerCancel: end,
      onKeyDown: (e: React.KeyboardEvent) => {
        const [back, on] = axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
        const to = { [back]: value - step, [on]: value + step, Home: min, End: max }[e.key];
        if (to === undefined) return;
        onSet(clamp(to, min, max));
        e.preventDefault();
      },
    } as const,
  };
}
