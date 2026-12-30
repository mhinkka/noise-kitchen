// Working on a clip's notes in the piano roll: which are selected, and what pressing, dragging and the keyboard
// do to them. As on the timeline, a drag is shown as a draft and counts when it is dropped.
import { useRef, useState } from 'react';
import { stampPitches, type Stamp } from '../../core/chordStamp';
import { hitLength, hitsIn, paintHit } from '../../core/drumHits';
import { duplicateNotes, fitNotes, notesIn, playedBeats, quantizeNotes, replaceNotes, resizeNotes, shiftNotes, shiftNotesInKey, type KeyOver } from '../../core/notes';
import type { RollRows } from '../../core/rollRows';
import { nearestInKey, stepsBetween } from '../../core/scales';
import { MIN_LENGTH, type Clip, type Note } from '../../core/song';
import { snapDown, snapTo, stepAt, stepEnd, type Grid } from '../../core/timeline';
import { pressDrag, type PressHandlers } from '../tracks/pressDrag';
import type { Draft, SongEdits } from '../tracks/songEdits';
import { addsToSelection, selectsByButton } from '../selectMore';
import { notesLabel } from '../../core/undoLabels';
import { keptOf, useLeft } from '../viewMemory';

/** What tells a note from the others of its clip over a reload of the page. */
const markOf = (n: Note) => `${n.pitch}@${n.start}`;
/** The notes that were selected before a reload. */
function keptNotes(clip: Clip): readonly Note[] {
  const marks = keptOf('selected-notes', clip.id);
  return Array.isArray(marks) ? clip.notes.filter(n => marks.includes(markOf(n))) : [];
}

/** The piano roll as a drag sees it. */
export interface RollView {
  /** The beat of the clip at a screen x, which may lie outside it. */
  beatAt(x: number): number;
  /** The pitch of the row at a screen y. */
  pitchAt(y: number): number;
  scroller: HTMLElement | null;
  /** The width of the keys over the scroller's left side. */
  inset: number;
}

/** A box dragged around notes to select them: beats a–b and pitches low–high. */
export interface Box { a: number; b: number; low: number; high: number }

/** How far an arrow key moves notes while nothing snaps, and how long a new note is then, in beats. */
const FREE_STEP = 0.25;
/** The velocity of a new note until one has been chosen. */
const NEW_VEL = 0.8;
/** Within this time, in ms, a double click on a note just added belongs to the click that added it. */
const JUST_ADDED = 500;

/**
 * The notes' state and handlers. clip: the clip as it is in the song; shown: with a drag's change. hear plays a note
 * for as long as the press lasts, and null ends it. scale: the key at each beat of the clip that new and moved notes are kept in, if any; Alt goes past it. drums: the rows of the
 * drum editor while it shows, where a click switches a hit on or off. stamp: what a click writes elsewhere, with the song's key at each beat for its chords. onPlace:
 * takes the clicks on empty places instead, as step input does. onMenu opens the menu at a point: of the selected notes, or for an empty place.
 */
export function useNotes({ clip, shown, edits, draft, view, grid, scale, drums, stamp, songKey, hear, onPlace, onMenu, onClose }: {
  clip: Clip; shown: Clip; edits: SongEdits; draft: Draft; view: RollView; grid: Grid; scale?: KeyOver; drums?: RollRows; stamp: Stamp; songKey?: KeyOver;
  hear(notes: readonly Pick<Note, 'pitch' | 'vel'>[]): void; onPlace?(beat: number): void; onMenu(x: number, y: number, onNote: boolean): void; onClose(): void;
}) {
  const [picked, select] = useState(() => keptNotes(clip));
  const [box, setBox] = useState<Box | null>(null);
  // Notes that are gone, as after an undo, are no longer selected, nor are the hits of a drum that has lost its row
  const selected = picked.filter(n => shown.notes.includes(n) && (!drums || drums.has(n.pitch)));
  useLeft('selected-notes', selected.length ? { of: clip.id, value: selected.map(markOf) } : null);
  /** The notes that are seen, which is what "all" means here: a drum without a row keeps its hits. */
  const seen = drums ? clip.notes.filter(n => drums.has(n.pitch)) : clip.notes;
  /** What the next note drawn is like: as the last one worked on. */
  const next = useRef<{ length: number | null; vel: number }>({ length: null, vel: NEW_VEL });
  const added = useRef(0);
  const { beatAt, pitchAt, scroller, inset } = view;
  const end = playedBeats(clip);

  // Places snap to the grid of the song, which the clip's own start may be off
  const near = (beat: number, g: Grid) => snapTo(clip.start + beat, g) - clip.start;
  const below = (beat: number, g: Grid) => snapDown(clip.start + beat, g) - clip.start;
  const after = (beat: number, g: Grid) => stepEnd(clip.start + beat, g) - clip.start;
  /** How long the step of a grid is that a beat is in. */
  const stepOf = (beat: number, g: Grid) => stepAt(clip.start + beat, g);

  /** The pitch a new note gets where a pitch is pointed at, at a beat. */
  const fit = (pitch: number, beat: number, free: boolean) => { const key = free ? undefined : scale?.(Math.max(0, beat)); return key ? nearestInKey(key, pitch) : pitch; };
  /** Notes moved by some beats, and up as far as takes one of them, `note`, up so many semitones: along the key, unless free. */
  const moved = (notes: readonly Note[], beats: number, note: Note, up: number, free: boolean) => {
    if (drums) return drums.moveUp(shiftNotes(notes, beats, 0), drums.rowOf(note.pitch) - drums.rowOf(note.pitch + up));
    const key = up && !free ? scale?.(note.start) : undefined;
    return key ? shiftNotesInKey(notes, beats, stepsBetween(key, note.pitch, nearestInKey(key, note.pitch + up)), scale!) : shiftNotes(notes, beats, up);
  };

  /** Puts changed notes in place of others, as one undo step, and selects them. */
  const put = (out: readonly Note[], into: readonly Note[], label: string, step: SongEdits['change'] = edits.change) => {
    if (!out.length && !into.length) return;
    step(s => replaceNotes(s, clip.id, out, into), label);
    select(into);
  };
  /** Shows notes in place of others until the draft is made or given up. */
  const preview = (out: readonly Note[], into: readonly Note[], pick = into) => {
    draft.preview(s => replaceNotes(s, clip.id, out, into));
    select(pick);
  };

  /** What a drag from a press does that selects the notes in a box, besides those selected before. */
  const boxDrag = (e: React.PointerEvent): Pick<PressHandlers, 'move' | 'drop' | 'cancel'> => {
    const beat0 = beatAt(e.clientX), at = pitchAt(e.clientY), prev = selected;
    return {
      move: p => {
        const b = beatAt(p.clientX), to = pitchAt(p.clientY);
        const area = { a: Math.min(beat0, b), b: Math.max(beat0, b), low: Math.min(at, to), high: Math.max(at, to) };
        setBox(area);
        const inside = notesIn(seen, area.a, area.b, area.low, area.high);
        select([...prev, ...inside.filter(n => !prev.includes(n))]);
      },
      drop: () => setBox(null),
      cancel: () => { setBox(null); select(prev); },
    };
  };

  /** A press on a note: selects it, or drags the selection; with Ctrl or ⌘ it drags copies. While Select is on, a drag from a note not selected draws a box. edge: the end that is dragged instead. */
  const noteDown = (e: React.PointerEvent, note: Note, edge?: 'start' | 'end') => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const was = selected.includes(note), add = addsToSelection(e), mouse = e.pointerType === 'mouse';
    if (mouse && !was && !add) select([note]);
    if (mouse) hear([note]);
    const beat0 = beatAt(e.clientX), pitch0 = pitchAt(e.clientY), prev = selected;
    const boxes = selectsByButton(e) && !was;
    const side = !drums && (mouse || was) ? edge : undefined; // a hit has no length to change
    let moving: readonly Note[] = [], copying = false, sounding = note.pitch;
    pressDrag(e, {
      scroller, inset,
      // A finger moves only a selected note, so that the roll can be scrolled from anywhere else
      pan: !mouse && !was && !boxes,
      hold: (x, y) => { if (!was) select([note]); onMenu(x, y, true); },
      click: () => {
        hear([]);
        if (drums && !add) { put([note], [], notesLabel('Removed', 1)); return; }
        select(!add ? [note] : was ? prev.filter(n => n !== note) : [...prev, note]);
        next.current = { length: note.length, vel: note.vel };
      },
      start: p => {
        moving = was ? prev : e.shiftKey ? [...prev, note] : [note];
        copying = !side && (p.ctrlKey || p.metaKey);
      },
      move: p => {
        const by = beatAt(p.clientX) - beat0, g = p.altKey ? 0 : grid;
        const from = side === 'end' ? note.start + note.length : note.start, beats = (g ? near(from + by, g) : from + by) - from;
        const up = side ? 0 : pitchAt(p.clientY) - pitch0;
        if (!beats && !up) { draft.preview(null); select(moving); return; }
        const changed = side ? resizeNotes(moving, side, beats, stepOf(note.start, g) || MIN_LENGTH) : moved(moving, beats, note, up, p.altKey);
        const here = changed[moving.indexOf(note)];
        if (here.pitch !== sounding) { sounding = here.pitch; hear([here]); }
        if (side) next.current.length = here.length;
        preview(copying ? [] : moving, changed);
      },
      drop: () => { hear([]); draft.commit(notesLabel(copying ? 'Copied' : side ? 'Resized' : 'Moved', moving.length)); },
      cancel: () => { hear([]); draft.preview(null); select(prev); },
      ...(boxes && { start: () => hear([]), ...boxDrag(e) }),
    });
  };

  /** A press on an empty place: a click adds a note, and a drag draws one, or with Shift, Ctrl or Select selects the notes in a box. */
  const gridDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const mouse = e.pointerType === 'mouse', beat0 = beatAt(e.clientX), at = pitchAt(e.clientY), pitch = fit(at, beat0, e.altKey), prev = selected;
    if (addsToSelection(e)) {
      pressDrag(e, { scroller, inset, hold: (x, y) => onMenu(x, y, false), click: () => { if (selectsByButton(e)) select([]); }, ...boxDrag(e) });
      return;
    }
    const start = Math.max(0, below(beat0, e.altKey ? 0 : grid));
    const inside = beat0 >= 0 && beat0 < end; // outside, the clip plays nothing
    if (drums && !onPlace) { hitDown(e, start, at, inside); return; }
    const vel = next.current.vel, pitches = stampPitches(pitch, drums ? 'off' : stamp, songKey?.(start));
    const written = (length: number): Note[] => pitches.map(p => ({ pitch: p, start, length: Math.min(length, end - start), vel }));
    if (mouse && inside && !onPlace) hear(written(0));
    pressDrag(e, {
      scroller, inset, pan: !mouse,
      hold: (x, y) => onMenu(x, y, false),
      click: () => {
        hear([]);
        if (onPlace) { select([]); onPlace(beat0); return; }
        if (!inside) { select([]); return; }
        added.current = performance.now();
        put([], written(next.current.length ?? (stepOf(start, grid) || FREE_STEP)), notesLabel('Added', pitches.length));
      },
      move: p => {
        if (!inside) return;
        const g = p.altKey ? 0 : grid, to = after(beatAt(p.clientX), g);
        const drawn = written(Math.max(stepOf(start, g) || MIN_LENGTH, to - start));
        next.current.length = drawn[0].length;
        preview([], drawn);
      },
      drop: () => { hear([]); draft.commit(notesLabel('Drew', pitches.length)); },
      cancel: () => { hear([]); draft.preview(null); select(prev); },
    });
  };

  /** A press on an empty place of the drum editor: a click switches the hit of that cell on or off, and a drag puts one into each cell it passes. */
  const hitDown = (e: React.PointerEvent, start: number, pitch: number, inside: boolean) => {
    const mouse = e.pointerType === 'mouse', prev = selected, vel = next.current.vel;
    const hit = (at: number, p: number): Note => ({ pitch: p, start: at, length: Math.min(hitLength(stepOf(at, grid)), end - at), vel });
    // A hit played off the grid may stand further on in the cell
    const there = grid ? hitsIn(clip.notes, pitch, start, stepOf(start, grid)) : [];
    let painted: readonly Note[] = [], last = beatAt(e.clientX);
    if (mouse && inside && !there.length) hear([{ pitch, vel }]);
    pressDrag(e, {
      scroller, inset, pan: !mouse,
      hold: (x, y) => onMenu(x, y, false),
      click: () => {
        hear([]);
        if (!inside) select([]);
        else if (there.length) put(there, [], notesLabel('Removed', there.length));
        else put([], [hit(start, pitch)], notesLabel('Added', 1));
      },
      move: p => {
        const now = beatAt(p.clientX), row = pitchAt(p.clientY), cells = grid || hitLength(0);
        // Every cell from where the pointer was, as it may pass several at once
        const first = below(Math.max(0, Math.min(last, now)), cells), stop = Math.max(last, now);
        if (!painted.length) painted = paintHit(clip.notes, painted, hit(start, pitch), stepOf(start, cells), end);
        for (let at = first; at <= Math.min(stop, end); at = after(at, cells)) if (at >= 0) painted = paintHit(clip.notes, painted, hit(at, row), stepOf(at, cells), end);
        last = now;
        hear([]);
        if (painted.length) preview([], painted);
      },
      drop: () => { hear([]); draft.commit(notesLabel('Drew', painted.length)); },
      cancel: () => { hear([]); draft.preview(null); select(prev); },
    });
  };

  /** A double click on a note removes it, unless its clicks select. In the drum editor one click does. */
  const noteDouble = (e: React.MouseEvent, note: Note) => { if (!drums && !addsToSelection(e) && performance.now() - added.current > JUST_ADDED) put([note], [], notesLabel('Removed', 1)); };

  const remove = () => put(selected, [], notesLabel('Removed', selected.length));
  const duplicate = () => put([], duplicateNotes(selected, stepOf(Math.min(...selected.map(n => n.start)), grid)), notesLabel('Duplicated', selected.length));
  /** Moves the starts of the selected notes, or of all, to the grid. */
  const quantize = () => {
    const from = selected.length ? selected : seen, to = quantizeNotes(from, grid, clip.start);
    if (to.some((n, i) => n !== from[i])) put(from, to, notesLabel('Quantized', from.length));
  };
  /** Moves the selected notes, or all, to the nearest pitches of the key where each is. */
  const toKey = (key: KeyOver) => {
    const from = selected.length ? selected : seen, to = fitNotes(from, key);
    if (to.some((n, i) => n !== from[i])) put(from, to, notesLabel('Moved into the key', from.length));
  };
  const selectAll = () => select(seen);

  /** Selects the note after (1) or before (−1) the selected ones in time. */
  const step = (dir: 1 | -1) => {
    const order = [...seen].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    const at = selected.map(n => order.indexOf(n));
    const from = !at.length ? (dir > 0 ? -1 : order.length) : dir > 0 ? Math.max(...at) : Math.min(...at);
    const to = order[Math.min(order.length - 1, Math.max(0, from + dir))];
    if (to) select([to]);
  };

  /** The keys the roll takes while it has the focus. Returns whether it took this one. */
  const key = (e: React.KeyboardEvent): boolean => {
    if ((e.target as HTMLElement).closest('input,select,textarea,[role=menu]')) return false;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'd' && !e.shiftKey) duplicate();
      else if (k === 'a') selectAll();
      else return false;
      return true;
    }
    if (k === 'escape') { if (selected.length) select([]); else onClose(); return true; }
    if (k === 'delete' || k === 'backspace') { remove(); return true; }
    if (k === 'q') { quantize(); return true; }
    const [beats, up] = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1] } as Record<string, [number, number]>)[k] ?? [0, 0];
    if (!beats && !up) return false;
    if (beats && (e.altKey || !selected.length)) { step(beats as 1 | -1); return true; }
    if (!selected.length) return false; // scrolls
    const at = Math.min(...selected.map(n => n.start)), by = beats * (stepOf(beats < 0 ? at - 1e-3 : at, grid) || FREE_STEP);
    const changed = beats && e.shiftKey ? resizeNotes(selected, 'end', by, Math.abs(by)) : e.shiftKey && !drums ? shiftNotes(selected, by, up * 12)
        : drums && up ? drums.moveUp(selected, up) : scale && up && !e.altKey ? shiftNotesInKey(selected, by, up, scale) : shiftNotes(selected, by, up);
    // Holding the key down is one undo step
    put(selected, changed, notesLabel(beats && e.shiftKey ? 'Resized' : 'Moved', selected.length), e.repeat ? (fn => edits.set(fn)) : edits.change);
    return true;
  };

  /** Puts notes in place of others, as one undo step; those put in are then selected. */
  const replace = (out: readonly Note[], into: readonly Note[], label: string) => put(out, into, label);
  /** Keeps a velocity for the next note drawn. */
  const rememberVel = (vel: number) => { next.current.vel = vel; };
  return { seen, selected, select, box, noteDown, gridDown, noteDouble, remove, duplicate, quantize, toKey, selectAll, key, put, preview, rememberVel, replace };
}

/** What useNotes gives. */
export type NotesControls = ReturnType<typeof useNotes>;
