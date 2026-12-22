// What the piano roll's bar says of a clip that follows the chords: whether they move its notes now, and a button that keeps them as they are heard.
import type { Harmony } from '../../core/chordFollow';
import { followClips, followText, isMoved } from '../../core/followClips';
import type { Clip } from '../../core/song';
import type { SongEdits } from '../tracks/songEdits';

/** The note, with its button while there is something to write down. clip: as it is written; harmony: what it follows. */
export function FollowNote({ clip, harmony, edits }: { clip: Clip; harmony?: Harmony; edits: SongEdits }) {
  const moved = isMoved(clip, harmony);
  return (
    <span className="roll-follow">
      <span data-tip-title="Follows the chords" data-tip={`This clip ${followText(clip.follow!.way)}. You see its notes as they are heard${clip.loop ? ' the first time round' : ''}, and may edit them so.`}>
        ♪ {moved ? 'Moved by the chords' : 'Follows the chords'}
      </span>
      {moved && <button onClick={() => edits.change(s => followClips(s, [clip.id], null), 'Wrote down the notes of a clip as heard')}
        data-tip="Keeps the notes as they are heard now. The clip then no longer follows the chords.">Write these notes down</button>}
    </span>
  );
}
