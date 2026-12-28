// The menu of the beats chosen in the piano roll: selects, copies, cuts, pastes and deletes the notes in them. Opened by a right-click or a held finger on
// those beats, on the bar numbers or on an empty place among the notes.
import { useState } from 'react';
import type { BeatRange } from '../../core/passage';
import type { Note } from '../../core/song';
import { pasteItems } from '../copyEntries';
import { ModuleMenu } from '../moduleMenu';
import type { NoteClipboard } from './useNoteClipboard';

/** The menu. range: the beats chosen, if any; title: what they are called. open shows it at a point of the screen, and node is what to draw. */
export function useRangeMenu({ range, clipboard, select, title }: { range?: BeatRange; clipboard: NoteClipboard; select(notes: readonly Note[]): void; title: string }) {
  const [at, open] = useState<{ x: number; y: number } | null>(null);
  const { inRange: own, copy, cut, remove, paste } = clipboard;
  const pick = (act: string) => {
    if (act === 'select') select(own);
    else if (act === 'copy') copy(own);
    else if (act === 'cut') cut(own);
    else if (act === 'paste') paste(range!.from);
    else if (act === 'remove') remove(own);
  };

  const disabled = !own.length;
  const node = at && range && (
    <ModuleMenu {...at} title={title} onClose={() => open(null)} onPick={pick} items={[
      { act: 'select', label: 'Select the notes', disabled, tip: 'Selects the notes that start in these beats.' },
      { act: 'copy', label: 'Copy', keys: 'Ctrl+C', disabled, tip: 'Copies the notes that start in these beats. Paste them in another place, or as a clip on a track. While notes are selected, the keys mean those.' },
      { act: 'cut', label: 'Cut', keys: 'Ctrl+X', disabled },
      ...pasteItems('Paste here', 'Adds the copied notes from the start of these beats on. Your browser may ask you first.'),
      { act: 'remove', label: 'Delete', keys: 'Del', disabled, sep: true },
    ]} />
  );
  return { open, node };
}
