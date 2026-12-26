// Taking the silence out of recordings: what sounds in a sample, and what is left of a clip, trimmed, fitted, repeating or backwards.
import { describe, expect, it } from 'vitest';
import type { AudioClip, AudioTake } from '../../src/core/audioClips';
import { guessUnder, levelCourse, soundsIn, withoutSilence, type Quiet } from '../../src/core/silence';
import { putClip, songFromPatch, type Clip } from '../../src/core/song';
import { voicePatch } from '../fixtures';

const RATE = 8000, QUIET: Quiet = { under: 40, least: 0.5 };
/** Eight seconds with a tone at 1 to 2 and at 5 to 6.5, over a little noise. */
const sound = (noise = 0.001, loud = 0.5) => Float32Array.from({ length: 8 * RATE }, (_, i) => {
  const t = i / RATE, on = (t >= 1 && t < 2) || (t >= 5 && t < 6.5);
  return (on ? loud : noise) * Math.sin(i * 0.7);
});
const COURSE = levelCourse([sound()], RATE), known = () => COURSE;
const clip = (start: number, length: number, audio: Partial<AudioTake> = {}, more: Partial<Clip> = {}): AudioClip =>
  ({ id: `a${start}`, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-one', at: 0, secs: 8, ...audio }, ...more }) as AudioClip;
const songOf = (...clips: Clip[]) => { const s = { ...songFromPatch(voicePatch()), bpm: 60 }; return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s); };
const left = (...clips: Clip[]) => {
  const done = withoutSilence(songOf(...clips), clips.map(c => c.id), known, QUIET);
  return { ...done, clips: [...done.song.tracks[0].clips].sort((a, b) => a.start - b.start) };
};
const spans = (cs: readonly Clip[]) => cs.map(c => [+c.start.toFixed(2), +(c.start + c.length).toFixed(2)]);

describe('what sounds in a sample', () => {
  const spansOf = (course: Uint8Array, q = QUIET) => soundsIn(course, q).map(x => [+x.from.toFixed(2), +x.to.toFixed(2)]);

  it('is what is not far below its loudest for long, however loud that is', () => {
    expect(spansOf(COURSE)).toEqual([[1, 2], [5, 6.5]]);
    expect(spansOf(levelCourse([sound(0.00002, 0.01)], RATE))).toEqual([[1, 2], [5, 6.5]]);
    expect(spansOf(COURSE, { under: 40, least: 4 })).toEqual([[1, 6.5]]);
    expect(spansOf(COURSE, { under: 70, least: 0.5 })).toEqual([[0, 8]]);
    expect(spansOf(levelCourse([new Float32Array(RATE)], RATE))).toEqual([]);
  });

  it('counts every channel, and keeps time over a long sound where a step is no whole number of samples', () => {
    const l = sound(), r = l.map(v => -v);
    expect(spansOf(levelCourse([l, r], RATE))).toEqual([[1, 2], [5, 6.5]]);
    const rate = 11025, long = new Float32Array(rate * 120);
    long.fill(0.5, rate * 100, rate * 101);
    expect(spansOf(levelCourse([long], rate))).toEqual([[100, 101]]);
  });

  it('is told from the noise by a guess that stays within reason', () => {
    expect(guessUnder([COURSE])).toBeGreaterThanOrEqual(40);
    expect(guessUnder([levelCourse([sound(0.01)], RATE)])).toBe(30);
    expect(guessUnder([levelCourse([sound(0)], RATE)])).toBe(50);
    expect(guessUnder([levelCourse([sound(0.4)], RATE)])).toBe(30);
    expect(guessUnder([])).toBe(30);
  });
});

describe('a clip without its silence', () => {
  it('is the parts that sound, each where it was, with a little silence kept at both ends', () => {
    const done = left(clip(4, 8));
    expect(spans(done.clips)).toEqual([[4.95, 6.15], [8.95, 10.65]]);
    expect(done.clips.map(c => +(c.start + c.audio!.at).toFixed(6))).toEqual([4, 4]);
    expect([done.gone, +done.secs.toFixed(2), done.parts[0], done.parts.length]).toEqual([3, 5.1, 'a4', 2]);
    expect(new Set(done.parts)).toEqual(new Set(done.clips.map(c => c.id)));
    // Nothing is left to take out the second time
    const again = withoutSilence(done.song, done.parts, known, QUIET);
    expect([again.gone, again.song]).toEqual([0, done.song]);
  });

  it('goes by what the clip plays: trimmed, fitted, repeating or backwards', () => {
    expect(spans(left(clip(4, 4, { at: -1.5 })).clips)).toEqual([[4, 4.65], [7.45, 8]]);
    expect(spans(left(clip(0, 16, { bpm: 120 })).clips)).toEqual([[1.9, 4.3], [9.9, 13.3]]);
    expect(spans(left(clip(0, 6, {}, { loop: 3 })).clips)).toEqual([[0.95, 2.15], [3.95, 5.15]]);
    expect(spans(left(clip(0, 8, { back: true })).clips)).toEqual([[1.35, 3.05], [5.85, 7.05]]);
  });

  it('goes as a whole where nothing sounds, but not if that is all there is', () => {
    const none = clip(20, 2, { at: -2.5 }), all = left(none);
    expect([all.silent, all.gone, all.clips.length]).toEqual([true, 0, 1]);
    const both = left(clip(4, 8), none);
    expect([both.silent, spans(both.clips)]).toEqual([false, [[4.95, 6.15], [8.95, 10.65]]]);
  });

  it('stays as it is where its sound is not known, and so do clips not named', () => {
    const s = songOf(clip(4, 8), clip(20, 8)), done = withoutSilence(s, ['a4'], () => undefined, QUIET);
    expect([done.song, done.unknown]).toEqual([s, 1]);
    expect(spans(withoutSilence(s, ['a4'], known, QUIET).song.tracks[0].clips.filter(c => c.start > 15))).toEqual([[20, 28]]);
  });

  it('keeps a sound shorter than a clip can be', () => {
    const tick = new Float32Array(8 * RATE).fill(0);
    tick.fill(0.5, 4 * RATE, 4 * RATE + 20);
    const c = levelCourse([tick], RATE), s = { ...songOf(clip(0, 4)), bpm: 20 }, cut = withoutSilence(s, ['a0'], () => c, QUIET).song.tracks[0].clips;
    expect(cut).toHaveLength(1);
    expect(cut[0].start).toBeLessThan(4 / 3);
    expect(cut[0].start + cut[0].length).toBeGreaterThan(4 / 3);
  });
});
