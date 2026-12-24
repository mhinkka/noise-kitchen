// What the piano roll's bar says of a linked clip: how many others change along with it, and a button that lets it go its own way.
import { linkedTo, unlinkClips } from '../../core/clipLinks';
import type { Clip, Song } from '../../core/song';
import type { SongEdits } from '../tracks/songEdits';

/** The note and its button. */
export function LinkNote({ song, clip, edits }: { song: Song; clip: Clip; edits: SongEdits }) {
  const others = linkedTo(song, clip).length;
  return (
    <span className="roll-follow">
      <span data-tip-title="Linked" data-tip={`What you change here changes in ${others === 1 ? 'one other clip' : `${others} other clips`} too: their notes, lanes and repeats stay the same as these.`}>⧉ Linked with {others}</span>
      <button onClick={() => edits.change(s => unlinkClips(s, [clip.id]), 'Unlinked a clip')} data-tip="Lets this clip change by itself from now on. Its notes stay as they are.">Unlink</button>
    </span>
  );
}
