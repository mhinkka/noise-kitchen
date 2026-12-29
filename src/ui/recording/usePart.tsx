// The part of the recordings chosen by dragging over their waves in the recording editor, and what copies, cuts, pastes and deletes it. The rules are in
// core/recordingPart.ts. While pieces are selected no part is, so that a key means one thing only. See decision 222.
import { useState } from 'react';
import type { BeatRange } from '../../core/passage';
import { copyPart, holdsSound, holdsTakes, isPartLike, withInserted, withLaidOver, withoutPart, type CopiedClips } from '../../core/recordingPart';
import { wavePartOf, withPart } from '../../core/selectedPart';
import type { Song } from '../../core/song';
import { drawnSpan, snapTo, type Grid } from '../../core/timeline';
import { appClipboard, only } from '../appClipboard';
import { PASTE_INTO, pasteItems } from '../copyEntries';
import { useLatest } from '../hooks';
import { ModuleMenu } from '../moduleMenu';
import { addsToSelection } from '../selectMore';
import { useSettings } from '../settings';
import { pressDrag } from '../tracks/pressDrag';
import type { Draft, SongEdits } from '../tracks/songEdits';
import type { TimelineView, useClips } from '../tracks/useClips';
import { ALONE } from './usePieces';

/** Where a menu is open, and the beat pressed. */
interface MenuAt { x: number; y: number; beat: number }

/** The part and its handlers. alone: a clip of the grid is open, of which a part can only be copied; onPieceMenu: opens the menu of a piece. */
export function usePart({ song, trackId, clips, draft, edits, view, grid, alone, flash, onPieceMenu }: {
  song: Song; trackId: string; clips: ReturnType<typeof useClips>; draft: Draft; edits: SongEdits; view: TimelineView; grid: Grid; alone: boolean;
  flash(text: string): void; onPieceMenu(x: number, y: number, clipId: string, beat: number): void;
}) {
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const { linesFollow: lines } = useSettings(), { selected, select } = clips;
  const part = selected.length ? undefined : wavePartOf(draft.shown, trackId);
  const latest = useLatest({ song, part });
  /** The song with a part selected, or none. */
  const selecting = (s: Song, to: BeatRange | null) => withPart(s, to && { trackId, from: to.from, to: to.to });
  /** Selects a part, or none, as an undo step of its own. */
  const choose = (to: BeatRange | null, label: string) => { if (selecting(song, to) !== song) edits.change(s => selecting(s, to), label); };
  const clear = () => { if (wavePartOf(song, trackId)) choose(null, 'Let go of the selected part'); };

  /** A press while dragging selects: on a piece, if one is given, or beside them. A click selects the piece. */
  const down = (e: React.PointerEvent, clipId?: string) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const beat0 = Math.max(0, view.beatAt(e.clientX)), before = selected;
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
        draft.preview(s => selecting(s, { from: start, to: start + length }));
      },
      drop: () => { draft.commit('Selected a part of a recording'); view.focus(null); },
      cancel: () => { draft.preview(null); select(before); },
    });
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
    const takes = holdsTakes(song, trackId, part);
    edits.change(s => selecting(withoutPart(s, trackId, part, { close, lines }), null), label);
    if (takes) flash(close ? 'Only the take that played there is gone. The others are still there, and nothing moved.' : 'All the takes there are gone. Undo brings them back.');
  };
  const cut = () => { if (alone) flash(ALONE); else if (copy(true)) remove(true, 'Cut a part of a recording'); };
  /** Puts pieces in at a beat, or in place of the part. What is not from recordings of one track goes there as on the timeline. */
  const put = (x: CopiedClips, beat: number, linked: boolean) => {
    const { song: now, part: over } = latest.current;
    if (!isPartLike(x)) { clips.paste(x, trackId, over?.from ?? beat, linked); return; }
    // Over takes it is another of them, as making room would part them
    const pasted = (s: Song) => (over && holdsTakes(s, trackId, over) ? withLaidOver(s, trackId, over.from, x) : withInserted(over ? withoutPart(s, trackId, over, { close: true, lines }) : s, trackId, over?.from ?? beat, x, lines)), next = pasted(now);
    // The very song whose new ids are known here
    edits.change(s => selecting(s === now ? next.song : pasted(s).song, null), over ? 'Pasted over a part of a recording' : 'Pasted into a recording');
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
  return { part, down, holds, key, paste, openMenu: (x: number, y: number, beat: number) => setMenu({ x, y, beat }), menu: node,
    /** What moves the borders needs (../tracks/partBorders.tsx). */
    borders: { view, grid, onPreview: (to: BeatRange | null) => draft.preview(to && (s => selecting(s, to))), onChange: (to: BeatRange) => choose(to, 'Changed the selected part'), onMenu: (x: number, y: number, beat: number) => setMenu({ x, y, beat }), onDrop: () => view.focus(null) } };
}
