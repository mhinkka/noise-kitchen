// Joining recordings of a track into one: which can be joined, and those that were only split, which become what they were without making a
// sound anew. The others are rendered by core/bounce.ts. Clips of notes are joined by core/joinNotes.ts. Pure rules. See decision 130.
import { isAudioClip, type AudioClip } from './audioClips';
import { updateTrack, type Clip, type Song, type Track } from './song';
import { takeCount } from './takeChoices';
import { rejoin } from './takePicking';

/** Clips of one track to join, in the order they play. */
export interface Join<C extends Clip = Clip> { track: Track; clips: C[] }

const joinsBy = <C extends Clip>(s: Song, ids: readonly string[], is: (c: Clip) => c is C): Join<C>[] =>
  s.tracks.map(track => ({ track, clips: track.clips.filter(is).filter(c => ids.includes(c.id)).sort((a, b) => a.start - b.start) })).filter(j => j.clips.length > 1);
/** The recordings to join on each track. */
export const joinsOf = (s: Song, ids: readonly string[]): Join<AudioClip>[] => joinsBy(s, ids, isAudioClip);
/** The clips of notes to join on each track. */
export const noteJoinsOf = (s: Song, ids: readonly string[]): Join[] => joinsBy(s, ids, (c): c is Clip => !isAudioClip(c));

/** Why some clips, all recordings or all notes, cannot be joined, or null. Takes of different clips do not belong together, so all but what plays would be lost. Whatever else lies in a gap between them would be buried under the one they become. */
export function whyNotJoin({ track, clips }: Join): string | null {
  if (clips.some(c => takeCount(c) > 1)) return 'Only clips with a single take can be joined. Choose the take to keep in each, and delete its other takes first.';
  const end = (c: { start: number; length: number }) => c.start + c.length, from = clips[0].start, to = Math.max(...clips.map(end)), HAIR = 1e-6;
  const between = track.clips.some(c => !clips.some(p => p.id === c.id || (p.start < end(c) - HAIR && end(p) > c.start + HAIR)) && c.start < to - HAIR && end(c) > from + HAIR);
  return between ? `Another clip lies between them. Select it too if it is ${isAudioClip(clips[0]) ? 'a recording' : 'a clip of notes'}, or move it away first.` : null;
}

/** Why some of these cannot be, or null. */
export const whyNotJoinAll = (joins: readonly Join[]): string | null => joins.map(whyNotJoin).find(Boolean) ?? null;

/** The song with recordings that were only split whole again, each under the id of its first piece; undefined if some have changed since, and must be rendered, or have takes, and cannot be joined. */
export function wholeAgain(s: Song, ids: readonly string[]): Song | undefined {
  const joins = joinsOf(s, ids).map(j => ({ ...j, one: rejoin(j.clips) }));
  if (!joins.length || joins.some(j => j.one.length > 1 || j.clips.some(c => takeCount(c) > 1))) return undefined;
  return joins.reduce((x, { track, clips, one }) => updateTrack(x, track.id, t => ({ ...t, clips: t.clips.flatMap(c => (c.id === one[0].id ? one : clips.some(p => p.id === c.id) ? [] : [c])) })), s);
}
