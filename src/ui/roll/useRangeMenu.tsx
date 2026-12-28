// The menu of the beats chosen in the piano roll: selects, copies, cuts, pastes and deletes the notes in them. Opened by a right-click or a held finger on
// those beats, on the bar numbers or on an empty place among the notes.
import { useState } from 'react';
import type { BeatRange } from '../../core/passage';
import type { Note } from '../../core/song';
import { pasteItems } from '../copyEntries';
import { ModuleMenu } from '../moduleMenu';
import type { NoteClipboard } from './useNoteClipboard';

/** The menu. range: the beats chosen, if any; title: what they are called; onRemove: takes the loop away, which they are. open shows it at a point of the screen,
 * beat: where it pastes, if not at their start, and node is what to draw. */
export function useRangeMenu({ range, clipboard, select, title, onRemove }: { range?: BeatRange; clipboard: NoteClipboard; select(notes: readonly Note[]): void; title: string; onRemove(): void }) {
  const [at, open] = useState<{ x: number; y: number; beat?: number } | null>(null);
  const { inRange: own, copy, cut, remove, paste } = clipboard;
  const pick = (act: string) => {
    if (act === 'select') select(own);
    else if (act === 'copy') copy(own);
    else if (act === 'cut') cut(own);
    else if (act === 'paste') paste(at!.beat ?? Math.max(0, range!.from));
    else if (act === 'unloop') onRemove();
    else if (act === 'remove') remove(own);
  };

  const disabled = !own.length;
  const node = at && range && (
    <ModuleMenu x={at.x} y={at.y} title={title} onClose={() => open(null)} onPick={pick} items={[
      { act: 'select', label: 'Select the notes', disabled, tip: 'Selects the notes that start in these beats.' },
      { act: 'copy', label: 'Copy', keys: 'Ctrl+C', disabled, tip: 'Copies the notes that start in these beats. Paste them in another place, or as a clip on a track. While notes are selected, the key means those.' },
      { act: 'cut', label: 'Cut', disabled },
      ...pasteItems('Paste here', (at.beat === undefined ? 'Adds the copied notes from the start of these beats on.' : 'Adds the copied notes from this place on.') + ' Your browser may ask you first.'),
      { act: 'remove', label: 'Delete', disabled, sep: true },
      { act: 'unloop', label: 'Remove the loop', tip: 'These beats are the loop of the whole song. This takes only the mark away, here and over the tracks. The notes stay.' },
    ]} />
  );
  return { open, node };
}
