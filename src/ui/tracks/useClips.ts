// Working on the timeline's clips: which are selected, and what pressing, dragging and the keyboard do to them.
// A drag is shown as a draft (see useDraft) and counts when it is dropped.
import { useState } from 'react';
import { makeClip, MIN_LENGTH, putClip, removeClips, repeatClip, songEnd, type Clip, type Song } from '../../core/song';
import { copyClips, duplicateClips, placedClips, resizeClip, shiftClips, snapDown, snapTo, type PlacedClip } from '../../core/timeline';
import { pressDrag } from './pressDrag';
import type { Draft, SongEdits } from './songEdits';

/** The timeline as a drag sees it. */
export interface TimelineView {
  /** The beat at a screen x. It may be before the start of the song. */
  beatAt(x: number): number;
  /** The place in the list of the track at a screen y, or the nearest one. */
  rowAt(y: number): number;
  /** What scrolls, and the width of the track headers over its left side. */
  scroller: HTMLElement | null;
  inset: number;
  /** Puts the keyboard on a clip once it is drawn, or on the timeline for null. */
  focus(clipId: string | null): void;
}

/** How far an arrow key moves a clip while nothing snaps, in beats. */
const FREE_STEP = 0.25;

const putAll = (s: Song, placed: readonly PlacedClip[]) => placed.reduce((x, p) => putClip(x, p.trackId, p.clip), s);

/** The clips' state and handlers. grid: what they snap to, in beats, or 0. onClick: a clip was
 * chosen by a click; onOpen: its notes are to be edited. onMenu opens the menu of a clip or an empty place. */
export function useClips({ song, edits, draft, view, grid, onShow, onClick, onOpen, onMenu }: {
  song: Song; edits: SongEdits; draft: Draft; view: TimelineView; grid: number;
  onShow(trackId: string): void; onClick(clipId: string): void; onOpen(clipId: string): void; onMenu(x: number, y: number, at: { clipId: string } | { trackId: string; beat: number }): void;
}) {
  const [picked, select] = useState<readonly string[]>([]);
  const trackIds = song.tracks.map(t => t.id);
  // Clips that are gone, as after an undo, are no longer selected
  const selected = placedClips(song, picked).map(p => p.clip.id);
  const { beatAt, rowAt, scroller, inset, focus } = view;

  /** Adds clips, or puts changed ones in place, as one undo step, and selects them. */
  const put = (placed: readonly PlacedClip[], step: (fn: (s: Song) => Song) => void = edits.change) => {
    if (!placed.length) return;
    step(s => putAll(s, placed));
    select(placed.map(p => p.clip.id));
    focus(placed[0].clip.id);
  };

  /** A press on a clip: selects it, or drags the selection; with Ctrl or ⌘ it drags copies. */
  const clipDown = (e: React.PointerEvent, trackId: string, clip: Clip) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const was = selected.includes(clip.id), add = e.shiftKey || e.ctrlKey || e.metaKey, mouse = e.pointerType === 'mouse';
    if (mouse && !was && !add) select([clip.id]);
    const beat0 = beatAt(e.clientX), row0 = rowAt(e.clientY);
    let moving: PlacedClip[] = [];
    pressDrag(e, {
      scroller, inset,
      // A finger moves only a selected clip, so that the timeline can be scrolled from anywhere else
      pan: !mouse && !was,
      hold: (x, y) => { if (!was) select([clip.id]); onMenu(x, y, { clipId: clip.id }); },
      click: () => {
        select(!add ? [clip.id] : was ? selected.filter(id => id !== clip.id) : [...selected, clip.id]);
        onShow(trackId);
        onClick(clip.id);
      },
      start: p => {
        const placed = placedClips(song, was ? selected : e.shiftKey ? [...selected, clip.id] : [clip.id]);
        moving = p.ctrlKey || p.metaKey ? copyClips(placed) : placed;
        select(moving.map(m => m.clip.id));
      },
      move: p => {
        const to = clip.start + beatAt(p.clientX) - beat0;
        const beats = (p.altKey ? Math.max(0, to) : snapTo(to, grid)) - clip.start, rows = rowAt(p.clientY) - row0;
        const next = shiftClips(moving, beats, rows, trackIds);
        draft.preview(beats || rows ? s => putAll(s, next) : null);
      },
      drop: () => { draft.commit(); focus(moving[0].clip.id); },
      cancel: () => { draft.preview(null); select(selected); },
    });
  };

  /** A press on the start or end of a clip: drags that end. */
  const edgeDown = (e: React.PointerEvent, trackId: string, clip: Clip, edge: 'start' | 'end') => {
    if (e.button !== 0 || !e.isPrimary) return;
    if (e.pointerType !== 'mouse' && !selected.includes(clip.id)) return; // a press on the clip itself
    e.stopPropagation();
    select([clip.id]);
    const from = edge === 'start' ? clip.start : clip.start + clip.length, beat0 = beatAt(e.clientX);
    const min = Math.min(grid || MIN_LENGTH, clip.length);
    pressDrag(e, {
      scroller, inset,
      click: () => onShow(trackId),
      move: p => {
        const to = from + beatAt(p.clientX) - beat0;
        const next = resizeClip(clip, edge, p.altKey ? to : snapTo(to, grid), p.altKey ? MIN_LENGTH : min);
        draft.preview(next.length !== clip.length ? s => putClip(s, trackId, next) : null);
      },
      drop: () => { draft.commit(); focus(clip.id); },
      cancel: () => draft.preview(null),
    });
  };

  /** A press on an empty place: a mouse drag draws a clip there; a click leaves nothing selected. */
  const laneDown = (e: React.PointerEvent, trackId: string) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const beat0 = Math.max(0, beatAt(e.clientX));
    const clip = makeClip(0, 1);
    pressDrag(e, {
      scroller, inset, pan: e.pointerType !== 'mouse',
      hold: (x, y) => onMenu(x, y, { trackId, beat: beat0 }),
      click: () => { select([]); onShow(trackId); },
      start: () => select([clip.id]),
      move: p => {
        const g = p.altKey ? 0 : grid, a = snapDown(beat0, g), b = snapDown(beatAt(p.clientX), g);
        draft.preview(s => putClip(s, trackId, { ...clip, start: Math.min(a, b), length: Math.abs(b - a) + g }));
      },
      drop: () => { draft.commit(); onShow(trackId); focus(clip.id); },
      cancel: () => { draft.preview(null); select([]); },
    });
  };

  /** Adds a clip of one bar where a beat is. */
  const addAt = (trackId: string, beat: number) => put([{ trackId, clip: makeClip(snapDown(beat, grid), song.beatsPerBar) }]);

  const remove = () => {
    if (!selected.length) return;
    edits.change(s => removeClips(s, selected));
    focus(null);
  };
  const duplicate = () => put(duplicateClips(placedClips(song, selected)));
  /** Whether every selected clip repeats, and switching that for all of them. */
  const repeats = selected.length > 0 && placedClips(song, selected).every(p => p.clip.loop);
  const toggleRepeat = () => put(placedClips(song, selected).map(p => ({ ...p, clip: repeatClip(p.clip, !repeats) })));

  /** The keys the timeline takes while it has the focus. Returns whether it took this one. */
  const key = (e: React.KeyboardEvent): boolean => {
    const target = e.target as HTMLElement;
    if (target.closest('input,select,textarea,[role=menu],[role=slider],.pal')) return false;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'd' && !e.shiftKey) duplicate();
      else if (k === 'a') select(song.tracks.flatMap(t => t.clips.map(c => c.id)));
      else return false;
      return true;
    }
    if (k === 'escape' && selected.length) { select([]); return true; }
    if ((k === 'delete' || k === 'backspace') && selected.length) { remove(); return true; }
    const [beats, rows] = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, [number, number]>)[k] ?? [0, 0];
    const id = target.closest<HTMLElement>('[data-clip]')?.dataset.clip;
    if (!id || !(beats || rows)) {
      if (!id || k !== 'enter') return false;
      select([id]);
      onOpen(id);
      return true;
    }
    const placed = placedClips(song, selected.includes(id) ? selected : [id]), by = beats * (grid || FREE_STEP);
    const next = !e.shiftKey ? shiftClips(placed, by, rows, trackIds)
      : beats ? placed.map(p => ({ ...p, clip: resizeClip(p.clip, 'end', p.clip.start + p.clip.length + by, Math.min(grid || FREE_STEP, p.clip.length)) })) : [];
    // Holding the key down is one undo step
    put(next, e.repeat ? edits.set : edits.change);
    return true;
  };

  return { selected, select, clipDown, edgeDown, laneDown, addAt, remove, duplicate, repeats, toggleRepeat, key, isEmpty: songEnd(song) === 0 };
}
