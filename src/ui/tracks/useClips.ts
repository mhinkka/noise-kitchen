// Working on the timeline's clips: which are selected, and what pressing, dragging and the keyboard do to them.
// A drag is shown as a draft (see useDraft) and counts when it is dropped. Clips put on top of others stay a draft until the
// user has said what becomes of those (see overlapDialog.tsx).
import { useCallback, useState } from 'react';
import { splitClips } from '../../core/clipCut';
import { clipsUnder, crossfadeOverlaps, mergeOverlaps, overlapWays, pushOverlaps } from '../../core/clipOverlap';
import { asLinks, linkOrigin, unlinkClips, withLinked, type LinkedCopy } from '../../core/clipLinks';
import { barsAfter } from '../../core/bars';
import { makeClip, MIN_LENGTH, putClip, removeClips, repeatClip, songEnd, type Clip, type Song } from '../../core/song';
import { stackTakes } from '../../core/takePicking';
import { copyOfClips, placeCopies } from '../../core/trackCopy';
import { clipsBetween, copyClips, duplicateClips, placedClips, resizeClip, shiftClips, snapDown, snapTo, spanOf, stepAt, stepEnd, type Grid, type PlacedClip } from '../../core/timeline';
import { useLatest } from '../hooks';
import type { OverlapChoice } from './overlapDialog';
import { pressDrag } from './pressDrag';
import { trackClipboard } from './trackClipboard';
import type { Draft, SongEdits } from './songEdits';
import { clipsLabel } from '../../core/undoLabels';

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

const putAll = (s: Song, placed: readonly LinkedCopy[]) => placed.reduce((x, p) => putClip(linkOrigin(x, p), p.trackId, p.clip), s);

/** The clips' state and handlers. rowIds: the tracks in sight, as view.rowAt counts them; grid: what they snap to, in beats, or 0; playhead: the beat it is at; flash: says something for a moment. onClick: a clip was
 * chosen by a click; onOpen: its notes are to be edited. onMenu opens the menu of a clip or an empty place. */
export function useClips({ song, rowIds, edits, draft, view, grid, playhead, flash, onShow, onClick, onOpen, onMenu }: {
  song: Song; rowIds: readonly string[]; edits: SongEdits; draft: Draft; view: TimelineView; grid: Grid; playhead(): number; flash(text: string): void;
  onShow(trackId: string): void; onClick(clipId: string): void; onOpen(clipId: string): void; onMenu(x: number, y: number, at: { clipId: string; beat: number } | { trackId: string; beat: number }): void;
}) {
  const [picked, select] = useState<readonly string[]>([]);
  /** The clip clicked last without Shift, where a Shift-click selects from. */
  const [anchor, setAnchor] = useState('');
  /** The tracks that clips move over, as rows: those in sight, unless some of the clips are on one folded away. */
  const rowsFor = (placed: readonly PlacedClip[]) => (placed.every(p => rowIds.includes(p.trackId)) ? rowIds : song.tracks.map(t => t.id));
  // Clips that are gone, as after an undo, are no longer selected
  const selected = placedClips(song, picked).map(p => p.clip.id);
  const { beatAt, rowAt, scroller, inset, focus } = view;

  /** Adds clips, or puts changed ones in place, as one undo step that the label tells, and selects them. */
  const put = (placed: readonly LinkedCopy[], label: string, step: SongEdits['change'] = edits.change) => {
    if (!placed.length) return;
    step(s => putAll(s, placed), label);
    select(placed.map(p => p.clip.id));
    focus(placed[0].clip.id);
  };

  /** Clips that wait on top of others, how many those are, what can be done about it, what was selected before, and the label of the step they make. */
  const [asking, setAsking] = useState<{ placed: readonly LinkedCopy[]; under: number; ways: ReturnType<typeof overlapWays>; before: readonly string[]; label: string } | null>(null);

  /**
   * Whether clips would land on others, which the user is then asked about. steady: clips that are over others already may stay so,
   * as when they pass over them step by step.
   */
  const asks = (placed: readonly LinkedCopy[], label: string, steady = false) => {
    const ids = placed.map(p => p.clip.id), then = putAll(song, placed), under = clipsUnder(then, ids);
    const known = new Set(steady ? clipsUnder(song, ids).map(p => p.clip.id) : []);
    if (!under.some(p => !known.has(p.clip.id))) return false;
    draft.preview(s => putAll(s, placed));
    setAsking({ placed, under: under.length, ways: overlapWays(then, ids), before: selected, label });
    return true;
  };
  /** Puts clips in place like put, asking first if they land on others. Returns whether they are in place. */
  const land = (placed: readonly LinkedCopy[], label: string, step?: SongEdits['change'], steady = false) => {
    if (asks(placed, label, steady)) return false;
    put(placed, label, step);
    return true;
  };
  /** Carries out the answer, together with placing the clips, as one undo step; null puts everything back. */
  const answer = useLatest((choice: OverlapChoice | null) => {
    if (!asking) return;
    const { placed, before, label } = asking, ids = placed.map(p => p.clip.id);
    setAsking(null);
    if (!choice) { draft.preview(null); select(before); focus(before[0] ?? null); return; }
    const settle = { merge: mergeOverlaps, takes: stackTakes, crossfade: crossfadeOverlaps, later: pushOverlaps, keep: (s: Song) => s }[choice];
    draft.preview(s => settle(putAll(s, placed), ids));
    draft.commit(label);
    select(ids);
    focus(ids[0]);
  });
  const settle = useCallback((choice: OverlapChoice | null) => answer.current(choice), [answer]);

  /** A press on a clip: selects it, with Shift all from the one clicked before, or with Ctrl or ⌘ one more; or drags the selection, with Ctrl or ⌘ copies of it. */
  const clipDown = (e: React.PointerEvent, trackId: string, clip: Clip) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const was = selected.includes(clip.id), add = e.shiftKey || e.ctrlKey || e.metaKey, mouse = e.pointerType === 'mouse';
    if (mouse && !was && !add) select([clip.id]);
    const beat0 = beatAt(e.clientX), row0 = rowAt(e.clientY);
    let moving: PlacedClip[] = [], landing: PlacedClip[] | null = null, copying = false;
    pressDrag(e, {
      scroller, inset,
      // A finger moves only a selected clip, so that the timeline can be scrolled from anywhere else
      pan: !mouse && !was,
      hold: (x, y) => { if (!was) select([clip.id]); onMenu(x, y, { clipId: clip.id, beat: beat0 }); },
      click: () => {
        if (e.shiftKey) {
          const range = clipsBetween(song, selected.includes(anchor) ? anchor : selected[0], clip.id);
          select(e.ctrlKey || e.metaKey ? [...new Set([...selected, ...range])] : range);
        } else {
          select(!add ? [clip.id] : was ? selected.filter(id => id !== clip.id) : [...selected, clip.id]);
          setAnchor(clip.id);
        }
        onShow(trackId);
        onClick(clip.id);
      },
      start: p => {
        const placed = placedClips(song, was ? selected : e.shiftKey ? [...selected, clip.id] : [clip.id]);
        copying = p.ctrlKey || p.metaKey;
        moving = copying ? copyClips(placed) : placed;
        select(moving.map(m => m.clip.id));
      },
      move: p => {
        const to = clip.start + beatAt(p.clientX) - beat0;
        const beats = (p.altKey ? Math.max(0, to) : snapTo(to, grid)) - clip.start, rows = rowAt(p.clientY) - row0;
        const next = shiftClips(moving, beats, rows, rowsFor(moving));
        landing = beats || rows ? next : null;
        draft.preview(landing && (s => putAll(s, next)));
      },
      drop: () => {
        const label = clipsLabel(copying ? 'Copied' : 'Moved', moving.length);
        if (landing && asks(landing, label)) return;
        draft.commit(label);
        focus(moving[0].clip.id);
      },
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
    const min = Math.min(stepAt(edge === 'start' ? from : from - 1e-3, grid) || MIN_LENGTH, clip.length);
    pressDrag(e, {
      scroller, inset,
      click: () => onShow(trackId),
      move: p => {
        const to = from + beatAt(p.clientX) - beat0;
        const next = resizeClip(clip, edge, p.altKey ? to : snapTo(to, grid), p.altKey ? MIN_LENGTH : min);
        draft.preview(next.length !== clip.length ? s => putClip(s, trackId, next) : null);
      },
      drop: () => { draft.commit(edge === 'start' ? 'Trimmed the start of a clip' : 'Changed the length of a clip'); focus(clip.id); },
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
        const g = p.altKey ? 0 : grid, now = Math.max(0, beatAt(p.clientX));
        const start = snapDown(Math.min(beat0, now), g);
        draft.preview(s => putClip(s, trackId, { ...clip, start, length: stepEnd(Math.max(beat0, now), g) - start }));
      },
      drop: () => { draft.commit(clipsLabel('Drew', 1)); onShow(trackId); focus(clip.id); },
      cancel: () => { draft.preview(null); select([]); },
    });
  };

  /** Adds a clip of one bar where a beat is. */
  const addAt = (trackId: string, beat: number) => {
    const start = snapDown(beat, grid);
    put([{ trackId, clip: makeClip(start, barsAfter(song, start, 1) - start) }], clipsLabel('Added', 1));
  };

  /** Adds a clip made elsewhere to a track, asking first if it lands on others. */
  const add = (trackId: string, clip: Clip, label: string) => { land([{ trackId, clip }], label); };

  const remove = () => {
    if (!selected.length) return;
    edits.change(s => removeClips(s, selected), clipsLabel('Removed', selected.length));
    focus(null);
  };
  /** Copies of the selected clips right after them. linked: they stay the same as those from then on. */
  const duplicate = (linked = false) => {
    const placed = placedClips(song, selected), copies = duplicateClips(placed);
    land(linked ? asLinks(song, copies, placed.map(p => p.clip.id)) : copies, `${clipsLabel('Duplicated', selected.length)}${linked ? ', linked' : ''}`);
  };
  /** Unlinks the selected clips, so that each changes by itself. */
  const unlink = () => edits.change(s => unlinkClips(s, selected), clipsLabel('Unlinked', selected.length));
  const selectLinked = () => select(withLinked(song, selected));
  /** Splits the selected clips at a beat, and selects the parts after it. */
  const split = (beat: number) => {
    const { song: next, after } = splitClips(song, selected, beat);
    if (!after.length) { flash(selected.length ? 'The playhead is not inside a selected clip: put it where to split.' : 'Select the clips to split first.'); return; }
    // The very song whose new ids are known here, as splitting again would make others
    edits.change(s => (s === song ? next : splitClips(s, selected, beat).song), clipsLabel('Split', selected.length));
    select(after);
    focus(after[0]);
  };
  /** Copies the selected clips to the clipboard. Returns how many. */
  const copy = () => {
    const copied = copyOfClips(song, selected);
    if (copied) trackClipboard.write(copied);
    return selected.length;
  };
  /** Pastes copied clips from a beat on, the topmost on a track. linked: they are to stay the same as those copied, where these are still in the song. Returns where they end, if they are in place. */
  const paste = (rows: readonly (readonly Clip[])[], trackId: string, beat: number, linked = false): number | undefined => {
    const copies = placeCopies(song, rows, trackId, beat), placed: LinkedCopy[] = linked ? asLinks(song, copies, rows.flat().map(c => c.id)) : copies;
    if (linked && !placed.some(p => p.origin)) flash('Pasted plain copies: only clips of notes that are still in this song can be linked to.');
    return land(placed, `${clipsLabel('Pasted', placed.length)}${placed.some(p => p.origin) ? ', linked' : ''}`) ? spanOf(placed)!.end : undefined;
  };
  /** Whether every selected clip repeats, and switching that for all of them. */
  const repeats = selected.length > 0 && placedClips(song, selected).every(p => p.clip.loop);
  const toggleRepeat = () => put(placedClips(song, selected).map(p => ({ ...p, clip: repeatClip(p.clip, !repeats) })),
    `${repeats ? 'Stopped repeating' : 'Repeated'} ${selected.length === 1 ? 'a clip' : `${selected.length} clips`}`);

  /** The keys the timeline takes while it has the focus. Returns whether it took this one. */
  const key = (e: React.KeyboardEvent): boolean => {
    const target = e.target as HTMLElement;
    if (target.closest('input,select,textarea,[role=menu],[role=dialog],.pal')) return false;
    const k = e.key.toLowerCase();
    // Also from the ruler, which has the keyboard after a click that put the playhead where to split
    if (k === 'e' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) { split(playhead()); return true; }
    if (target.closest('[role=slider]')) return false;
    if (e.ctrlKey || e.metaKey) {
      if (k === 'd') duplicate(e.shiftKey);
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
    const placed = placedClips(song, selected.includes(id) ? selected : [id]), first = placed[0].clip;
    const by = beats * (stepAt(beats < 0 ? first.start - 1e-3 : first.start, grid) || FREE_STEP);
    const next = !e.shiftKey ? shiftClips(placed, by, rows, rowsFor(placed))
      : beats ? placed.map(p => ({ ...p, clip: resizeClip(p.clip, 'end', p.clip.start + p.clip.length + by, Math.min(Math.abs(by), p.clip.length)) })) : [];
    // Holding the key down is one undo step
    const step: SongEdits['change'] = e.repeat ? fn => edits.set(fn) : edits.change;
    if (e.shiftKey) put(next, clipsLabel('Resized', next.length), step); else land(next, clipsLabel('Moved', next.length), step, true);
    return true;
  };

  return { selected, select, clipDown, edgeDown, laneDown, addAt, add, remove, duplicate, unlink, selectLinked, split, copy, paste, asking, settle, repeats, toggleRepeat, key, isEmpty: songEnd(song) === 0 };
}
