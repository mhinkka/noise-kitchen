// Ducking between tracks: a track gets softer whenever another sounds, such as a bass under the kick drum, and swells back after it. Pure rules: which
// tracks can be listened to, and what is kept with the track that ducks (Track.duck). The engine listens to a track before its volume, pan and own
// ducking (audio/trackBus.ts), so sound never goes round in a circle, and one turned down to nothing still ducks others. See decision 114.
import { isGroup, groupOf } from './groups';
import { clamp } from './params';
import { isEffectTrack } from './sends';
import type { Song, Track } from './song';
import { flatten } from './subpatch';

/** How a track ducks. by: the id of the track it ducks under; depth: how much softer it gets, in dB; release: how long it takes to swell back, in seconds; low: whether only low sounds count, such as a kick drum. */
export interface Duck { by: string; depth: number; release: number; low?: boolean }

/** The least and the most a track ducks, in dB, and how long it may take to come back, in seconds. */
export const DUCK_DEPTH = { min: 1, max: 24, usual: 9 }, DUCK_RELEASE = { min: 0.05, max: 1, usual: 0.2 };

/** Whether others can duck under a track: one that plays by itself. What a group or an effect track plays may come from the very track that would duck. */
export const canDuckOthers = (t: Track) => !isGroup(t) && !isEffectTrack(t);

/** The tracks that one can duck under, from the top. */
export const duckSources = (s: Pick<Song, 'tracks'>, t: Pick<Track, 'id'>): Track[] => s.tracks.filter(x => x.id !== t.id && canDuckOthers(x));

/** The ducking of a song as its views show it. sources: the tracks that others can duck under; under: those that duck under a track, by its id. */
export interface Ducks { sources: readonly Track[]; under: ReadonlyMap<string, readonly Track[]> }

/** Which tracks of a song can be ducked under, and which duck under which. */
export function ducksOf(s: Pick<Song, 'tracks'>): Ducks {
  const under = new Map<string, Track[]>();
  for (const t of s.tracks) {
    const by = duckSource(s, t);
    if (by) under.set(by.id, [...(under.get(by.id) ?? []), t]);
  }
  return { sources: s.tracks.filter(canDuckOthers), under };
}

/** The ducking a track starts with under another: only its low sounds count if it has a kick drum. */
export const usualDuck = (source: Track): Duck => ({
  by: source.id, depth: DUCK_DEPTH.usual, release: DUCK_RELEASE.usual, ...(flatten(source.instrument).modules.some(m => m.type === 'kit' || m.type === 'kick') ? { low: true } : {}),
});

/** The numbers of a ducking brought into range. */
const tidy = ({ by, depth, release, low }: Duck): Duck =>
  ({ by, depth: clamp(depth, DUCK_DEPTH.min, DUCK_DEPTH.max), release: clamp(release, DUCK_RELEASE.min, DUCK_RELEASE.max), ...(low ? { low: true } : {}) });

/** The song with a track ducking in this way, or for undefined not at all. */
export const setDuck = (s: Song, id: string, duck: Duck | undefined): Song => ({
  ...s, tracks: s.tracks.map(t => {
    if (t.id !== id) return t;
    const { duck: _was, ...rest } = t;
    return duck ? { ...rest, duck: tidy(duck) } : rest;
  }),
});

/** The track that one ducks under, if it is there and can be listened to. */
export const duckSource = (s: Pick<Song, 'tracks'>, t: Track): Track | undefined => (t.duck ? duckSources(s, t).find(x => x.id === t.duck!.by) : undefined);

/** How a track ducks now: not at all under one that is muted or off, itself or by its group. A solo changes nothing, so that a track by itself sounds as it does in the mix. */
export function duckOf(s: Pick<Song, 'tracks'>, t: Track): Duck | undefined {
  const by = duckSource(s, t), group = by && groupOf(s, by);
  return by && ![by, group].some(x => x?.mute || x?.off) ? t.duck : undefined;
}

/** A track as it is needed only for others to duck under: silent, and by itself. */
export function asDuckSource({ group: _group, sends: _sends, duck: _duck, auto: _auto, mute: _mute, solo: _solo, ...t }: Track): Track { return { ...t, vol: 0 }; }

/** Ducking read back, with the id of its track as the song now has it; see sanitizeSends. */
export function sanitizeDuck(x: unknown, rename: (id: string) => string | undefined): Duck | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const { by, depth, release, low } = x as Record<string, unknown>, to = typeof by === 'string' ? rename(by) : undefined;
  const number = (v: unknown, usual: number) => (typeof v === 'number' && Number.isFinite(v) ? v : usual);
  return to === undefined ? undefined : tidy({ by: to, depth: number(depth, DUCK_DEPTH.usual), release: number(release, DUCK_RELEASE.usual), low: low === true });
}
