// Copying, cutting, pasting and deleting notes in the piano roll, for its keys and its menus: the selected notes, or else those in the beats chosen on the
// bar numbers. See decision 189.
import { useCallback } from 'react';
import type { Engine } from '../../audio/Engine';
import { copyFrame, copyOfNotes, notesFrom, notesOfCopy, pastedNotes } from '../../core/noteCopy';
import type { BeatRange } from '../../core/passage';
import type { Clip, Note, Song } from '../../core/song';
import { beatInClip, snapDown, type Grid } from '../../core/timeline';
import { notesLabel } from '../../core/undoLabels';
import { appClipboard, only } from '../appClipboard';
import { useLatest } from '../hooks';
import { timelineCursor } from '../tracks/timelineCursor';
import type { NotesControls } from './useNotes';

/** Whether what was copied last in this browser has notes in it: some of a clip, or whole clips. */
export function notesCopied(): boolean {
  const kept = appClipboard.read();
  return kept?.kind === 'clips' && notesOfCopy(kept).length > 0;
}

/** What it works on. range: the beats chosen, if any. */
interface Given { engine: Engine; song: Song; clip: Clip; range?: BeatRange; notes: NotesControls; grid: Grid }

/** Gives what copies, cuts, removes and pastes notes, and what takes the keys for it. */
export function useNoteClipboard(given: Given) {
  const { engine, song, clip, range, notes, grid } = given, { selected } = notes;
  // The browser may answer a paste late, when the clip has changed since
  const latest = useLatest({ clip, notes });
  const paster = useCallback((beat: number) => only('clips', copied => {
    const now = latest.current, { out, into } = pastedNotes(now.clip, notesOfCopy(copied), beat);
    if (into.length) now.notes.replace(out, into, notesLabel('Pasted', into.length));
    else appClipboard.say('There are no notes to paste here in what was copied.');
  }), [latest]);

  /** The notes in the chosen beats. */
  const inRange = range ? notesFrom(notes.seen, range) : [];
  const copy = (own: readonly Note[]) => {
    const frame = copyFrame(clip, own, range, grid), copied = frame && copyOfNotes(own, frame), more = copied ? appClipboard.write(copied, song) : '';
    if (more) appClipboard.say(`Copied the notes.${more}`);
  };
  const cut = (own: readonly Note[]) => { copy(own); notes.replace(own, [], notesLabel('Cut', own.length)); };
  const remove = (own: readonly Note[]) => notes.replace(own, [], notesLabel('Removed', own.length));

  /** Where the key pastes: at the start of the chosen beats, or else where the mouse is, or at the playhead if it is in the clip, or at the start. */
  const pasteAt = () => {
    if (range) return range.from;
    const { now } = timelineCursor;
    if (now?.play) return Math.max(0, now.beat - clip.start);
    const at = beatInClip(clip, snapDown(engine.transport.position(), grid));
    return at >= 0 && at < clip.length ? at : 0;
  };
  /** Takes Ctrl+C, Ctrl+X and Ctrl+V, and Delete where no notes are selected but beats are chosen. Returns whether it was one of these. */
  const key = (e: React.KeyboardEvent): boolean => {
    if (e.shiftKey || e.altKey || (e.target as HTMLElement).closest('input,select,textarea,[role=menu]')) return false;
    const k = e.key.toLowerCase(), own = selected.length ? selected : inRange;
    if (!(e.ctrlKey || e.metaKey)) {
      if ((k !== 'delete' && k !== 'backspace') || selected.length || !own.length) return false;
      remove(own);
    } else if (k === 'v') appClipboard.ask(paster(pasteAt()), false);
    else if ((k === 'c' || k === 'x') && !getSelection()?.toString()) {
      if (!own.length) appClipboard.say('Select notes, or choose beats on the bar numbers, to copy their notes.');
      else if (k === 'c') copy(own);
      else cut(own);
    } else return false;
    return true;
  };

  /** Pastes from a menu, from a beat of the clip on. */
  const paste = (beat: number) => { void appClipboard.fetch(paster(beat)); };
  return { inRange, copy, cut, remove, paste, key };
}

/** What useNoteClipboard gives. */
export type NoteClipboard = ReturnType<typeof useNoteClipboard>;
