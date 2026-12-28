// Moving the beats chosen in the piano roll, by a drag of them on the bar numbers: the notes in them go along, and both are one undo step. See decision 189.
import { replaceNotes, shiftNotes } from '../../core/notes';
import { withRange, type BeatRange } from '../../core/passage';
import type { Clip, Note } from '../../core/song';
import { notesLabel } from '../../core/undoLabels';
import type { RangeMover } from '../passage/passageRuler';
import type { PassageControls } from '../passage/usePassage';
import type { Draft, SongEdits } from '../tracks/songEdits';
import type { NotesControls } from './useNotes';

/** Gives what moves the chosen beats. inRange: the notes in them; those of them that are selected go along, or all if none is. What is selected stays so. */
export function rangeDrag({ clip, range, inRange, notes, passage, draft, edits }: {
  clip: Clip; range: BeatRange; inRange: readonly Note[]; notes: NotesControls; passage: Pick<PassageControls, 'preview'>; draft: Draft; edits: SongEdits;
}): RangeMover {
  const was = notes.selected, picked = inRange.filter(n => was.includes(n)), own = picked.length ? picked : inRange;
  const moved = (to: BeatRange) => shiftNotes(own, to.from - range.from, 0);
  const back = () => { passage.preview(null); draft.preview(null); };
  return {
    preview: to => {
      if (!to) { back(); notes.select(was); return; }
      passage.preview(to);
      const into = moved(to);
      notes.preview(own, into, picked.length ? into : was);
    },
    commit: to => {
      back();
      if (to.from === range.from) { notes.select(was); return; }
      const into = moved(to);
      edits.change(s => withRange(replaceNotes(s, clip.id, own, into), clip, to), own.length ? `${notesLabel('Moved', own.length)} with the chosen beats` : 'Moved the chosen beats');
      notes.select(picked.length ? into : was);
    },
  };
}
