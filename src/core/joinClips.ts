// Joining recordings of a track into one: which can be joined, and those that were only split, which become what they were without making a
// sound anew. The others are rendered by core/bounce.ts. Pure rules. See decision 130.
import { isAudioClip, type AudioClip } from './audioClips';
import { updateTrack, type Song, type Track } from './song';
import { rejoin } from './takePicking';

/** The recordings to join on each track, in the order they play. */
export const joinsOf = (s: Song, ids: readonly string[]): { track: Track; clips: AudioClip[] }[] =>
  s.tracks.map(track => ({ track, clips: track.clips.filter(isAudioClip).filter(c => ids.includes(c.id)).sort((a, b) => a.start - b.start) })).filter(j => j.clips.length > 1);

/** Why some recordings cannot be joined, or null. Whatever else lies in a gap between them would be buried under the one they become. */
export function whyNotJoin({ track, clips }: { track: Track; clips: readonly AudioClip[] }): string | null {
  const end = (c: { start: number; length: number }) => c.start + c.length, from = clips[0].start, to = Math.max(...clips.map(end)), HAIR = 1e-6;
  const between = track.clips.some(c => !clips.some(p => p.id === c.id || (p.start < end(c) - HAIR && end(p) > c.start + HAIR)) && c.start < to - HAIR && end(c) > from + HAIR);
  return between ? 'Another clip lies between them. Select it too if it is a recording, or move it away first.' : null;
}

/** The song with recordings that were only split whole again, each under the id of its first piece; undefined if some have changed since, and must be rendered. */
export function wholeAgain(s: Song, ids: readonly string[]): Song | undefined {
  const joins = joinsOf(s, ids).map(j => ({ ...j, one: rejoin(j.clips) }));
  if (!joins.length || joins.some(j => j.one.length > 1)) return undefined;
  return joins.reduce((x, { track, clips, one }) => updateTrack(x, track.id, t => ({ ...t, clips: t.clips.flatMap(c => (c.id === one[0].id ? one : clips.some(p => p.id === c.id) ? [] : [c])) })), s);
}
