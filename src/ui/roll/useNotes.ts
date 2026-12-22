// Working on a clip's notes in the piano roll: which are selected, and what pressing, dragging and the keyboard
// do to them. As on the timeline, a drag is shown as a draft and counts when it is dropped.
import { useRef, useState } from 'react';
import { duplicateNotes, fitNotes, notesIn, playedBeats, quantizeNotes, replaceNotes, resizeNotes, shiftNotes, shiftNotesInKey } from '../../core/notes';
import { MAX_PITCH, nearestInKey, stepsBetween, type SongKey } from '../../core/scales';
import { MIN_LENGTH, type Clip, type Note } from '../../core/song';
import { snapDown, snapTo } from '../../core/timeline';
import { pressDrag } from '../tracks/pressDrag';
import type { Draft, SongEdits } from '../tracks/songEdits';
import { notesLabel } from '../../core/undoLabels';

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

/** The pitch of the row at a distance from the top, with the highest pitch on top. */
export const pitchOfRow = (y: number, rowHeight: number) => Math.min(MAX_PITCH, Math.max(0, MAX_PITCH - Math.floor(y / rowHeight)));

/**
 * The notes' state and handlers. clip: the clip as it is in the song; shown: with a drag's change. hear plays a note
 * for as long as the press lasts, and null ends it. scale: the key that new and moved notes are kept in, if any; Alt goes past it. onMenu opens the menu of the selected notes.
 */
export function useNotes({ clip, shown, edits, draft, view, grid, scale, hear, onMenu, onClose }: {
  clip: Clip; shown: Clip; edits: SongEdits; draft: Draft; view: RollView; grid: number; scale?: SongKey;
  hear(note: Pick<Note, 'pitch' | 'vel'> | null): void; onMenu(x: number, y: number): void; onClose(): void;
}) {
  const [picked, select] = useState<readonly Note[]>([]);
  const [box, setBox] = useState<Box | null>(null);
  // Notes that are gone, as after an undo, are no longer selected
  const selected = picked.filter(n => shown.notes.includes(n));
  /** What the next note drawn is like: as the last one worked on. */
  const next = useRef<{ length: number | null; vel: number }>({ length: null, vel: NEW_VEL });
  const added = useRef(0);
  const { beatAt, pitchAt, scroller, inset } = view;
  const end = playedBeats(clip);

  // Places snap to the grid of the song, which the clip's own start may be off
  const near = (beat: number, g: number) => snapTo(clip.start + beat, g) - clip.start;
  const below = (beat: number, g: number) => snapDown(clip.start + beat, g) - clip.start;

  /** The pitch a new note gets where a pitch is pointed at. */
  const fit = (pitch: number, free: boolean) => (scale && !free ? nearestInKey(scale, pitch) : pitch);
  /** Notes moved by some beats, and up as far as takes one of them, `note`, up so many semitones: along the key, unless free. */
  const moved = (notes: readonly Note[], beats: number, note: Note, up: number, free: boolean) =>
    (scale && up && !free ? shiftNotesInKey(notes, beats, stepsBetween(scale, note.pitch, nearestInKey(scale, note.pitch + up)), scale) : shiftNotes(notes, beats, up));

  /** Puts changed notes in place of others, as one undo step, and selects them. */
  const put = (out: readonly Note[], into: readonly Note[], label: string, step: SongEdits['change'] = edits.change) => {
    if (!out.length && !into.length) return;
    step(s => replaceNotes(s, clip.id, out, into), label);
    select(into);
  };
  const preview = (out: readonly Note[], into: readonly Note[]) => {
    draft.preview(s => replaceNotes(s, clip.id, out, into));
    select(into);
  };

  /** A press on a note: selects it, or drags the selection; with Ctrl or ⌘ it drags copies. edge: the end that is dragged instead. */
  const noteDown = (e: React.PointerEvent, note: Note, edge?: 'start' | 'end') => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const was = selected.includes(note), add = e.shiftKey || e.ctrlKey || e.metaKey, mouse = e.pointerType === 'mouse';
    if (mouse && !was && !add) select([note]);
    if (mouse) hear(note);
    const beat0 = beatAt(e.clientX), pitch0 = pitchAt(e.clientY), prev = selected;
    const side = mouse || was ? edge : undefined;
    let moving: readonly Note[] = [], copying = false, sounding = note.pitch;
    pressDrag(e, {
      scroller, inset,
      // A finger moves only a selected note, so that the roll can be scrolled from anywhere else
      pan: !mouse && !was,
      hold: (x, y) => { if (!was) select([note]); onMenu(x, y); },
      click: () => {
        hear(null);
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
        const changed = side ? resizeNotes(moving, side, beats, g || MIN_LENGTH) : moved(moving, beats, note, up, p.altKey);
        const here = changed[moving.indexOf(note)];
        if (here.pitch !== sounding) { sounding = here.pitch; hear(here); }
        if (side) next.current.length = here.length;
        preview(copying ? [] : moving, changed);
      },
      drop: () => { hear(null); draft.commit(notesLabel(copying ? 'Copied' : side ? 'Resized' : 'Moved', moving.length)); },
      cancel: () => { hear(null); draft.preview(null); select(prev); },
    });
  };

  /** A press on an empty place: a click adds a note, and a drag draws one, or with Shift or Ctrl selects the notes in a box. */
  const gridDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const mouse = e.pointerType === 'mouse', beat0 = beatAt(e.clientX), at = pitchAt(e.clientY), pitch = fit(at, e.altKey), prev = selected;
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      pressDrag(e, {
        scroller, inset,
        move: p => {
          const b = beatAt(p.clientX), to = pitchAt(p.clientY);
          const area = { a: Math.min(beat0, b), b: Math.max(beat0, b), low: Math.min(at, to), high: Math.max(at, to) };
          setBox(area);
          const inside = notesIn(clip.notes, area.a, area.b, area.low, area.high);
          select([...prev, ...inside.filter(n => !prev.includes(n))]);
        },
        drop: () => setBox(null),
        cancel: () => { setBox(null); select(prev); },
      });
      return;
    }
    const start = Math.max(0, below(beat0, e.altKey ? 0 : grid));
    const inside = beat0 >= 0 && beat0 < end; // outside, the clip plays nothing
    const note = (length: number): Note => ({ pitch, start, length: Math.min(length, end - start), vel: next.current.vel });
    if (mouse && inside) hear({ pitch, vel: next.current.vel });
    pressDrag(e, {
      scroller, inset, pan: !mouse,
      hold: (x, y) => onMenu(x, y),
      click: () => {
        hear(null);
        if (!inside) { select([]); return; }
        added.current = performance.now();
        put([], [note(next.current.length ?? (grid || FREE_STEP))], notesLabel('Added', 1));
      },
      move: p => {
        if (!inside) return;
        const g = p.altKey ? 0 : grid, to = g ? below(beatAt(p.clientX), g) + g : beatAt(p.clientX);
        const drawn = note(Math.max(g || MIN_LENGTH, to - start));
        next.current.length = drawn.length;
        preview([], [drawn]);
      },
      drop: () => { hear(null); draft.commit(notesLabel('Drew', 1)); },
      cancel: () => { hear(null); draft.preview(null); select(prev); },
    });
  };

  /** A double click on a note removes it. */
  const noteDouble = (note: Note) => { if (performance.now() - added.current > JUST_ADDED) put([note], [], notesLabel('Removed', 1)); };

  const remove = () => put(selected, [], notesLabel('Removed', selected.length));
  const duplicate = () => put([], duplicateNotes(selected, grid), notesLabel('Duplicated', selected.length));
  /** Moves the starts of the selected notes, or of all, to the grid. */
  const quantize = () => {
    const from = selected.length ? selected : clip.notes, to = quantizeNotes(from, grid, clip.start);
    if (to.some((n, i) => n !== from[i])) put(from, to, notesLabel('Quantized', from.length));
  };
  /** Moves the selected notes, or all, to the nearest pitches of the key. */
  const toKey = (key: SongKey) => {
    const from = selected.length ? selected : clip.notes, to = fitNotes(from, key);
    if (to.some((n, i) => n !== from[i])) put(from, to, notesLabel('Moved into the key', from.length));
  };
  const selectAll = () => select(clip.notes);

  /** Selects the note after (1) or before (−1) the selected ones in time. */
  const step = (dir: 1 | -1) => {
    const order = [...clip.notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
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
    const by = beats * (grid || FREE_STEP);
    const changed = beats && e.shiftKey ? resizeNotes(selected, 'end', by, grid || FREE_STEP) : e.shiftKey ? shiftNotes(selected, by, up * 12)
        : scale && up && !e.altKey ? shiftNotesInKey(selected, by, up, scale) : shiftNotes(selected, by, up);
    // Holding the key down is one undo step
    put(selected, changed, notesLabel(beats && e.shiftKey ? 'Resized' : 'Moved', selected.length), e.repeat ? (fn => edits.set(fn)) : edits.change);
    return true;
  };

  /** Keeps a velocity for the next note drawn. */
  const rememberVel = (vel: number) => { next.current.vel = vel; };
  return { selected, select, box, noteDown, gridDown, noteDouble, remove, duplicate, quantize, toKey, selectAll, key, rememberVel };
}
