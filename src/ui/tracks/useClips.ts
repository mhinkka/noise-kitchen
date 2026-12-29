// Working on the timeline's clips: which are selected, and what pressing, dragging and the keyboard do to them.
// A drag is shown as a draft (see useDraft) and counts when it is dropped. Clips put on top of others stay a draft until the
// user has said what becomes of those (see overlapDialog.tsx).
import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { splitClips } from '../../core/clipCut';
import { clipsUnder, crossfadeOverlaps, mergeOverlaps, overlapWays, pushOverlaps } from '../../core/clipOverlap';
import { gapsClosedIn, swappedOnto } from '../../core/clipOrder';
import { asLinks, linkOrigin, unlinkClips, withLinked, type LinkedCopy } from '../../core/clipLinks';
import { stretchedTo } from '../../core/audioTime';
import { barsAfter } from '../../core/bars';
import { makeClip, MIN_LENGTH, putClip, removeClips, repeatClip, songEnd, type Clip, type Song } from '../../core/song';
import { hasUnder } from '../../core/takeChoices';
import { removePlaying, stackTakes } from '../../core/takePicking';
import { bringing, broughtBy, linesCarried } from '../../core/lineMoves';
import { copyOfClips, placeCopies, type Copied } from '../../core/trackCopy';
import { withoutNotesPast } from '../../core/clipShorten';
import { clipsBetween, copyClips, duplicateClips, placedClips, resizeClip, shiftClips, drawnSpan, snapTo, spanOf, stepAt, type Grid, type PlacedClip } from '../../core/timeline';
import { useLatest } from '../hooks';
import { addsToSelection } from '../selectMore';
import { useSettings } from '../settings';
import type { OverlapChoice } from './overlapDialog';
import { pressDrag } from './pressDrag';
import { appClipboard } from '../appClipboard';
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

/** The clips selected, by their ids, and what changes that. The app holds them, so that the timeline and the recording editor show the same. */
export type ClipPicks = readonly [readonly string[], Dispatch<SetStateAction<readonly string[]>>];

/** How far an arrow key moves a clip while nothing snaps, in beats. */
const FREE_STEP = 0.25;

/** What dragged clips do instead of moving: where they and others end up, and where those dragged are meanwhile, over the rest. */
export interface Rearranged { settled: readonly PlacedClip[]; lifted: readonly PlacedClip[] }
const NONE: readonly string[] = [];

const putAll = (s: Song, placed: readonly LinkedCopy[]) => placed.reduce((x, p) => putClip(linkOrigin(x, p), p.trackId, p.clip), s);

/** The clips' state and handlers. fingerDrags: a finger moves any clip, not only those selected, as two fingers scroll. picks: which are selected; rowIds: the tracks in sight, as view.rowAt counts them; only: which clips of those tracks can be selected, where not all, so that nothing out of sight is changed; grid: what they snap to, in beats, or 0; playhead: the beat it is at; flash: says something for a moment. onClick: a clip was
 * chosen by a click; onOpen: its notes are to be edited. onto: what becomes of clips dragged to a beat, by so many, instead of moving there, or undefined; held: the one taken hold of; Alt goes without. onMenu opens the menu of a clip or an empty place. */
export function useClips({ song, picks: [picked, select], rowIds, only, edits, draft, view, grid, playhead, flash, onto, fingerDrags = false, onShow, onClick, onOpen, onMenu }: {
  song: Song; picks: ClipPicks; rowIds: readonly string[]; only?(c: Clip): boolean; edits: SongEdits; draft: Draft; view: TimelineView; grid: Grid; playhead(): number; flash(text: string): void;
  onto?(ids: readonly string[], held: string, beat: number, by: number): Rearranged | undefined;
  fingerDrags?: boolean; onShow(trackId: string): void; onClick(clipId: string): void; onOpen(clipId: string): void; onMenu(x: number, y: number, at: { clipId: string; beat: number } | { trackId: string; beat: number }): void;
}) {
  /** The clip clicked last without Shift, where a Shift-click selects from. */
  const [anchor, setAnchor] = useState('');
  /** The clips dragged over others that make room for them. */
  const [lifted, setLifted] = useState(NONE);
  /** The tracks that clips move over, as rows: those in sight, unless some of the clips are on one folded away. */
  const rowsFor = (placed: readonly PlacedClip[]) => (placed.every(p => rowIds.includes(p.trackId)) ? rowIds : song.tracks.map(t => t.id));
  // Clips that are gone, as after an undo, are no longer selected
  const selected = placedClips(song, picked).filter(p => !only || (rowIds.includes(p.trackId) && only(p.clip))).map(p => p.clip.id);
  const { beatAt, rowAt, scroller, inset, focus } = view, { linesFollow } = useSettings();
  /** Puts clips in place, and the lines under them with them, if they are to follow. */
  const putThem = (s: Song, placed: readonly LinkedCopy[]) => { const next = putAll(s, placed); return linesFollow ? linesCarried(s, next, broughtBy(placed)) : next; };
  /** The song before clips were moved step by step with the arrow keys, and after the last step. Each step starts from the one before, so that no line they pass over is lost. */
  const walk = useRef<{ from: Song; to: Song } | null>(null);

  /** Adds clips, or puts changed ones in place, as one undo step that the label tells, and selects them. */
  const put = (placed: readonly LinkedCopy[], label: string, step: SongEdits['change'] = edits.change) => {
    if (!placed.length) return;
    step(s => putThem(s, placed), label);
    select(placed.map(p => p.clip.id));
    focus(placed[0].clip.id);
  };

  /** Clips that wait on top of others, how many those are, what can be done about it, where all end up in another order, what was selected before, and the label of the step they make. */
  const [asking, setAsking] = useState<{ placed: readonly LinkedCopy[]; under: number; ways: ReturnType<typeof overlapWays> & { swap: boolean }; swap: readonly PlacedClip[]; before: readonly string[]; label: string } | null>(null);

  /**
   * Whether clips would land on others, which the user is then asked about. steady: clips that are over others already may stay so,
   * as when they pass over them step by step. swap: where all go if they change their order instead, if they can.
   */
  const asks = (placed: readonly LinkedCopy[], label: string, steady = false, swap: readonly PlacedClip[] = []) => {
    const ids = placed.map(p => p.clip.id), then = putAll(song, placed), under = clipsUnder(then, ids);
    const known = new Set(steady ? clipsUnder(song, ids).map(p => p.clip.id) : []);
    if (!under.some(p => !known.has(p.clip.id))) return false;
    draft.preview(s => putThem(s, placed));
    setAsking({ placed, under: under.length, ways: { ...overlapWays(then, ids), swap: swap.length > 0 }, swap, before: selected, label });
    return true;
  };
  /** Puts clips in place like put, asking first if they land on others. Returns whether they are in place. */
  const land = (placed: readonly LinkedCopy[], label: string) => {
    if (asks(placed, label)) return false;
    put(placed, label);
    return true;
  };
  /** Carries out the answer, together with placing the clips, as one undo step; null puts everything back. */
  const answer = useLatest((choice: OverlapChoice | null) => {
    if (!asking) return;
    const { placed, swap, before, label } = asking, ids = placed.map(p => p.clip.id);
    setAsking(null);
    if (!choice) { draft.preview(null); select(before); focus(before[0] ?? null); return; }
    if (choice === 'swap') draft.preview(s => putThem(s, swap));
    const settle = choice !== 'swap' && { merge: mergeOverlaps, takes: stackTakes, crossfade: crossfadeOverlaps, later: pushOverlaps, keep: (s: Song) => s }[choice];
    if (settle) draft.preview(s => { const put = putThem(s, placed), next = settle(put, ids); return linesFollow && choice === 'later' ? linesCarried(put, next) : next; });
    draft.commit(label);
    select(ids);
    focus(ids[0]);
  });
  const settle = useCallback((choice: OverlapChoice | null) => answer.current(choice), [answer]);

  /** A press on a clip: selects it, with Shift all from the one clicked before, or with Ctrl or ⌘ one more; or drags the selection, with Ctrl or ⌘ copies of it. */
  const clipDown = (e: React.PointerEvent, trackId: string, clip: Clip) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const was = selected.includes(clip.id), add = addsToSelection(e), mouse = e.pointerType === 'mouse';
    if (mouse && !was && !add) select([clip.id]);
    const beat0 = beatAt(e.clientX), row0 = rowAt(e.clientY);
    let moving: PlacedClip[] = [], landing: PlacedClip[] | null = null, swap: PlacedClip[] = [], rearranged: Rearranged | undefined, copying = false;
    pressDrag(e, {
      scroller, inset,
      // A finger moves only a selected clip, so that the timeline can be scrolled from anywhere else, unless fingerDrags
      pan: !mouse && !was && !fingerDrags,
      hold: (x, y) => { if (!was) select([clip.id]); onMenu(x, y, { clipId: clip.id, beat: beat0 }); },
      click: () => {
        if (e.shiftKey) {
          const range = clipsBetween(song, selected.includes(anchor) ? anchor : selected[0], clip.id).filter(id => !only || placedClips(song, [id]).some(p => only(p.clip)));
          select(e.ctrlKey || e.metaKey ? [...new Set([...selected, ...range])] : range);
        } else {
          select(!add ? [clip.id] : was ? selected.filter(id => id !== clip.id) : [...selected, clip.id]);
          setAnchor(clip.id);
        }
        onShow(trackId);
        onClick(clip.id);
      },
      start: p => {
        const placed = placedClips(song, was ? selected : e.shiftKey || (add && !e.ctrlKey && !e.metaKey) ? [...selected, clip.id] : [clip.id]);
        copying = p.ctrlKey || p.metaKey;
        moving = copying ? copyClips(bringing(song, placed)) : placed;
        select(moving.map(m => m.clip.id));
      },
      move: p => {
        const over = copying || p.altKey ? undefined : onto?.(moving.map(m => m.clip.id), clip.id, beatAt(p.clientX), beatAt(p.clientX) - beat0);
        rearranged = over;
        setLifted(over ? over.lifted.map(m => m.clip.id) : NONE);
        if (over) { landing = null; draft.preview(s => putAll(putThem(s, over.settled), over.lifted)); return; }
        const to = clip.start + beatAt(p.clientX) - beat0;
        const beats = (p.altKey ? Math.max(0, to) : snapTo(to, grid)) - clip.start, rows = rowAt(p.clientY) - row0;
        const next = shiftClips(moving, beats, rows, rowsFor(moving));
        landing = beats || rows ? next : null;
        // On its own track, a clip can also change places with those it is dropped on
        const others = song.tracks.find(t => t.id === trackId)!.clips.filter(c => !only || only(c));
        swap = copying || rows ? [] : (swappedOnto(others, moving.map(m => m.clip.id), clip.id, beatAt(p.clientX), beats) ?? []).map(c => ({ trackId, clip: c }));
        draft.preview(landing && (s => putThem(s, next)));
      },
      drop: () => {
        const label = clipsLabel(copying ? 'Copied' : 'Moved', moving.length);
        const settled = rearranged?.settled;
        setLifted(NONE);
        if (settled) draft.preview(settled.length ? s => putThem(s, settled) : null);
        if (landing && asks(landing, label, false, swap)) return;
        draft.commit(label);
        focus(moving[0].clip.id);
      },
      cancel: () => { setLifted(NONE); draft.preview(null); select(selected); },
    });
  };

  /** Whether a recording whose edge moved now lies over another that it did not reach before. */
  const meetsAnew = (c: Clip) => {
    const over = (s: Song) => clipsUnder(s, [c.id]).filter(p => p.clip.audio).map(p => p.clip.id), was = over(song), { trackId } = placedClips(song, [c.id])[0];
    return over(putClip(song, trackId, c)).some(id => !was.includes(id));
  };

  /** A press on the start or end of a clip: drags that end. With Shift held, or by the handle for it (stretch), a recording is stretched to it, at its pitch, instead of trimmed. */
  const edgeDown = (e: React.PointerEvent, trackId: string, clip: Clip, edge: 'start' | 'end', stretch: boolean) => {
    if (e.button !== 0 || !e.isPrimary) return;
    if (e.pointerType !== 'mouse' && !selected.includes(clip.id)) return; // a press on the clip itself
    if (addsToSelection(e) && !e.shiftKey) return; // the same: it selects. Shift at an edge stretches
    e.stopPropagation();
    select([clip.id]);
    const from = edge === 'start' ? clip.start : clip.start + clip.length, beat0 = beatAt(e.clientX);
    const min = Math.min(stepAt(edge === 'start' ? from : from - 1e-3, grid) || MIN_LENGTH, clip.length);
    let stretching = false, landing: Clip | null = null;
    pressDrag(e, {
      scroller, inset,
      click: () => onShow(trackId),
      move: p => {
        const free = from + beatAt(p.clientX) - beat0, to = p.altKey ? free : snapTo(free, grid), least = p.altKey ? MIN_LENGTH : min;
        stretching = (stretch || p.shiftKey) && !!clip.audio;
        const next = stretching ? stretchedTo(clip, edge, to, song, least) : resizeClip(clip, edge, to, least);
        landing = next.length === clip.length ? null : next;
        draft.preview(!landing ? null : s => { const put = putClip(s, trackId, next); return edge === 'end' ? withoutNotesPast(s, put, [clip.id]) : put; });
      },
      drop: () => {
        const label = stretching ? 'Stretched a recording' : edge === 'start' ? 'Trimmed the start of a clip' : 'Changed the length of a clip';
        // A recording made to reach over another: only one is to play there
        if (landing?.audio && meetsAnew(landing) && asks([{ trackId, clip: landing }], label, true)) return;
        draft.commit(label);
        focus(clip.id);
      },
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
        const span = drawnSpan(beat0, Math.max(0, beatAt(p.clientX)), p.altKey ? 0 : grid);
        draft.preview(s => putClip(s, trackId, { ...clip, ...span }));
      },
      drop: () => { draft.commit(clipsLabel('Drew', 1)); onShow(trackId); focus(clip.id); },
      cancel: () => { draft.preview(null); select([]); },
    });
  };

  /** Adds a clip of one bar at the line of the grid nearest to a beat, where the cursor shows it. */
  const addAt = (trackId: string, beat: number) => {
    const start = snapTo(beat, grid);
    put([{ trackId, clip: makeClip(start, barsAfter(song, start, 1) - start) }], clipsLabel('Added', 1));
  };

  /** Adds a clip made elsewhere to a track, asking first if it lands on others. */
  const add = (trackId: string, clip: Clip, label: string) => { land([{ trackId, clip }], label); };

  /** Removes the selected clips. Of one with other takes under it only the one that plays goes, and the one before it comes back, unless all is to go. */
  const remove = (all = false) => {
    if (!selected.length) return;
    const under = all ? 0 : placedClips(song, selected).filter(p => hasUnder(p.clip)).length;
    if (under) {
      edits.change(s => removePlaying(s, selected), under === selected.length ? `Deleted the take that played${under > 1 ? ` in ${under} clips` : ''}` : clipsLabel('Removed', selected.length));
      flash('The take that was under it is back. Delete again to remove that too.');
      focus(selected.find(id => placedClips(song, [id]).some(p => hasUnder(p.clip))) ?? null);
      return;
    }
    edits.change(s => removeClips(s, selected), clipsLabel('Removed', selected.length));
    focus(null);
  };
  /** Copies of the selected clips right after them. linked: they stay the same as those from then on. */
  const duplicate = (linked = false) => {
    const placed = placedClips(song, selected), copies = duplicateClips(bringing(song, placed));
    land(linked ? asLinks(song, copies, placed.map(p => p.clip.id)) : copies, `${clipsLabel('Duplicated', selected.length)}${linked ? ', linked' : ''}`);
  };
  /** Unlinks the selected clips, so that each changes by itself. */
  const unlink = () => edits.change(s => unlinkClips(s, selected), clipsLabel('Unlinked', selected.length));
  /** Selects all clips of the song, or where only some rows show, such as in the recording editor, all of those. */
  const every = () => song.tracks.flatMap(t => (only ? (rowIds.includes(t.id) ? t.clips.filter(only) : []) : t.clips).map(c => c.id)), selectAll = () => select(every());
  const selectLinked = () => select(withLinked(song, selected));
  /** Splits clips at a beat, the selected ones unless others are given, and selects the parts after it. */
  const split = (beat: number, ids: readonly string[] = selected) => {
    const { song: next, after } = splitClips(song, ids, beat);
    if (!after.length) { flash(ids.length ? 'The playhead is not inside a selected clip: put it where to split.' : 'Select the clips to split first.'); return; }
    // The very song whose new ids are known here, as splitting again would make others
    edits.change(s => (s === song ? next : splitClips(s, ids, beat).song), clipsLabel('Split', ids.length));
    select(after);
    focus(after[0]);
  };
  /** Copies the selected clips to the clipboard. Returns how many, and what else the user is to know. */
  const copy = () => {
    const copied = copyOfClips(song, selected);
    return { n: selected.length, more: copied ? appClipboard.write(copied, song) : '' };
  };
  /** Pastes copied clips from a beat on, the topmost on a track. linked: they are to stay the same as those copied, where these are still in the song. Returns where they end, if they are in place. */
  const paste = ({ rows, lines }: Extract<Copied, { kind: 'clips' }>, trackId: string, beat: number, linked = false): number | undefined => {
    const copies = placeCopies(song, rows, trackId, beat, lines), placed: LinkedCopy[] = linked ? asLinks(song, copies, rows.flat().map(c => c.id)) : copies;
    if (linked && !placed.some(p => p.origin)) flash('Pasted plain copies: only clips of notes that are still in this song can be linked to.');
    return land(placed, `${clipsLabel('Pasted', placed.length)}${placed.some(p => p.origin) ? ', linked' : ''}`) ? spanOf(placed)!.end : undefined;
  };
  /** Whether every selected clip repeats, and switching that for all of them. */
  const repeats = selected.length > 0 && placedClips(song, selected).every(p => p.clip.loop);
  const toggleRepeat = () => put(placedClips(song, selected).map(p => ({ ...p, clip: repeatClip(p.clip, !repeats) })),
    `${repeats ? 'Stopped repeating' : 'Repeated'} ${selected.length === 1 ? 'a clip' : `${selected.length} clips`}`);

  /** What moves if the gaps between the selected clips are closed, and doing so. */
  const closing = gapsClosedIn(song, selected);
  const closeGaps = () => edits.change(s => putThem(s, closing), 'Closed the gaps between clips');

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
      else if (k === 'a') selectAll();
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
    if (e.shiftKey && next.some(p => p.clip.audio && meetsAnew(p.clip)) && asks(next, clipsLabel('Resized', next.length), true)) return true;
    if (e.shiftKey) { put(next, clipsLabel('Resized', next.length), (fn, label) => step(s => withoutNotesPast(s, fn(s), next.map(p => p.clip.id)), label)); return true; }
    if (asks(next, clipsLabel('Moved', next.length), true)) return true;
    const from = walk.current && walk.current.to.tracks.every((t, i) => t === song.tracks[i]) ? walk.current.from : song, there = putAll(from, next);
    const to = { ...song, tracks: (linesFollow ? linesCarried(from, there) : there).tracks };
    walk.current = { from, to };
    step(s => (s === song ? to : putThem(s, next)), clipsLabel('Moved', next.length));
    select(next.map(p => p.clip.id));
    focus(next[0].clip.id);
    return true;
  };

  return { selected, select, lifted, clipDown, edgeDown, laneDown, addAt, add, remove, duplicate, unlink, selectAll, allSelected: every().every(id => selected.includes(id)), selectLinked, split, copy, paste, asking, settle, repeats, toggleRepeat, gaps: closing.length > 0, closeGaps, key, isEmpty: songEnd(song) === 0 };
}
