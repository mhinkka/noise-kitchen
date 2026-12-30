// Working on the points of one knob's line in the tracks view: which are picked, and what pressing, dragging and the keyboard do to
// them. The rules are in core/linePoints.ts. A drag is a draft, as with clips (see useClips.ts).
import { useRef, useState, type RefObject } from 'react';
import { addPoint, metAt, movePoints, pointsIn, removePoints, setPoints, valueAtTravel, type Edited, type Spot } from '../../core/linePoints';
import { lineAt, type Line } from '../../core/automation';
import { snapTo, stepAt, type Grid } from '../../core/timeline';
import type { TrackLine } from '../../core/trackLines';
import { DOUBLE_TAP } from '../gestures';
import { pressDrag } from './pressDrag';
import type { Draft, SongEdits } from './songEdits';
import type { Song } from '../../core/song';
import { addsToSelection } from '../selectMore';
import type { TimelineView } from './useClips';

/** The height of a line's strip in its row, and the room above the highest and below the lowest value, in pixels. */
export const HEIGHT = 64, EDGE = 9;
/** How near a press must be to a point, with a mouse and with a finger, and to the line between points, in pixels. */
const REACH = 8, FINGER = 20, NEAR = 5;
/** How far a drag goes sideways before it moves points in time, so that one straight up leaves them on their beat, in pixels. */
const STRAIGHT = 5;
/** How far an arrow key moves points: in beats while nothing snaps, and in knob travel. */
const FREE_STEP = 0.25, UP_STEP = 0.02;

/** A box drawn over points, by two of its corners. */
interface Box { a: Spot; b: Spot }

/** How far down a strip a place in the knob's travel is. height: the strip's; room: what is left above and below, in pixels. */
export const yOf = (travel: number, height = HEIGHT, room = EDGE) => room + (1 - travel) * (height - 2 * room);

/** What the points need of the view they are in. */
export type LineView = Pick<TimelineView, 'beatAt' | 'scroller' | 'inset'>;

/** The points' state and handlers. area: the strip; put: the song with other points; onMenu: a right click or a hold; onSay: tells the value under the pointer, or null for none. */
export function useLinePoints({ area, line, zoom, height = HEIGHT, grid, view, draft, edits, put, onMenu, onSay }: {
  area: RefObject<HTMLElement>; line: TrackLine; zoom: number; height?: number; grid: Grid; view: LineView; draft: Draft; edits: SongEdits; put(s: Song, points: Line): Song;
  onMenu(x: number, y: number): void; onSay(value: number | null, e: { clientX: number; clientY: number }): void;
}) {
  const { pd, points } = line;
  const [chosen, pick] = useState<readonly number[]>([]);
  const [box, setBox] = useState<Box | null>(null);
  /** The last click, to tell a double click: when it was, and whether it made the point it was on. */
  const last = useRef({ t: 0, x: 0, made: false });
  // An undo may have taken points away
  const picked = chosen.filter(i => i < points.length);

  const spot = (e: { clientX: number; clientY: number }): Spot =>
    ({ beat: view.beatAt(e.clientX), travel: 1 - (e.clientY - area.current!.getBoundingClientRect().top - EDGE) / (height - 2 * EDGE) });
  const met = (at: Spot, touch: boolean) => metAt(points, pd, at, { zoom, height: height - 2 * EDGE }, touch ? FINGER : REACH, NEAR);
  const show = (next: Edited | null) => draft.preview(next && next.points !== points ? s => put(s, next.points) : null);
  /** What a change did to this line, for its undo step: "Moved points on the line of Cutoff". */
  const told = (what: string) => `${what} on the line of ${pd.label}`;
  const change = (next: Line, label: string, step: SongEdits['change'] = edits.change) => step(s => put(s, next), label);

  const remove = (which = picked) => {
    if (!which.length) return;
    change(removePoints(points, which), told(which.length === 1 ? 'Removed a point' : `Removed ${which.length} points`));
    pick([]);
  };
  /** Adds a point where a click was: on the line if it was on it, else at its height. */
  const add = (e: { clientX: number; clientY: number; altKey: boolean }, touch: boolean) => {
    const at = spot(e), beat = snapTo(at.beat, e.altKey ? 0 : grid), hit = met(at, touch);
    const next = addPoint(points, pd, { beat, travel: at.travel }, { before: at.beat < beat, onLine: !!hit && 'piece' in hit });
    change(next.points, told('Added a point'));
    pick(next.picked);
  };

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    area.current!.focus({ preventScroll: true });
    const from = spot(e), touch = e.pointerType !== 'mouse', more = addsToSelection(e), hit = met(from, touch);
    const drag = { scroller: view.scroller, inset: view.inset };
    const again = performance.now() - last.current.t < DOUBLE_TAP && Math.abs(e.clientX - last.current.x) < FINGER;
    const clicked = (made: boolean) => { last.current = { t: performance.now(), x: e.clientX, made }; };
    if (hit && 'point' in hit) {
      const i = hit.point, was = picked.includes(i), group = was ? picked : more ? [...picked, i] : [i];
      const toggled = was ? picked.filter(p => p !== i) : [...picked, i];
      pressDrag(e, {
        ...drag,
        hold: () => pick(toggled),
        click: () => {
          // The second click of a double click takes away a point that was there before the first
          if (again && !last.current.made && !more) { remove([i]); clicked(true); return; }
          clicked(again && last.current.made);
          pick(more ? toggled : [i]);
        },
        start: () => pick(group),
        move: p => {
          const to = spot(p), beat = points[i][0], aside = Math.abs(p.clientX - e.clientX) > STRAIGHT;
          const by = aside ? (p.altKey ? beat + to.beat - from.beat : snapTo(beat + to.beat - from.beat, grid)) - beat : 0;
          const next = movePoints(points, group, pd, by, to.travel - from.travel);
          show(next);
          pick(next.picked);
          onSay(next.points[next.picked[group.length === 1 ? 0 : group.filter(g => g < i).length]]?.[1] ?? null, p);
        },
        drop: () => { draft.commit(told(group.length === 1 ? 'Moved a point' : `Moved ${group.length} points`)); onSay(null, e); },
        cancel: () => { draft.preview(null); pick(group); onSay(null, e); },
      });
    } else if (hit && !touch) {
      pressDrag(e, {
        ...drag, upDown: true,
        click: p => { add(p, touch); clicked(true); },
        start: () => pick(hit.piece),
        move: p => {
          const next = movePoints(points, hit.piece, pd, 0, spot(p).travel - from.travel);
          show(next);
          onSay(next.points[hit.piece[0]][1], p);
        },
        drop: () => { draft.commit(told('Moved a piece')); onSay(null, e); },
        cancel: () => { draft.preview(null); onSay(null, e); },
      });
    } else {
      const kept = more ? picked : [];
      pressDrag(e, {
        ...drag, pan: touch,
        hold: onMenu,
        click: p => { add(p, touch); clicked(true); },
        move: p => {
          const b = spot(p);
          setBox({ a: from, b });
          pick([...new Set([...kept, ...pointsIn(points, pd, from, b)])]);
        },
        drop: () => setBox(null),
        cancel: () => { setBox(null); pick(kept); },
      });
    }
  };

  /** The mouse passes over: says what is under it, for the pointer's shape, and tells the value there. */
  const over = (e: React.PointerEvent) => {
    if (e.buttons || e.pointerType !== 'mouse') return;
    const at = spot(e), hit = met(at, false);
    area.current!.setAttribute('data-over', !hit ? '' : 'point' in hit ? 'point' : 'piece');
    onSay(!hit ? valueAtTravel(pd, at.travel) : 'point' in hit ? points[hit.point][1] : lineAt(points, pd, at.beat), e);
  };

  /** A right click: on a point that is not picked, it picks that one. */
  const context = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const hit = met(spot(e), false);
    if (hit && 'point' in hit && !picked.includes(hit.point)) pick([hit.point]);
    onMenu(e.clientX, e.clientY);
  };

  /** The keys a strip takes. Returns whether it took this one. */
  const key = (e: React.KeyboardEvent): boolean => {
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k !== 'a') return false;
      pick(points.map((_, i) => i));
      return true;
    }
    // Delete is taken even with nothing picked, as it would remove the selected clips
    if (k === 'delete' || k === 'backspace') { remove(); return true; }
    if (k === 'escape' && picked.length) { pick([]); return true; }
    const [beats, up] = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] } as Record<string, [number, number]>)[k] ?? [0, 0];
    if (!(beats || up) || !picked.length) return false;
    const next = movePoints(points, picked, pd, beats * (stepAt(points[Math.min(...picked)][0] - (beats < 0 ? 1e-3 : 0), grid) || FREE_STEP), up * Math.max(UP_STEP, pd.step && !pd.exp ? pd.step / (pd.max - pd.min) : 0));
    change(next.points, told(picked.length === 1 ? 'Moved a point' : `Moved ${picked.length} points`), e.repeat ? fn => edits.set(fn) : edits.change); // holding the key down is one undo step
    pick(next.picked);
    return true;
  };

  return {
    picked, box, down, over, context, key, remove, change,
    all: () => pick(points.map((_, i) => i)),
    set: (value: number) => change(setPoints(points, picked, pd, value), told(picked.length === 1 ? 'Set a point' : `Set ${picked.length} points`)),
  };
}
