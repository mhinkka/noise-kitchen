// The part of the recordings chosen by dragging over their waves in the recording editor, and what copies, cuts, pastes and deletes it. The rules are in
// core/recordingPart.ts. While pieces are selected no part is, so that a key means one thing only. See decision 222.
import { useState } from 'react';
import type { BeatRange } from '../../core/passage';
import { copyPart, holdsSound, isPartLike, withBorder, withInserted, withoutPart, type CopiedClips } from '../../core/recordingPart';
import type { Song } from '../../core/song';
import { drawnSpan, snapTo, stepAt, type Grid } from '../../core/timeline';
import { appClipboard, only } from '../appClipboard';
import { PASTE_INTO, pasteItems } from '../copyEntries';
import { useLatest } from '../hooks';
import { ModuleMenu } from '../moduleMenu';
import { addsToSelection } from '../selectMore';
import { useSettings } from '../settings';
import { pressDrag } from '../tracks/pressDrag';
import type { SongEdits } from '../tracks/songEdits';
import type { TimelineView, useClips } from '../tracks/useClips';
import { ALONE } from './usePieces';

/** How far an arrow key moves a border while nothing snaps, in beats. */
const FREE_STEP = 0.25;

/** Where a menu is open, and the beat pressed. */
interface MenuAt { x: number; y: number; beat: number }

/** The part and its handlers. alone: a clip of the grid is open, of which a part can only be copied; onPieceMenu: opens the menu of a piece. */
export function usePart({ song, trackId, clips, edits, view, grid, alone, flash, onPieceMenu }: {
  song: Song; trackId: string; clips: ReturnType<typeof useClips>; edits: SongEdits; view: TimelineView; grid: Grid; alone: boolean;
  flash(text: string): void; onPieceMenu(x: number, y: number, clipId: string, beat: number): void;
}) {
  const [chosen, setChosen] = useState<(BeatRange & { trackId: string }) | null>(null), [menu, setMenu] = useState<MenuAt | null>(null);
  const { linesFollow: lines } = useSettings(), { selected, select } = clips;
  // Pieces selected since, here or on the timeline, or another track shown
  if (chosen && (selected.length || chosen.trackId !== trackId)) setChosen(null);
  const part = chosen && !selected.length && chosen.trackId === trackId ? chosen : undefined;
  const latest = useLatest({ song, part });
  const clear = () => setChosen(null);

  /** A press while dragging selects: on a piece, if one is given, or beside them. A click selects the piece. */
  const down = (e: React.PointerEvent, clipId?: string) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const beat0 = Math.max(0, view.beatAt(e.clientX)), before = selected, was = chosen;
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset, sideways: true,
      hold: (x, y) => { if (clipId && !holds(beat0)) { select([clipId]); onPieceMenu(x, y, clipId, beat0); } else setMenu({ x, y, beat: beat0 }); },
      click: p => {
        clear();
        if (!clipId) select([]);
        else if (!addsToSelection(p)) select([clipId]);
        else select(selected.includes(clipId) ? selected.filter(id => id !== clipId) : [...selected, clipId]);
      },
      start: () => select([]),
      move: p => {
        const { start, length } = drawnSpan(beat0, Math.max(0, view.beatAt(p.clientX)), p.altKey ? 0 : grid);
        setChosen({ trackId, from: start, to: start + length });
      },
      drop: () => view.focus(null),
      cancel: () => { setChosen(was); select(before); },
    });
  };
  /** A press on a border of the part: a drag moves it, and so changes how long the part is. */
  const borderDown = (e: React.PointerEvent, border: keyof BeatRange) => {
    if (e.button !== 0 || !e.isPrimary || !part) return;
    e.stopPropagation();
    const was = part, off = was[border] - view.beatAt(e.clientX);
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset, sideways: true,
      hold: (x, y) => setMenu({ x, y, beat: was[border] }),
      move: p => setChosen({ trackId, ...withBorder(was, border, view.beatAt(p.clientX) + off, p.altKey ? 0 : grid) }),
      drop: () => view.focus(null),
      cancel: () => setChosen(was),
    });
  };
  /** The arrow keys on a border, by a step of the grid. */
  const borderKey = (e: React.KeyboardEvent, border: keyof BeatRange) => {
    const way = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!way || !part || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    const at = part[border], next = withBorder(part, border, at + way * (stepAt(way < 0 ? at - 1e-3 : at, grid) || FREE_STEP), grid);
    // Not past the other border, or the key would then move that one
    if (next[border === 'from' ? 'to' : 'from'] === part[border === 'from' ? 'to' : 'from']) setChosen({ trackId, ...next });
  };
  /** Whether a beat is in the part. */
  const holds = (beat: number) => !!part && beat >= part.from && beat <= part.to;

  /** Copies the part, and says so. taken: it is cut out next. Returns whether there was anything. */
  const copy = (taken = false): boolean => {
    const copied = part && copyPart(song, trackId, part);
    if (!copied) { flash('There is no sound in the part selected.'); return false; }
    const more = appClipboard.write(copied, song);
    flash(`${taken ? 'Cut' : 'Copied'} the part. Paste puts it where the mouse is, in this recording or another, or else at the playhead.${more}`);
    return true;
  };
  /** Takes the part away. close: the ends come together. */
  const remove = (close: boolean, label: string) => {
    if (!part) return;
    if (alone) { flash(ALONE); return; }
    if (!holdsSound(song, trackId, part)) { flash('There is no sound in the part selected.'); return; }
    edits.change(s => withoutPart(s, trackId, part, { close, lines }), label);
    clear();
  };
  const cut = () => { if (alone) flash(ALONE); else if (copy(true)) remove(true, 'Cut a part of a recording'); };
  /** Puts pieces in at a beat, or in place of the part. What is not from recordings of one track goes there as on the timeline. */
  const put = (x: CopiedClips, beat: number, linked: boolean) => {
    const { song: now, part: over } = latest.current;
    if (!isPartLike(x)) { clips.paste(x, trackId, over?.from ?? beat, linked); return; }
    const pasted = (s: Song) => withInserted(over ? withoutPart(s, trackId, over, { close: true, lines }) : s, trackId, over?.from ?? beat, x, lines), next = pasted(now);
    // The very song whose new ids are known here
    edits.change(s => (s === now ? next.song : pasted(s).song), over ? 'Pasted over a part of a recording' : 'Pasted into a recording');
    clear();
    select(next.ids);
    view.focus(next.ids[0]);
  };
  /** Pastes at a beat, after a key, or from a menu, which has to ask the browser for the clipboard. */
  const paste = (beat: number, linked: boolean, fromMenu = false) => {
    if (alone) { flash(ALONE); return; }
    const run = only('clips', x => { put(x, beat, linked); });
    if (fromMenu) void appClipboard.fetch(run, linked); else appClipboard.ask(run, linked);
  };

  /** The keys for the part. Returns whether this is one, which without a part it is not. */
  const key = (e: React.KeyboardEvent): boolean => {
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (!part || e.altKey) return false;
    if (k === 'escape') clear();
    else if (ctrl && !e.shiftKey && k === 'c') copy();
    else if (ctrl && !e.shiftKey && k === 'x') cut();
    else if (!ctrl && (k === 'delete' || k === 'backspace')) { if (e.shiftKey) silence(); else drop(); }
    else return false;
    return true;
  };
  const drop = () => remove(true, 'Deleted a part of a recording'), silence = () => remove(false, 'Silenced a part of a recording');
  const pick = (act: string) => {
    if (act === 'copy') copy();
    else if (act === 'cut') cut();
    else if (act === 'paste') paste(snapTo(menu!.beat, grid), false, true);
    else if (act === 'remove') drop();
    else if (act === 'silence') silence();
  };
  const within = !!menu && holds(menu.beat), changes = alone ? ALONE : undefined;
  const node = menu && (
    <ModuleMenu x={menu.x} y={menu.y} title={within ? 'The part selected' : 'Recordings'} onClose={() => setMenu(null)} onPick={pick} items={[
      ...(within ? [
        { act: 'copy', label: 'Copy', keys: 'Ctrl+C' },
        { act: 'cut', label: 'Cut', keys: 'Ctrl+X', disabled: alone, tip: changes ?? 'Takes the part out and closes the gap: the sound after it moves earlier, up to the next gap.' },
      ] : []),
      ...pasteItems(within ? 'Paste over it' : 'Paste here', within ? 'Puts what was copied in place of the part.' : PASTE_INTO).map(i => ({ ...i, disabled: i.disabled || alone })),
      ...(within ? [
        { act: 'silence', label: 'Make silent', keys: 'Shift+Del', disabled: alone, sep: true, tip: changes ?? 'Takes the sound out and leaves a gap, so that what follows stays in its place in the song.' },
        { act: 'remove', label: 'Delete', keys: 'Del', disabled: alone, tip: changes ?? 'Takes the part out and closes the gap.' },
      ] : []),
    ]} />
  );
  return { part, down, borderDown, borderKey, holds, key, paste, openMenu: (x: number, y: number, beat: number) => setMenu({ x, y, beat }), menu: node };
}
