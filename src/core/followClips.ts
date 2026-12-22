// Switching on and off that clips follow the chords of the song. How their notes move is in core/chordFollow.ts.
import { chordsUnder, FOLLOW_WAYS, heardPitches, settled, type FollowWay, type Harmony } from './chordFollow';
import { mergedClip } from './clipOverlap';
import { putClip, type Clip, type Song, type Track } from './song';
import { harmonyOf, playsDrums } from './songPlayback';
import { placedClips } from './timeline';

/** Whether a clip can begin to follow: it plays notes with pitches, over at least one chord. */
export const canFollow = (s: Song, t: Track, c: Clip) =>
  c.kind === 'notes' && !!s.chords && chordsUnder(c, s.chords).some(x => x.kind !== 'none') && !playsDrums(t.instrument);

/** Whether a clip is heard in any of its rounds, or any later one, with other pitches than some. */
function heardOtherwise(c: Clip, h: Harmony | undefined, pitches: readonly number[] | undefined, from = 0): boolean {
  if (!pitches || !h) return false;
  for (let at = from; at < c.length; at += c.loop ?? c.length) if (heardPitches(c, c.start + at, h)?.some((p, i) => p !== pitches[i])) return true;
  return false;
}

/** Whether the chords move any note of a clip now, in any of its rounds. harmony: what it follows, from harmonyOf. */
export const isMoved = (c: Clip, harmony: Harmony | undefined) => !!c.follow && heardOtherwise(c, harmony, c.notes.map(n => n.pitch));

/** Whether a repeating clip is heard differently in one of its later rounds than in the first. */
const roundsDiffer = (c: Clip, h: Harmony | undefined) => !!c.loop && heardOtherwise(c, h, heardPitches(c, c.start, h), c.loop);

/** A clip that no longer follows, with its notes as they are heard: all its rounds written out, if they are not all alike. */
function writtenDown(s: Song, t: Track, c: Clip): Clip {
  const h = harmonyOf(s, t), { follow: _gone, ...clip } = roundsDiffer(c, h) ? mergedClip([c], h) : settled(c, h);
  return clip;
}

/**
 * The song with some clips following the chords in a way, or null for not. Beginning to follow changes nothing heard in the first round of
 * a clip, and neither does stopping. Another way moves the notes from the same chords as before, so that both can be compared.
 */
export function followClips(s: Song, ids: readonly string[], way: FollowWay | null): Song {
  return placedClips(s, ids).reduce((out, { trackId, clip }) => {
    const t = s.tracks.find(x => x.id === trackId)!;
    if (!way) return clip.follow ? putClip(out, trackId, writtenDown(s, t, clip)) : out;
    if (clip.follow) return clip.follow.way === way ? out : putClip(out, trackId, { ...clip, follow: { ...clip.follow, way } });
    return canFollow(s, t, clip) ? putClip(out, trackId, { ...clip, follow: { way, over: chordsUnder(clip, s.chords) } }) : out;
  }, s);
}

/** What a clip that follows does, in words for the user. */
export const followText = (way: FollowWay) => `follows the chords (${FOLLOW_WAYS[way]})`;
