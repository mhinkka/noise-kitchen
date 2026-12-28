// Strips of the ruler, where a press on a beat opens something, and marks on them, each at a beat of the song: tempo changes, bar lengths, keys and chords. A mark can be dragged along the song, and a
// click, a right-click, a finger held on it or Enter opens it.
import type { Song } from '../../core/song';
import { snapTo, type Grid } from '../../core/timeline';
import { pressDrag } from './pressDrag';
import type { Draft } from './songEdits';
import type { TimelineView } from './useClips';

/** One mark. text: what it shows, if there is room; fixed: it cannot be dragged. */
export interface RulerMark { beat: number; text: string; name: string; tip: string; fixed?: boolean }

/** What all strips need to place their marks and drag them. */
export interface StripView { zoom: number; grid: Grid; view: TimelineView; draft: Draft }

/** A strip that can be pressed anywhere: a click, a right-click or a finger held on it opens what is at that beat, and Enter what is at the playhead. */
export function Strip({ className, label, title, view, position, onOpen, children }: {
  className: string; label: string; title: string; view: TimelineView; position(): number; onOpen(x: number, y: number, beat: number): void; children: React.ReactNode;
}) {
  const open = (x: number, y: number, clientX: number) => onOpen(x, y, Math.max(0, view.beatAt(clientX)));
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const from = e.clientX;
    pressDrag(e, { move: () => {}, click: p => open(p.clientX, p.clientY, from), hold: (x, y) => open(x, y, from) });
  };
  return (
    <div className={className} role="group" aria-label={label} tabIndex={0} title={title} onPointerDown={down}
      onContextMenu={e => { e.preventDefault(); open(e.clientX, e.clientY, e.clientX); }}
      onKeyDown={e => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const b = e.currentTarget.getBoundingClientRect();
        onOpen(b.left + 20, b.bottom, position());
      }}>
      {children}
    </div>
  );
}

/** The narrowest a mark may be and still show its text, in pixels. */
const ROOM = 26;

/** The marks. move: the song with the mark at a beat moved to another; moved: the label of that step; onOpen: opens one, at a place on the screen. onRemove: Delete was pressed on one. */
export function RulerMarks({ marks, className, zoom, grid, view, draft, move, moved, onOpen, onRemove }: StripView & {
  marks: readonly RulerMark[]; className: string;
  move(s: Song, from: number, to: number): Song; moved: string;
  onOpen(x: number, y: number, beat: number): void; onRemove?(beat: number): void;
}) {
  const down = (e: React.PointerEvent, beat: number) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const { left, bottom } = e.currentTarget.getBoundingClientRect(), from = view.beatAt(e.clientX);
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset, sideways: true,
      click: () => onOpen(left, bottom, beat),
      hold: (x, y) => onOpen(x, y, beat),
      move: p => {
        const to = snapTo(beat + view.beatAt(p.clientX) - from, p.altKey ? 0 : grid);
        draft.preview(s => move(s, beat, to));
      },
      drop: () => draft.commit(moved),
      cancel: () => draft.preview(null),
    });
  };
  const key = (e: React.KeyboardEvent, beat: number) => {
    if (e.key === 'Enter') { const b = e.currentTarget.getBoundingClientRect(); onOpen(b.left, b.bottom, beat); }
    else if (onRemove && (e.key === 'Delete' || e.key === 'Backspace')) onRemove(beat);
    else return;
    // Not also for the strip or the timeline
    e.preventDefault();
    e.stopPropagation();
  };
  return <>
    {marks.map(({ beat, text, name, tip, fixed }, i) => {
      const width = ((marks[i + 1]?.beat ?? Infinity) - beat) * zoom;
      return (
        <button key={i} className={className} data-first={fixed || undefined} style={{ left: beat * zoom, ...(Number.isFinite(width) ? { maxWidth: Math.max(4, width) } : {}) }}
          aria-label={name} title={tip} onPointerDown={e => down(e, beat)} onKeyDown={e => key(e, beat)}
          onContextMenu={e => { e.preventDefault(); e.stopPropagation(); onOpen(e.clientX, e.clientY, beat); }}>
          {width >= ROOM && text}
        </button>
      );
    })}
  </>;
}
