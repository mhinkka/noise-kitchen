// Transposing recordings and playing them backwards: which sound a clip plays then, and how that sound is made.
import { describe, expect, it } from 'vitest';
import { soundOf } from '../../src/audio/fittedTakes';
import { audioStarting, isAudioClip, songFitted, type AudioTake } from '../../src/core/audioClips';
import { stretchedTo } from '../../src/core/audioTime';
import { takeMarks, withBack, withSemis } from '../../src/core/audioTurn';
import { splitClips } from '../../src/core/clipCut';
import { makeTake } from '../../src/core/madeTake';
import { clipOverRecording } from '../../src/core/melodyBeats';
import { putClip, sanitizeSong, songFromPatch, type Clip } from '../../src/core/song';
import { withChoice } from '../../src/core/takeChoices';
import { turned } from '../../src/ui/tracks/clipWave';
import { voicePatch } from '../fixtures';

const T = { bpm: 60 };
const clip = (start: number, length: number, audio: Partial<AudioTake> = {}, more: Partial<Clip> = {}): Clip =>
  ({ id: `a${start}`, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-one', at: 0, secs: 10, ...audio }, ...more });
const songOf = (...clips: Clip[]) => { const s = { ...songFromPatch(voicePatch()), bpm: 60 }; return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s); };
/** Which seconds of the recording a clip plays, as it was recorded, from its first sound to its last. */
function plays(c: Clip, t = T): [number, number] {
  const [p] = audioStarting([c], 0, 1000, t, false), { secs, back, bpm } = c.audio!, into = (p.offset + (p.fitted?.late ?? 0)) * (bpm ? t.bpm / bpm : 1), long = Math.min(secs - into, (p.end - p.start) * 60 / (bpm ?? t.bpm));
  return (back ? [secs - into, secs - into - long] : [into, into + long]).map(x => +x.toFixed(4)) as [number, number];
}

describe('a recording played backwards', () => {
  it('plays the same stretch from its end, in the same place, there and back', () => {
    for (const c of [clip(4, 3, { at: -2 }), clip(4, 10), clip(4, 6, { at: 1, bpm: 90 }), clip(4, 8, { at: -1 }, { loop: 4 })]) {
      const back = withBack(c, true, T), [from, to] = plays(c);
      expect(plays(back)).toEqual([to, from]);
      expect({ start: back.start, length: back.length }).toEqual({ start: c.start, length: c.length });
      expect(withBack(back, false, T)).toEqual(c);
    }
    // The silence before it comes after it
    expect(audioStarting([withBack(clip(4, 6, { at: 1 }), true, T)], 0, 1000, T, false)[0]).toMatchObject({ start: 4, offset: 5 });
    expect(audioStarting([withBack(clip(4, 12), true, T)], 0, 1000, T, false)[0]).toMatchObject({ start: 6, offset: 0 });
  });
  it('is split and stretched by the rules others have', () => {
    const back = withBack(clip(0, 8, { at: -1 }), true, T), s = songOf(back), { song } = splitClips(s, [back.id], 3), [a, b] = song.tracks[0].clips;
    expect(plays(back)).toEqual([9, 1]);
    expect([plays(a), plays(b)]).toEqual([[9, 6], [6, 1]]);
    expect(audioStarting([a, b], 0, 9, T, false)).toMatchObject([{ joinOut: true }, { joinIn: true }]);
    expect(plays(stretchedTo(back, 'end', 12, T, 0.25))).toEqual([9, 1]);
    // One that is turned does not go on into one that is not
    expect(audioStarting([a, withBack(b, false, T)], 0, 9, T, false)[0].joinOut).toBe(false);
  });
  it('keeps the round that plays only, and leaves other takes as they were', () => {
    const rounds = { first: 4, each: 4, count: 2, now: 1 }, c = clip(0, 4, { rounds, secs: 8 }), back = withBack(c, true, T);
    expect(plays(c)).toEqual([4, 8]);
    expect(plays(back)).toEqual([8, 4]);
    expect(back.audio!.rounds).toBeUndefined();
    const two = withSemis(clip(2, 4, { at: -1, spares: { now: 1, others: [{ sample: 'smp-two', secs: 9, off: 0.5 }] } }), 3), was = withChoice(two, 0), turnedOne = withBack(two, true, T);
    expect(was.audio).not.toHaveProperty('semis');
    expect(withChoice(turnedOne, 0).audio).toMatchObject({ sample: 'smp-two', at: was.audio!.at });
    expect(withChoice(turnedOne, 0).audio!.back).toBeUndefined();
    expect(withChoice(withChoice(turnedOne, 0), 1).audio).toMatchObject({ back: true, semis: 3, at: turnedOne.audio!.at });
  });
  it('gives its melody as it is heard', () => {
    const melody = { notes: [{ pitch: 60, at: 1, secs: 1, vel: 0.8 }, { pitch: 64, at: 3, secs: 2, vel: 0.8 }] } as Parameters<typeof clipOverRecording>[1];
    expect(clipOverRecording(withSemis(withBack(clip(0, 10), true, T), 2), melody, T)!.notes).toMatchObject([{ pitch: 66, start: 5, length: 2 }, { pitch: 62, start: 8, length: 1 }]);
  });
});

describe('what is made for them', () => {
  it('is kept with the song, within limits, and every sound is made that will be played', () => {
    const slow = { ...songOf(clip(0, 4, { semis: 3.004 }), clip(5, 4, { semis: 99, back: true, bpm: 90 }), clip(10, 4, { semis: 0 })), tempos: [{ beat: 6, bpm: 80 }] }, s = sanitizeSong(JSON.parse(JSON.stringify(slow)))!;
    expect(s.tracks[0].clips.map(c => [c.audio!.semis, c.audio!.back])).toEqual([[3, undefined], [12, true], [undefined, undefined]]);
    const keys = audioStarting(s.tracks[0].clips.filter(isAudioClip), 0, 99, s, false).map(p => p.fitted?.key);
    expect(keys[2]).toBeUndefined();
    expect(songFitted(s).map(f => f.key).sort()).toEqual(keys.slice(0, 2).sort());
    expect(s.tracks[0].clips.map(c => takeMarks(c.audio!))).toEqual(['+3 st', '◀ · +12 st · 90 bpm', '']);
  });
  it('is only the part that plays of a long recording, and the same one after a little trimming', () => {
    const long = clip(0, 4, { secs: 1800, at: -100, semis: 2 }), [p] = audioStarting([long], 0, 9, T, false);
    expect(p.fitted).toMatchObject({ part: { from: 90, to: 105 }, secs: 15, late: 90 });
    expect(p.offset).toBe(10);
    expect(songFitted(songOf(long))[0].key).toBe(p.fitted!.key);
    expect(audioStarting([{ ...long, length: 3 }], 0, 9, T, false)[0].fitted!.key).toBe(p.fitted!.key);
    const fitted = clip(0, 4, { secs: 1800, at: -100, back: true, bpm: 30 }), [q] = audioStarting([fitted], 0, 9, T, false);
    expect(plays(fitted)).toEqual([1600, 1592]);
    expect(q.offset).toBeCloseTo((200 - q.fitted!.part!.from) / 2);
  });
  it('is taken from the recording by the length it is known to have', () => {
    const x = Float32Array.from({ length: 12 }, (_, i) => i), long = Float32Array.from({ length: 1002 }, (_, i) => i / 1000); // two samples more than its length
    const y = makeTake({ channels: [soundOf(long, 1000, { back: true, of: 1 })], rate: 1000, map: [[0, 0], [1, 1]], secs: 1, back: true })[0];
    expect([y.length, y[0], y[999]]).toEqual([1000, long[999], 0]);
    expect([...soundOf(x, 1, { back: true, of: 10, part: { from: 2, to: 5 } })]).toEqual([5, 6, 7]);
    expect([...soundOf(x, 1, { of: 10, part: { from: 2, to: 5 } })]).toEqual([2, 3, 4]);
    expect([...turned({ values: Float32Array.from([-1, 1, -2, 2, -3, 3]), bins: 3 }, 0, 2)]).toEqual([-3, 3, -2, 2]);
  });
  it('sounds as much higher as asked, as loud and as long, with nothing folded back', () => {
    const rate = 48000, tone = (hz: number) => Float32Array.from({ length: rate * 2 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate)), map = [[0, 0], [2, 2]] as const;
    const rms = (x: Float32Array) => Math.sqrt(x.subarray(4800, 43200).reduce((s, v) => s + v * v, 0) / 38400);
    for (const semis of [-12, -5, 0.5, 4, 7, 12]) {
      const y = makeTake({ channels: [tone(330)], rate, map, secs: 2, semis })[0], ups = y.reduce((n, v, i) => n + (i && y[i - 1] <= 0 && v > 0 ? 1 : 0), 0);
      expect(y).toHaveLength(rate * 2);
      expect(Math.abs(ups / (660 * 2 ** (semis / 12)) - 1)).toBeLessThan(0.015);
      expect(rms(y)).toBeCloseTo(0.3535, 1);
    }
    expect(rms(makeTake({ channels: [tone(16000)], rate, map, secs: 2, semis: 12 })[0])).toBeLessThan(0.002);
  });
});
