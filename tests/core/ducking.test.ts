// Ducking between tracks: which can be listened to, what stays of it as tracks come and go, and that a track by itself ducks as in the mix.
import { describe, expect, it } from 'vitest';
import { DUCK_DEPTH, duckOf, ducksOf, duckSources, setDuck, usualDuck } from '../../src/core/ducking';
import { makeGroup } from '../../src/core/groupTrack';
import { setSend } from '../../src/core/sends';
import { addTrack, duplicateTrack, makeClip, mixTrack, pasteTrack, putClip, removeTrack, sanitizeSong, songFromPatch, trackLevels, type Song } from '../../src/core/song';
import { compactSong, expandSong, freshSong, heardAlone, heardTracks, stemsOf } from '../../src/core/songShare';
import { build } from '../../src/presetKit';
import { voicePatch } from '../fixtures';

const kit = () => build([['kit', 'kit'], ['out', 'audio']], 'kit.l>out.l kit.r>out.r');
const hall = () => build([['ret', 'return'], ['rev', 'plate'], ['out', 'audio']], 'ret.l>rev.l ret.r>rev.r rev.l>out.l rev.r>out.r');
/** Drums, a bass that ducks under them, and a hall. */
function mixed() {
  let s: Song = addTrack(addTrack(songFromPatch(kit()), voicePatch()), hall());
  const [drums, bass, fx] = s.tracks.map(t => t.id);
  for (const id of [drums, bass]) s = putClip(s, id, makeClip(0, 4, [{ pitch: 36, start: 0, length: 1, vel: 1 }]));
  s = setDuck(s, bass, usualDuck(s.tracks[0]));
  return { s, drums, bass, fx, duck: s.tracks[1].duck! };
}
const by = (s: Song) => s.tracks.map(t => t.duck?.by);

describe('ducking', () => {
  it('listens to tracks that play by themselves, and only to their low sounds if they have a kick drum', () => {
    const { s, drums, bass, fx, duck } = mixed(), grouped = makeGroup(s, drums, ['#000000']);
    expect(duckSources(s, s.tracks[2]).map(t => t.id)).toEqual([drums, bass]);
    expect(duckSources(grouped, { id: fx }).map(t => t.id)).toEqual([drums, bass]);
    expect(duck).toMatchObject({ by: drums, low: true });
    expect(usualDuck(s.tracks[1])).not.toHaveProperty('low');
    expect(setDuck(s, bass, { ...duck, depth: 99 }).tracks[1].duck!.depth).toBe(DUCK_DEPTH.max);
    expect(setDuck(s, bass, undefined).tracks[1]).not.toHaveProperty('duck');
    expect(duckOf(s, { ...s.tracks[1], duck: { ...duck, by: fx } })).toBeUndefined();
  });

  it('stops while the other track is muted or off, itself or by its group, but not for a solo or a volume of nothing', () => {
    const { s, drums, bass, duck } = mixed(), now = (x: Song) => trackLevels(x).find(l => l.id === bass)!.duck;
    expect(now(s)).toEqual(duck);
    expect(now(mixTrack(s, drums, { mute: true }))).toBeUndefined();
    expect(now(mixTrack(s, drums, { off: true }))).toBeUndefined();
    expect(now(mixTrack(s, drums, { vol: 0 }))).toEqual(duck);
    expect(now(mixTrack(s, bass, { solo: true }))).toEqual(duck);
    const grouped = makeGroup(s, drums, ['#000000']), g = grouped.tracks.find(t => t.isGroup)!;
    expect(now(grouped)).toEqual(duck);
    expect(now(mixTrack(grouped, g.id, { mute: true }))).toBeUndefined();
  });

  it('names the right track after copying, saving, sharing and deleting', () => {
    const { s, drums, bass, duck } = mixed(), fresh = freshSong(s);
    expect(by(fresh)).toEqual([undefined, fresh.tracks[0].id, undefined]);
    expect(by(expandSong(JSON.parse(JSON.stringify(compactSong(s))))!)).toEqual([undefined, 'track-1', undefined]);
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(by(duplicateTrack(s, bass))).toEqual([undefined, drums, drums, undefined]);
    expect(by(removeTrack(s, drums))).toEqual([undefined, undefined]);
    // Pasted into another song, there is nothing there to listen to
    expect(by(pasteTrack(songFromPatch(voicePatch()), s.tracks[1], ''))).toEqual([undefined, undefined]);
    const raw = JSON.parse(JSON.stringify(s));
    raw.tracks[0].id = 'bad id!';
    raw.tracks[1].duck = { by: 'bad id!', depth: 'x', release: 9 };
    const back = sanitizeSong(raw)!;
    expect(back.tracks[1].duck).toEqual({ by: back.tracks[0].id, depth: DUCK_DEPTH.usual, release: 1 });
    raw.tracks[1].duck = { ...duck, by: 'nowhere' };
    expect(sanitizeSong(raw)!.tracks[1]).not.toHaveProperty('duck');
  });

  it('tells which tracks duck under which, those that cannot any more left out', () => {
    const { s, drums, bass } = mixed(), names = (x: Song) => [...ducksOf(x).under].map(([id, by]) => [id, by.map(t => t.id)]);
    expect(names(s)).toEqual([[drums, [bass]]]);
    expect(ducksOf(s).sources.map(t => t.id)).toEqual([drums, bass]);
    expect(names(removeTrack(s, drums))).toEqual([]);
  });

  it('takes the other track along, silent, into a stem and wherever a track is heard by itself', () => {
    const { s, drums, bass, fx } = mixed();
    const [own, listened, ...rest] = heardAlone(setSend(s, drums, fx, 1), [bass]);
    expect([own.id, listened.id, listened.vol, listened.sends, rest]).toEqual([bass, drums, 0, undefined, []]);
    expect(heardTracks({ ...s, tracks: [own, listened] }).map(t => t.id)).toEqual([bass]);
    expect(stemsOf(s).map(x => trackLevels(x.song).map(l => [l.id, l.gain]))).toEqual([[[drums, 1]], [[bass, 1], [drums, 0]]]);
    // Both together, it is there as it is
    expect(heardAlone(s, [bass, drums]).map(t => t.vol)).toEqual([1, 1]);
    // Under a track that is muted it does not duck, and so must not by itself
    expect(heardAlone(mixTrack(s, drums, { mute: true }), [bass]).map(t => [t.id, t.duck])).toEqual([[bass, undefined]]);
  });
});
