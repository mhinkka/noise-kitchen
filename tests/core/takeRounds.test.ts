// The rounds of a recording made over a loop: how many there are, which plays at first, and where each is in the recording.
import { describe, expect, it } from 'vitest';
import { audioStarting, sanitizeTake, wholeTake } from '../../src/core/audioClips';
import { splitClips } from '../../src/core/clipCut';
import { recordedClips, beatInTake, type TakePlace } from '../../src/core/recordedTake';
import { putClip, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { secondsBetween, type Tempo } from '../../src/core/songTime';
import { isWhole, withRound } from '../../src/core/takeRounds';
import { voicePatch } from '../fixtures';

/** A beat is a second, but half of one from beat 6 on: the loop from 4 to 8 lasts 3 s. */
const T: Tempo = { bpm: 60, tempos: [{ beat: 6, bpm: 120 }] };
const LOOP = { from: 4, to: 8 };
const take = (place: Partial<TakePlace>) => recordedClips(T, { beat: 4, secs: 9.2, until: 8, loop: LOOP, ...place }, 'smp-a');
/** Which second of the recording is heard at a beat; undefined for none. */
const heard = (clips: readonly Clip[], beat: number, t: Tempo = T) => {
  const [p] = audioStarting(clips, beat, beat + 0.01, t, true);
  return p && +(p.offset + secondsBetween(t, p.start, beat)).toFixed(4);
};

describe('a take over a loop', () => {
  it('lies over the loop and plays its last whole round, and any other at the same place', () => {
    const [clip, ...more] = take({}), rounds = clip.audio!.rounds!;
    expect(more).toEqual([]);
    expect([clip.start, clip.length]).toEqual([4, 4]);
    expect(rounds).toEqual({ first: 3, each: 3, count: 3, now: 2 }); // 0.2 s more is only the way to the button
    expect([0, 1, 2].map(k => heard([withRound(clip, k)], 7))).toEqual([2.5, 5.5, 8.5]);
    expect(withRound(clip, 3)).toBe(clip);
  });

  it('knows a round it began in the middle of, which is silent up to there', () => {
    const [clip] = take({ beat: 6.5, secs: 6.75 }), first = withRound(clip, 0);
    expect(clip.audio!.rounds).toMatchObject({ first: 0.75, count: 3, now: 2 });
    expect([clip.start, clip.length]).toEqual([4, 4]);
    expect(isWhole(clip.audio!.rounds!, 0, 6.75)).toBe(false);
    expect(heard([first], 5)).toBeUndefined();
    expect(heard([first], 7)).toBe(0.25);
    expect(audioStarting([first], 0, 8, T, false)[0]).toMatchObject({ start: 6.5, offset: 0 });
    expect(heard([withRound(clip, 1)], 7)).toBe(3.25);
  });

  it('keeps a round that was broken off, but plays the one before it', () => {
    const [clip] = take({ secs: 7.5 }), { rounds } = clip.audio!;
    expect(rounds).toMatchObject({ count: 3, now: 1 });
    expect([0, 1, 2].map(k => isWhole(rounds!, k, 7.5))).toEqual([true, true, false]);
    // None is whole: the longest
    expect(take({ beat: 7, secs: 2.5 })[0].audio!.rounds).toMatchObject({ count: 2, now: 1 });
  });

  it('has what was played before the loop as a clip of its own', () => {
    const [lead, clip] = take({ beat: 2, secs: 11 });
    expect([lead.start, lead.length, clip.start, clip.length]).toEqual([2, 2, 4, 4]);
    expect(lead.audio).not.toHaveProperty('rounds');
    expect(clip.audio!.rounds).toEqual({ first: 5, each: 3, count: 3, now: 2 });
    expect([heard([lead, clip], 3), heard([lead, clip], 4), heard([withRound(clip, 0)], 4)]).toEqual([1, 8, 2]);
    // Into the first round, and any other, the sound goes on without a dip
    for (const k of [0, 1, 2]) expect(audioStarting([lead, withRound(clip, k)], 0, 8, T, false).map(p => [p.joinIn, p.joinOut])).toEqual([[false, true], [true, false]]);
  });

  it('is as any other take with one round only, or when the song did not go round one loop', () => {
    for (const p of [{ secs: 3.4 }, { loop: undefined }, { beat: 9, until: undefined, secs: 5 }]) {
      const clips = take(p);
      expect(clips).toHaveLength(1);
      expect(clips[0].audio).not.toHaveProperty('rounds');
    }
    expect(take({ secs: 2 })[0].length).toBe(2); // to beat 6, where the sound ends
  });

  it('can play parts of several rounds, once it is split', () => {
    const empty: Song = { ...songFromPatch(voicePatch()), ...T }, id = empty.tracks[0].id, [clip] = take({});
    const { song, after } = splitClips(putClip(empty, id, clip), [clip.id], 6);
    const clips = song.tracks[0].clips.map(c => (c.id === after[0] ? withRound(c, 0) : c));
    expect([heard(clips, 5), heard(clips, 7)]).toEqual([7, 2.5]);
    expect(audioStarting(clips, 0, 8, T, false).map(p => [p.joinIn, p.joinOut])).toEqual([[false, true], [true, false]]);
  });

  it('starts its round at the same sound when the tempo changes, and shows the whole round again after trimming', () => {
    const [clip] = take({});
    expect(heard([clip], 4, { bpm: 90 })).toBe(6);
    const trimmed = { ...clip, start: 5, length: 1, audio: { ...clip.audio!, at: -1 } };
    expect(heard([trimmed], 5.5)).toBe(7.5);
    expect(wholeTake(trimmed, T)).toMatchObject({ start: 4, length: 4, audio: { at: 0 } });
  });

  it('is kept through storage, and rounds that make no sense are not', () => {
    const { audio } = take({})[0];
    expect(sanitizeTake(JSON.parse(JSON.stringify(audio)))).toEqual(audio);
    expect(sanitizeTake({ ...audio, rounds: { first: 1, each: 0, count: 3, now: 0 } })).not.toHaveProperty('rounds');
    expect(sanitizeTake({ ...audio, rounds: { first: 1, each: 2, count: 3, now: 9 } })!.rounds!.now).toBe(2);
  });

  it('tells where the song should be, round after round', () => {
    expect([1, 3, 5, 5.5, 8.5].map(s => +beatInTake(T, 2, LOOP, s).toFixed(6))).toEqual([3, 5, 4, 4.5, 4.5]);
    expect(beatInTake(T, 2, undefined, 6)).toBe(10);
  });
});
