// Takes: recordings laid over each other become choices of one clip, and parts of each can be picked, without gaps and without losing any.
import { describe, expect, it } from 'vitest';
import { audioStarting, isAudioClip, sanitizeTake, songTakes, type AudioTake } from '../../src/core/audioClips';
import { withBpm } from '../../src/core/audioTime';
import { recordedClips } from '../../src/core/recordedTake';
import { sampleUses } from '../../src/core/sampleUse';
import { putClip, sanitizeSong, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { secondsBetween } from '../../src/core/songTime';
import { choiceCount, choiceNow, takesIn, withChoice, withoutSpares } from '../../src/core/takeChoices';
import { canStack, pickTake, putTake, stackTakes } from '../../src/core/takePicking';
import { shownBins } from '../../src/ui/tracks/clipWave';
import { voicePatch } from '../fixtures';

/** A beat lasts a second. */
const empty: Song = { ...songFromPatch(voicePatch()), bpm: 60 };
const id = empty.tracks[0].id;
const rec = (name: string, start: number, length: number, more: Partial<AudioTake> = {}): Clip =>
  ({ id: name, kind: 'audio', start, length, notes: [], audio: { sample: `smp-${name}`, at: 0, secs: length, ...more } });
const clipsOf = (s: Song) => [...s.tracks[0].clips].sort((a, b) => a.start - b.start);
/** Which recording is heard at a beat, and which second of it. */
const heard = (s: Song, beat: number) => {
  const all = audioStarting(clipsOf(s), beat, beat + 0.01, s, true);
  return all.map(p => `${p.sample.slice(4)}@${+(p.offset + secondsBetween(s, p.start, beat)).toFixed(3)}`).join(' + ');
};
const shape = (s: Song) => clipsOf(s).map(c => [c.start, c.length, choiceNow(c.audio!) + 1, choiceCount(c.audio!)]);

describe('takes of one place', () => {
  const two = putTake(putTake(empty, id, [rec('a', 0, 8)]), id, [rec('b', 2, 4)]);

  it('are made by recording over a recording, which plays on around the new one', () => {
    expect(shape(two)).toEqual([[0, 2, 1, 1], [2, 4, 2, 2], [6, 2, 1, 1]]);
    expect([1, 3, 7].map(b => heard(two, b))).toEqual(['a@1', 'b@1', 'a@7']);
    expect(heard(pickTake(two, id, 0, { from: 2, to: 6 }), 3)).toBe('a@3');
    expect(new Set(clipsOf(two).map(c => c.id)).size).toBe(3);
  });

  it('add up, each piece knowing the takes that are there', () => {
    const three = putTake(two, id, [rec('c', 4, 6)]);
    expect(shape(three)).toEqual([[0, 2, 1, 1], [2, 2, 2, 2], [4, 2, 3, 3], [6, 2, 2, 2], [8, 2, 1, 1]]);
    expect([0, 1, 2].map(k => heard(pickTake(three, id, k, { from: 0, to: 99 }), 5))).toEqual(['a@5', 'b@3', 'c@1']);
  });

  it('go on into each other where they meet, without a gap', () => {
    const joins = audioStarting(clipsOf(two), 0, 8, two, false).map(p => [p.joinIn, p.joinOut]);
    expect(joins).toEqual([[false, true], [true, true], [true, false]]);
  });

  it('are left alone where recordings only touch, repeat, or are notes', () => {
    const next = putTake(putTake(empty, id, [rec('a', 0, 4)]), id, [rec('b', 3.95, 4)]);
    expect(shape(next)).toEqual([[0, 4, 1, 1], [3.95, 4, 1, 1]]);
    const loops = putClip(putClip(empty, id, { ...rec('a', 0, 8), loop: 2 }), id, rec('b', 2, 2));
    expect([canStack(loops, ['b']), stackTakes(loops, ['b'])]).toEqual([false, loops]);
  });
});

describe('picking parts of takes', () => {
  /** Three rounds of four seconds over beats 4 to 8, of which the last plays. */
  const looped = putTake(empty, id, recordedClips(empty, { beat: 4, secs: 12, loop: { from: 4, to: 8 } }, 'smp-r'));

  it('cuts the clip where the pick begins and ends, and keeps every take in each piece', () => {
    expect(shape(looped)).toEqual([[4, 4, 3, 3]]);
    const s = pickTake(looped, id, 0, { from: 5, to: 6 });
    expect(shape(s)).toEqual([[4, 1, 3, 3], [5, 1, 1, 3], [6, 2, 3, 3]]);
    expect([4.5, 5.5, 7].map(b => heard(s, b))).toEqual(['r@8.5', 'r@1.5', 'r@11']);
    expect(audioStarting(clipsOf(s), 4, 8, s, false).slice(1).every(p => p.joinIn)).toBe(true);
    // Every place of a take is still there to pick
    for (let k = 0; k < 3; k++) expect(heard(pickTake(s, id, k, { from: 0, to: 99 }), 7)).toBe(`r@${3 + 4 * k}`);
  });

  it('puts pieces together again that play the same take', () => {
    const s = pickTake(looped, id, 0, { from: 5, to: 6 }), back = pickTake(s, id, 2, { from: 4.5, to: 6.5 });
    expect(shape(back)).toEqual([[4, 4, 3, 3]]);
    expect(back.tracks[0].clips[0].id).toBe(looped.tracks[0].clips[0].id);
    // Moving a seam: the pick grows into what follows
    expect(shape(pickTake(s, id, 0, { from: 5.5, to: 7 }))).toEqual([[4, 1, 3, 3], [5, 2, 1, 3], [7, 1, 3, 3]]);
  });

  it('takes a pick close to an edge up to it, and changes nothing where there is nothing to change', () => {
    expect(shape(pickTake(looped, id, 1, { from: 4.05, to: 7.95 }))).toEqual([[4, 4, 2, 3]]);
    for (const [k, from, to] of [[2, 4, 8], [3, 4, 8], [0, 0, 4]]) expect(pickTake(looped, id, k, { from, to })).toBe(looped);
  });

  it('works on takes with rounds and without, laid over each other', () => {
    const s = putTake(looped, id, [rec('x', 4, 4, { gain: 0.5 })]), [c] = clipsOf(s);
    expect(shape(s)).toEqual([[4, 4, 4, 4]]);
    expect([0, 1, 2, 3].map(k => heard(pickTake(s, id, k, { from: 0, to: 99 }), 5))).toEqual(['r@1', 'r@5', 'r@9', 'x@1']);
    // Its volume goes with a take, and comes back with it
    const other = withChoice(c, 0);
    expect([c.audio!.gain, other.audio!.gain, withChoice(other, 3).audio!.gain]).toEqual([0.5, undefined, 0.5]);
    expect(withChoice(withChoice(c, 1), 3)).toEqual(c.audio!.spares ? { ...c, audio: { ...c.audio!, spares: { ...c.audio!.spares, others: [{ ...takesIn(c.audio!)[0], rounds: { ...takesIn(c.audio!)[0].rounds!, now: 1 } }] } } } : c);
  });
});

describe('the takes a clip keeps', () => {
  const s = putTake(putTake(empty, id, [rec('a', 0, 8)]), id, [rec('b', 0, 8)]), [clip] = clipsOf(s);

  it('come through the gate of songs, and count as used', () => {
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))!.tracks[0].clips).toEqual(s.tracks[0].clips);
    expect(songTakes(s).sort()).toEqual(['smp-a', 'smp-b']);
    expect(sampleUses(s, 'smp-a')).toMatchObject([{ clips: 1 }]);
    const only = withoutSpares(clip);
    expect([choiceCount(only.audio!), only.audio!.sample]).toEqual([1, 'smp-b']);
    const broken = { ...clip.audio, spares: { now: 9, others: [{ sample: 'x' }, null, { sample: 'smp-c', secs: 2, off: 'no' }] } };
    expect(sanitizeTake(broken)!.spares).toEqual({ now: 1, others: [{ sample: 'smp-c', secs: 2, off: 0 }] });
    expect(sanitizeTake({ ...clip.audio, spares: { now: 0, others: [] } })).not.toHaveProperty('spares');
  });

  it('stay where they are when the one that plays is fitted to the tempo', () => {
    const cut = clipsOf(pickTake(s, id, 0, { from: 0, to: 4 }))[1], fitted = withBpm(cut, 90, s);
    const place = (c: Clip) => isAudioClip(c) && c.audio.at + takesIn(c.audio)[0].off;
    expect(fitted.audio!.at).not.toBe(cut.audio!.at);
    expect(place(fitted)).toBeCloseTo(place(cut) as number, 5);
  });
});

it('draws only the part of a recording that shows', () => {
  expect(shownBins(100, -4, 6, 0, 2)).toEqual({ first: 40, end: 60 });
  expect(shownBins(100, 0, 10, 0, 99)).toEqual({ first: 0, end: 100 });
  expect(shownBins(100, 0, 10, 12, 14)).toBeUndefined();
});
