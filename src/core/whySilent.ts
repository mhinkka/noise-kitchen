// Why nothing is heard of a track that someone plays, in words that say what to do about it. It follows the rules of trackLevels (core/song.ts).
// A pure rule; the warning is ui/silentWarning.ts.
import { groupOf } from './groups';
import { masterLine, mixLinesOf } from './mixLines';
import { masterVol, trackLevels, trackName, type Song, type Track } from './song';

const quote = (t: Track) => `“${trackName(t)}”`;
/** Whether the volume of a track is at nothing, and no line along the song moves it. */
const down = (t: Track) => t.vol <= 0 && !mixLinesOf(t).some(l => l.param === 'vol');

/** What keeps a track from being heard, or undefined if nothing does. For a track that is on: one switched off plays no notes at all. */
export function whySilent(s: Song, trackId: string): string | undefined {
  const t = s.tracks.find(x => x.id === trackId);
  if (!t) return undefined;
  const g = groupOf(s, t);
  if (t.mute) return `${quote(t)} is muted, so you do not hear what you play. Press its M to hear it.`;
  if (g?.mute) return `${quote(t)} is in the group ${quote(g)}, which is muted. Press the M of the group to hear what you play.`;
  if (trackLevels(s).find(l => l.id === trackId)?.silent) return `You do not hear ${quote(t)}, as another track is soloed. Switch off that S, or press the S of this track too.`;
  if (down(t)) return `The volume of ${quote(t)} is at 0%, so you do not hear what you play.`;
  if (g && down(g)) return `The volume of the group ${quote(g)} is at 0%, so you do not hear what you play.`;
  if (masterVol(s) <= 0 && !masterLine(s)) return 'The master volume is at 0%, so you do not hear what you play.';
  return undefined;
}
