// The fades of recordings: how loud a piece is at each moment, where two pieces play as one, and crossfades.
import { describe, expect, it } from 'vitest';
import { audioStarting, sanitizeTake, withGainDb, type AudioPiece } from '../../src/core/audioClips';
import { EDGE, fadesOf, gainPoints, withFades, type GainPoint } from '../../src/core/clipFades';
import { crossfadeOverlaps, overlapWays } from '../../src/core/clipOverlap';
import { putClip, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { secondsBetween, type Tempo } from '../../src/core/songTime';
import { resizeClip } from '../../src/core/timeline';
import { voicePatch } from '../fixtures';

const take = (id: string, start: number, length: number, more: Partial<NonNullable<Clip['audio']>> = {}, loop?: number): Clip =>
  ({ id, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-a', at: 0, secs: 60, ...more }, ...(loop ? { loop } : {}) });
/** A beat is a second, until beat 3, from where it is half of one. */
const CHANGING: Tempo = { bpm: 60, tempos: [{ beat: 3, bpm: 120 }] };
const T60: Tempo = { bpm: 60 };

/** The gain at a time after the start of the sound, 0 outside it. */
function gainAt(points: readonly GainPoint[], x: number): number {
  const i = points.findIndex(p => p[0] >= x);
  if (x < 0 || i < 0) return 0;
  if (!i) return points[0][1];
  const [x0, g0] = points[i - 1], [x1, g1] = points[i];
  return g0 + ((g1 - g0) * (x - x0)) / (x1 - x0);
}
/** The points of a piece whose recording is a minute long. */
const pointsOf = (p: AudioPiece, t: Tempo, late = 0) =>
  gainPoints(p, { late, length: secondsBetween(t, p.start, p.end), offset: p.offset + late, rest: 60 - p.offset - late });

describe('fades', () => {
  it('are kept through storage, and shortened in proportion when the clip is too short for both', () => {
    expect(sanitizeTake({ sample: 'smp-a', at: 0, secs: 5, fadeIn: 1, fadeOut: 2 })).toEqual({ sample: 'smp-a', at: 0, secs: 5, fadeIn: 1, fadeOut: 2 });
    expect(sanitizeTake({ sample: 'smp-a', at: 0, secs: 5, fadeIn: -1, fadeOut: 'x' })).toEqual({ sample: 'smp-a', at: 0, secs: 5 });
    const c = take('a', 0, 8, { fadeIn: 2, fadeOut: 4 });
    expect(fadesOf(c, T60)).toEqual({ in: 2, out: 4 });
    expect(fadesOf(resizeClip(c, 'end', 3), T60)).toEqual({ in: 1, out: 2 });
    expect(withFades(c, { in: 0 }).audio).toEqual({ sample: 'smp-a', at: 0, secs: 60, fadeOut: 4 });
    expect(withFades(c, { in: 2 })).toBe(c);
  });

  it('rise and fall with the clip, also over a tempo change, and from the middle when the song starts there', () => {
    const c = take('a', 1, 6, { fadeIn: 1, fadeOut: 2, gain: 0.5 }); // 2 s, then 2 s: 4 s in all
    const [whole] = audioStarting([c], 0, 8, CHANGING, false), p = pointsOf(whole, CHANGING);
    expect(gainAt(p, 0)).toBe(0);
    expect(gainAt(p, 0.5)).toBeCloseTo(0.5 * Math.SQRT1_2, 2);
    expect(gainAt(p, 1.5)).toBeCloseTo(0.5, 5);
    expect(gainAt(p, 3)).toBeCloseTo(0.5 * Math.SQRT1_2, 2);
    expect(p[p.length - 1]).toEqual([4, 0]);
    // From beat 1.5, half a second in, but for the few milliseconds in which it comes
    const [middle] = audioStarting([c], 1.5, 8, CHANGING, true), q = pointsOf(middle, CHANGING);
    for (const x of [0.01, 0.3, 1, 2.5, 3.4]) expect(gainAt(q, x)).toBeCloseTo(gainAt(p, x + 0.5), 2);
    // The same when it starts late
    for (const x of [0.01, 0.3, 2.5]) expect(gainAt(pointsOf(whole, CHANGING, 0.5), x)).toBeCloseTo(gainAt(p, x + 0.5), 2);
  });

  it('are at the ends of a repeating clip, not in every round', () => {
    const rounds = audioStarting([take('a', 0, 6, { fadeIn: 3, fadeOut: 1 }, 2)], 0, 6, T60, false).map(p => pointsOf(p, T60));
    expect(rounds).toHaveLength(3);
    expect(gainAt(rounds[0], 1)).toBeCloseTo(0.5, 2);
    expect(gainAt(rounds[1], 0)).toBeCloseTo(Math.sin(Math.PI / 3), 2);
    expect(gainAt(rounds[1], 1.5)).toBeCloseTo(1, 5);
    expect(gainAt(rounds[2], 1.5)).toBeCloseTo(Math.SQRT1_2, 2);
  });

  it('leave a recording without them as it was: its attack whole, and only a cut end softened', () => {
    const p = pointsOf(audioStarting([take('a', 0, 2)], 0, 1, T60, false)[0], T60);
    expect(p[0]).toEqual([0, 1]);
    expect(p[p.length - 1]).toEqual([2, 0]);
    expect(gainAt(p, 2 - EDGE)).toBeCloseTo(1, 6);
    expect(gainPoints(audioStarting([take('a', 0, 2)], 0, 1, T60, false)[0], { late: 2, length: 2, offset: 2, rest: 58 })).toEqual([]);
  });
});

describe('parts of one recording that follow each other', () => {
  const c = take('a', 1, 6), left = resizeClip(c, 'end', 4), right = { ...resizeClip(c, 'start', 4), id: 'b' };
  const play = (clips: Clip[], from = 0, jump = false) => audioStarting(clips, from, 10, CHANGING, jump);

  it('are together as loud as the whole all the time, across a tempo change', () => {
    const [a, b] = play([left, right]), pa = pointsOf(a, CHANGING), pb = pointsOf(b, CHANGING), cut = secondsBetween(CHANGING, 1, 4);
    expect([a.joinIn, a.joinOut, b.joinIn, b.joinOut]).toEqual([false, true, true, false]);
    for (let x = cut - 0.01; x < cut + 0.01; x += 0.0005) expect(gainAt(pa, x) + gainAt(pb, x - cut)).toBeCloseTo(1, 6);
  });

  it('are apart when one moved, plays another sound, or fades there', () => {
    const joined = (l: Clip, r: Clip) => play([l, r])[0].joinOut;
    expect(joined(left, right)).toBe(true);
    expect(joined(left, { ...right, start: 4.01 })).toBe(false);
    expect(joined(left, { ...right, audio: { ...right.audio!, at: -2.9 } })).toBe(false);
    expect(joined(left, { ...right, audio: { ...right.audio!, sample: 'smp-b' } })).toBe(false);
    expect(joined(withFades(left, { out: 0.1 }), right)).toBe(false);
    expect(joined(left, withFades(right, { in: 0.1 }))).toBe(false);
    // Another gain is still the same sound: it goes over from one to the other
    expect(joined(left, withGainDb(right, -6))).toBe(true);
  });

  it('do not go on from a clip that did not play, as after a jump to the cut', () => {
    expect(play([left, right], 4, true)[0]).toMatchObject({ clip: 'b', joinIn: false });
  });
});

describe('recordings that overlap', () => {
  const song = (...clips: Clip[]): Song => { const s = songFromPatch(voicePatch()); return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), { ...s, ...CHANGING } as Song); };

  it('fade into each other for as long as they overlap, in seconds', () => {
    const s = song(take('a', 0, 4), take('b', 2, 6));
    expect(overlapWays(s, ['b'])).toEqual({ merge: false, takes: true, crossfade: true, keep: false });
    const [a, b] = crossfadeOverlaps(s, ['b']).tracks[0].clips;
    expect(a.audio).toMatchObject({ fadeOut: 1.5 });
    expect(b.audio).toMatchObject({ fadeIn: 1.5 });
    expect(a.audio).not.toHaveProperty('fadeIn');
  });

  it('are left alone when one is within the other, or none of them was put on top', () => {
    const within = song(take('a', 0, 8), take('b', 2, 2));
    expect(crossfadeOverlaps(within, ['b'])).toBe(within);
    expect(overlapWays(song(take('a', 0, 4), take('b', 2, 6)), ['x']).crossfade).toBe(false);
  });
});
