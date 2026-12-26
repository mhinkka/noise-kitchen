// The ♪ on a clip that follows the chords of the song, on the timeline and in the recording editor.
import { followText, followWay } from '../../core/followClips';
import type { Clip } from '../../core/song';

/** The mark, or nothing on a clip that does not follow. */
export function FollowMark({ clip }: { clip: Clip }) {
  const way = followWay(clip);
  return way ? <i className="tl-follow" aria-hidden="true" data-tip-title="Follows the chords" data-tip={`This ${clip.audio ? 'recording' : 'clip'} ${followText(way)}: change a chord, and its notes ${clip.audio ? 'are bent' : 'move'} along. Right-click it to choose how, or to stop.`}>♪</i> : null;
}
