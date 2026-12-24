// Shared effects: an effect track is one whose instrument starts from RETURN, which brings in the sound other tracks send it. One reverb
// or echo then serves many tracks, in place of one each. A track sends some of its sound, after its volume and pan, to each effect track
// by a level of its own (Track.sends). Pure rules only; the engine wires the sends (audio/trackBus.ts) and the track heads show them.
import { sanitizeDuck } from './ducking';
import { flatten } from './subpatch';
import type { Song, Track } from './song';
import type { Patch } from './types';

/** The module type that brings what is sent into an effect track's instrument. */
export const RETURN = 'return' as const;

/** The loudest a track sends: all of its sound, as it leaves its channel strip. */
export const MAX_SEND = 1;

/** Whether an instrument holds RETURN anywhere, inside sub-patches too, which makes its track an effect track. Remembered per instrument object. */
export function takesSends(p: Patch): boolean {
  let known = seen.get(p);
  if (known === undefined) seen.set(p, (known = flatten(p).modules.some(m => m.type === RETURN)));
  return known;
}
const seen = new WeakMap<Patch, boolean>();

/** Whether a track is an effect track, which other tracks send to. A group takes its own tracks' sound instead (core/groups.ts). */
export const isEffectTrack = (t: Track) => !t.isGroup && takesSends(t.instrument);

/** The effect tracks of a song, in order from the top. */
export const effectTracks = (s: Song) => s.tracks.filter(isEffectTrack);

/**
 * What a track sends, by effect track: only to tracks of the song that are effect tracks, other than itself, and never from an effect
 * track, so that sound cannot go round in a circle. A group for the same reason sends only to effect tracks that are in no group.
 */
export function sendsOf(s: Song, t: Track): { to: string; gain: number }[] {
  if (!t.sends || isEffectTrack(t)) return [];
  const effects = new Set(effectTracks(s).filter(x => canSendTo(t, x)).map(x => x.id));
  return Object.entries(t.sends).filter(([to, gain]) => gain > 0 && effects.has(to)).map(([to, gain]) => ({ to, gain }));
}

/** Whether a track may send to an effect track (see sendsOf). */
export const canSendTo = (t: Pick<Track, 'id' | 'isGroup'>, effect: Pick<Track, 'id' | 'group'>) => effect.id !== t.id && !(t.isGroup && effect.group !== undefined);

/** The song with a track sending to an effect track at a level, 0 to MAX_SEND; 0 takes the send away. */
export function setSend(s: Song, trackId: string, to: string, gain: number): Song {
  const level = Math.min(MAX_SEND, Math.max(0, gain));
  return {
    ...s, tracks: s.tracks.map(t => {
      if (t.id !== trackId) return t;
      const { [to]: _old, ...others } = t.sends ?? {};
      const sends = level > 0 ? { ...others, [to]: level } : others;
      const { sends: _was, ...rest } = t;
      return Object.keys(sends).length ? { ...rest, sends } : rest;
    }),
  };
}

/**
 * Sends read back, with the ids of their tracks as the song now has them: rename maps an id as it was saved to the one kept, and
 * gives undefined for a track the song no longer has. Levels out of range are brought in, and others dropped.
 */
export function sanitizeSends(x: unknown, rename: (id: string) => string | undefined): Record<string, number> | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined;
  const out: Record<string, number> = {};
  for (const [id, v] of Object.entries(x)) {
    const to = rename(id);
    if (to !== undefined && typeof v === 'number' && Number.isFinite(v) && v > 0) out[to] = Math.min(MAX_SEND, v);
  }
  return Object.keys(out).length ? out : undefined;
}

/** Tracks whose ids are changed: their sends, the tracks they duck under and the groups they are in name the new ids, and those of a track not in `ids` go. */
export function withRenamedTracks<T extends Track>(tracks: readonly T[], ids: ReadonlyMap<string, string>): T[] {
  return tracks.map(t => {
    if (!t.sends && !t.duck && t.group === undefined) return t;
    const { sends: _old, duck: _duck, group: was, ...rest } = t, duck = sanitizeDuck(t.duck, id => ids.get(id)), sends = sanitizeSends(t.sends, id => ids.get(id)), group = was === undefined ? undefined : ids.get(was);
    return { ...rest, ...(sends ? { sends } : {}), ...(duck ? { duck } : {}), ...(group ? { group } : {}) } as T;
  });
}

/** The song without any send to a track, and with none ducking under it, for when that track goes. */
export function withoutSendsTo(song: Song, id: string): Song {
  const s = song.tracks.some(t => t.duck?.by === id) ? { ...song, tracks: song.tracks.map(t => { if (t.duck?.by !== id) return t; const { duck: _duck, ...rest } = t; return rest; }) } : song;
  if (!s.tracks.some(t => t.sends && id in t.sends)) return s;
  return { ...s, tracks: s.tracks.map(t => (t.sends && id in t.sends ? setSend(s, t.id, id, 0).tracks.find(x => x.id === t.id)! : t)) };
}
