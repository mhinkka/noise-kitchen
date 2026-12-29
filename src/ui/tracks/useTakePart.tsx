// A part of one take, chosen in the rows of the takes, and what plays, copies, cuts, pastes and deletes it there, by keys and by a menu. The other takes stay as
// they are, so that one good take is put together from several. The rules are in core/takeParts.ts. See decision 224.
import { useRef, useState } from 'react';
import type { BeatRange } from '../../core/passage';
import type { CopiedClips } from '../../core/recordingPart';
import { rowPartOf, withPart } from '../../core/selectedPart';
import type { Song } from '../../core/song';
import { copyRowPart, fitsRow, kindOfRow, pasteInRow, pickRow, withoutRowPart } from '../../core/takeParts';
import { appClipboard, holdKey, only } from '../appClipboard';
import { pasteItems } from '../copyEntries';
import { useLatest } from '../hooks';
import { ModuleMenu } from '../moduleMenu';
import type { Draft, SongEdits } from './songEdits';
import { beatOfLine } from './timelineCursor';

/** A part of the take in a row. */
export interface TakePart extends BeatRange { row: number }
/** A place in a row. */
interface RowPlace { row: number; beat: number }

/** The part, and its handlers. song: as it is, without a drag's change, which the draft has; name: of the track; called: what the take in a row is called; flash: tells the user something. */
export function useTakePart({ song, trackId, name, called: take, draft, edits, flash }: { song: Song; draft: Draft; trackId: string; name: string; called(row: number): string; edits: SongEdits; flash(text: string): void }) {
  const part = rowPartOf(draft.shown, trackId), [menu, setMenu] = useState<(RowPlace & { x: number; y: number }) | null>(null);
  /** The row the mouse is over, for pasting there. */
  const mouse = useRef<number | null>(null), latest = useLatest({ song, edits });
  /** The song with a part selected in a row, or none. */
  const selecting = (s: Song, to: TakePart | null) => withPart(s, to && { trackId, ...to });
  /** Selects a part, as an undo step of its own. */
  const choose = (to: TakePart | null, label = to ? `Selected a part of ${take(to.row)} on “${name}”` : 'Let go of the selected part') => {
    if (selecting(song, to) !== song) edits.change(s => selecting(s, to), label);
  };

  const copy = (taken = false): boolean => {
    const copied = part && copyRowPart(song, trackId, part.row, part);
    if (!part || !copied) { flash('That take has nothing there.'); return false; }
    const more = appClipboard.write(copied, song);
    flash(`${taken ? 'Cut' : 'Copied'} a part of ${take(part.row)}. Paste puts it where the mouse is, in this take, another one, or on a track.${more}`);
    return true;
  };
  const remove = (label: string) => {
    if (!part) return;
    const next = withoutRowPart(song, trackId, part.row, part);
    if (next === song) { flash('That take has nothing there.'); return; }
    edits.change(s => withoutRowPart(s, trackId, part.row, part), `${label} a part of ${take(part.row)} on “${name}”`);
  };
  const cut = () => { if (copy(true)) remove('Cut'); };
  const play = () => { if (part) edits.change(s => pickRow(s, trackId, part.row, part), `Picked ${take(part.row)} for a part of “${name}”`); };
  const put = (x: CopiedClips, { row, beat }: RowPlace) => {
    const track = latest.current.song.tracks.find(t => t.id === trackId);
    if (!track || !fitsRow(track, row, x)) { flash(`Only ${track && kindOfRow(track, row) === 'notes' ? 'notes' : 'recordings'} from one track can go into this take.`); return; }
    const all = x.rows[0], from = Math.min(...all.map(c => c.start)), length = Math.max(...all.map(c => c.start + c.length)) - from;
    latest.current.edits.change(s => selecting(pasteInRow(s, trackId, row, beat, x), { row, from: beat, to: beat + length }), `Pasted into ${take(row)} on “${name}”`);
  };
  /** Pastes at a place, after a key, or from a menu, which has to ask the browser for the clipboard. */
  const paste = (at: RowPlace, fromMenu = false) => {
    const run = only('clips', x => { put(x, at); });
    if (fromMenu) void appClipboard.fetch(run); else appClipboard.ask(run, false);
  };

  /** A key pressed in the rows. Those that are for a part do not reach the timeline, whose selected clips they would change. */
  const onKeyDown = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (e.altKey || e.shiftKey || (e.target as HTMLElement).closest('[role=menu],[role=dialog]')) return;
    // Exactly at the line, which every view that shows the rows has at the mouse
    const line = beatOfLine(), to = mouse.current !== null && line !== undefined ? { row: mouse.current, beat: line } : part && { row: part.row, beat: part.from };
    if (ctrl && k === 'v' && to) paste(to);
    else if (!part) return;
    else if (ctrl && k === 'c') copy();
    else if (ctrl && k === 'x') cut();
    else if (!ctrl && (k === 'delete' || k === 'backspace')) remove('Deleted');
    else if (!ctrl && k === 'escape') choose(null);
    else return;
    holdKey(e);
    e.stopPropagation();
  };

  const node = menu && (
    <ModuleMenu x={menu.x} y={menu.y} title={take(menu.row).replace('take', 'Take')} onClose={() => setMenu(null)}
      onPick={act => { if (act === 'play') play(); else if (act === 'copy') copy(); else if (act === 'cut') cut(); else if (act === 'remove') remove('Deleted'); else if (act === 'paste') paste({ row: menu.row, beat: menu.beat }, true); }}
      items={[
        ...(part ? [
          { act: 'play', label: 'Play this part' },
          { act: 'copy', label: 'Copy', keys: 'Ctrl+C' },
          { act: 'cut', label: 'Cut', keys: 'Ctrl+X', tip: 'Takes the part out of this take only. Nothing moves, and the other takes stay.' },
        ] : []),
        ...pasteItems('Paste here', 'Puts what was copied into this take from here on, in place of what it has there. The other takes stay.'),
        ...(part ? [{ act: 'remove', label: 'Delete this part', keys: 'Del', tip: 'Deletes it from this take only. The take stays on both sides, and the other takes stay.' }] : []),
      ]} />
  );
  return {
    part, choose, selecting, onKeyDown, menu: node,
    /** The mouse is over a row, or over none. */
    point: (row: number | null) => { mouse.current = row; },
    openMenu: (x: number, y: number, at: RowPlace) => setMenu({ x, y, ...at }),
  };
}
