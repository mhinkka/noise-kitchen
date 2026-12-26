// Turning clips and tracks into recordings: what is rendered, how the sound is cut into clips, and the song with them in it.
import { describe, expect, it } from 'vitest';
import { audioClip, audioStarting, isAudioClip } from '../../src/core/audioClips';
import { gainPoints } from '../../src/core/clipFades';
import { bounceCuts, bounceJobs, withBounced, type BouncePart, type BounceSound } from '../../src/core/bounce';
import { addScene, putSlot, scenesOf, slotOf } from '../../src/core/launchGrid';
import { makeModule } from '../../src/core/patch';
import { addTrack, followTrack, makeClip, putClip, sanitizeSong, songFromPatch, updateInstrument, type Clip, type Song } from '../../src/core/song';
import { secondsBetween } from '../../src/core/songTime';
import { voicePatch } from '../fixtures';

const RATE = 8000;
const note = { pitch: 60, start: 0, length: 1, vel: 1 };
/** Two bars of notes from bar 2, at 120 bpm: from 2 to 6 seconds. */
const made = (): Song => { const s = songFromPatch(voicePatch()); return putClip({ ...s, bpm: 120 }, s.tracks[0].id, { ...makeClip(4, 8, [note]), id: 'c1' }); };
/** The sound of a part: a level at each moment, in seconds from where it starts. */
const sound = (p: BouncePart, at: (secs: number) => number, sides = 2): BounceSound => {
  const n = Math.round((secondsBetween(p.song, p.start, p.to) + p.tail) * RATE), one = Float32Array.from({ length: n }, (_, i) => at(i / RATE));
  return { rate: RATE, channels: Array.from({ length: sides }, (_, c) => (c ? one.slice() : one)) };
};
const cutOf = (s: Song, what: Parameters<typeof bounceJobs>[1], at: (secs: number) => number, most?: number) => { const [{ part }] = bounceJobs(s, what); return bounceCuts(part, sound(part, at), most); };
const recorded = (id: string, start = 0): Clip => ({ ...audioClip({ bpm: 120 }, start, { sample: 'smp-x', secs: 4 }), id });

describe('recording a clip', () => {
  it('renders it alone where it lies, with what moves its volume, and lasts as long as it rings on', () => {
    const s = made(), withLane = { ...s, tracks: s.tracks.map(t => ({ ...t, vol: 0.2, pan: 1, clips: [...t.clips.map(c => ({ ...c, lanes: { vol: [[0, 0.5]] as const } })), makeClip(20, 4)] })) };
    const [{ part, name }] = bounceJobs(withLane, { clips: ['c1'] });
    expect(part).toMatchObject({ start: 4, from: 4, to: 12, into: 'clip', song: { tracks: [{ vol: 1, pan: 0, clips: [{ start: 4, lanes: { vol: [[0, 0.5]] } }] }] } });
    expect(part.song.tracks[0].clips).toHaveLength(1);
    const [cut, ...more] = bounceCuts(part, sound(part, t => (t < 5 ? 0.5 : 0)));
    expect(more).toEqual([]);
    expect(cut.channels).toHaveLength(1); // the same on both sides
    expect(cut.clip.start).toBe(4);
    expect(cut.clip.length).toBeCloseTo(10, 0);
    expect(cut.clip.audio).toMatchObject({ at: 0, bpm: 120 });
    expect(name(cut.clip)).toMatch(/, bar 2$/);
  });

  it('is as long as the notes for a sound that ends sooner, or never', () => {
    for (const at of [(t: number) => (t < 1 ? 0.5 : 0), () => 0.5]) expect(cutOf(made(), { clips: ['c1'] }, at)[0].clip.length).toBe(8);
  });

  it('fades out what has not died away after the longest tail, as a long reverb', () => {
    const [cut] = cutOf(made(), { clips: ['c1'] }, t => 0.5 * 10 ** (-2 * Math.max(0, t - 4) / 20));
    expect(cut.clip.length).toBeCloseTo(8 + 20, 1);
    expect(cut.clip.audio.fadeOut).toBe(0.5);
    const s = made(), [all] = cutOf(s, { track: s.tracks[0].id }, t => 0.5 * 10 ** (-2 * Math.max(0, t - 6) / 20));
    expect([all.clip.length, all.clip.audio.fadeOut]).toEqual([expect.closeTo(12 + 20, 1), 0.5]);
  });

  it('keeps its own speed where the tempo changes within it, and plays one too loud for a file as loud as it was', () => {
    const s = { ...made(), tempos: [{ beat: 8, bpm: 90 }] }, [cut] = cutOf(s, { clips: ['c1'] }, t => (t < 1 ? 2 : 0));
    expect(cut.clip.audio.bpm).toBeUndefined();
    expect(cut.clip.audio.gain).toBe(2);
    expect(Math.max(...cut.channels[0].subarray(0, 100))).toBe(32767);
  });

  it('is refused for what cannot be recorded, in words of its own', () => {
    const s = made(), id = s.tracks[0].id;
    expect(() => bounceJobs(updateInstrument(s, id, p => ({ ...p, modules: [...p.modules, makeModule('input')] })), { clips: ['c1'] })).toThrow(/INPUT.*recorded/);
    expect(() => bounceJobs(followTrack(s, id, false), { track: id })).toThrow(/F \(Follow\) to record/);
    expect(() => bounceJobs(putClip(s, id, recorded('r')), { clips: ['r'] })).toThrow(/clips of notes/);
    expect(() => bounceJobs(songFromPatch(voicePatch()), { track: id })).toThrow();
    expect(cutOf(s, { clips: ['c1'] }, () => 0)).toEqual([]);
  });

  it('takes its place, on the timeline and in the grid', () => {
    const s = made(), id = s.tracks[0].id, scened = addScene(s), scene = scenesOf(scened)[0].id, both = putSlot(scened, id, scene, { ...makeClip(0, 4, [note]), id: 'g1' });
    const next = withBounced(both, { clips: ['c1', 'g1'] }, new Map([['c1', [recorded('r1', 4)]], ['g1', [recorded('r2')]]]));
    expect(next.tracks[0].clips.map(c => c.id)).toEqual(['r1']);
    expect(slotOf(next, id, scene)?.id).toBe('r2');
    expect(sanitizeSong(JSON.parse(JSON.stringify(next)))!.tracks[0].clips[0].kind).toBe('audio');
  });

  it('is heard in the grid as it goes round, with the end of a round ringing over the start of the next', () => {
    const s = addScene(made()), id = s.tracks[0].id, scene = scenesOf(s)[0].id, own = putSlot(s, id, scene, { ...makeClip(0, 4, [note]), id: 'g1' });
    const [{ part }] = bounceJobs(own, { clips: ['g1'] });
    expect(part).toMatchObject({ start: 0, from: 4, to: 8, tail: 0, into: 'round' });
    expect(part.song.tracks[0].clips.map(c => [c.start, c.length])).toEqual([[0, 4], [4, 4]]);
    const [cut] = bounceCuts(part, sound(part, () => 0.5));
    expect(cut.clip).toMatchObject({ start: 0, length: 4 });
    expect(cut.clip.audio.at).toBeLessThan(0); // it comes in without a click
    expect(cut.clip.audio.secs).toBeCloseTo(2, 1);
    expect(bounceCuts(part, sound(part, t => (t >= 2 ? 0.5 : 0)))[0].clip.audio.at).toBe(0); // and one that starts there keeps its attack
  });
});

describe('recording a track', () => {
  it('makes a clip of each stretch of bars that sounds, and leaves the silence out', () => {
    const song = made(), id = song.tracks[0].id, long = putClip(song, id, makeClip(28, 4, [note]));
    const cuts = cutOf(long, { track: id }, t => ((t >= 2.5 && t < 6.2) || (t >= 14 && t < 15) ? 0.5 : 0));
    expect(cuts.map(c => [c.clip.start, c.clip.length])).toEqual([[4, 12], [28, 4]]);
  });

  it('cuts one too long for a file at a bar line, and the two parts are together as loud as the whole', () => {
    const s = made(), id = s.tracks[0].id, cuts = cutOf(s, { track: id }, t => (t < 6 ? 0.5 : 0), 2 * RATE * 5.5); // room for 4.5 seconds: two bars of two seconds
    expect(cuts.map(c => c.clip.start)).toEqual([0, 8]);
    expect(cuts.every(c => c.channels[0].byteLength <= 2 * RATE * 5.5)).toBe(true);
    const clips = cuts.map((c, i) => ({ ...c.clip, audio: { ...c.clip.audio, sample: `smp-${i}`, bpm: undefined } })), pieces = audioStarting(clips, 0, 20, { bpm: 120 }, false);
    const level = (t: number) => pieces.reduce((sum, p) => {
      const at = secondsBetween({ bpm: 120 }, 0, p.start), length = secondsBetween({ bpm: 120 }, p.start, p.end), take = clips.find(c => c.id === p.clip)!.audio;
      const points = gainPoints(p, { late: 0, length, offset: p.offset, rest: take.secs - p.offset }), x = t - at, i = points.findIndex(q => q[0] >= x);
      if (x < 0 || i < 0) return sum;
      const [b, a] = [points[i], points[Math.max(0, i - 1)]];
      return sum + (b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]));
    }, 0);
    for (const t of [3.9, 4, 4.001, 4.002, 4.0035, 4.1]) expect(level(t)).toBeCloseTo(1, 2);
  });

  it('puts them on a new track in the same place in the mix, and switches the old one off', () => {
    const two = addTrack(made(), voicePatch()), [a, b] = two.tracks, s = { ...two, tracks: [{ ...a, vol: 0.4, pan: 0.5, solo: true, frozen: true, mic: true, clips: [...a.clips, recorded('old', 40)] }, { ...b, duck: { by: a.id, depth: 6, release: 0.2 } }] };
    const next = withBounced(s, { track: a.id }, new Map([[a.id, [recorded('r1', 4)]]])), [was, fresh, other] = next.tracks;
    expect(was).toMatchObject({ id: a.id, off: true });
    expect(was.solo).toBeUndefined();
    expect(was.clips).toEqual(s.tracks[0].clips);
    expect(fresh).toMatchObject({ vol: 0.4, pan: 0.5, solo: true, instrument: { modules: [] } });
    expect([fresh.frozen, fresh.mic, fresh.off]).toEqual([undefined, undefined, undefined]);
    expect(fresh.name).toMatch(/\(recording\)$/);
    expect(fresh.clips.map(c => [c.start, isAudioClip(c)])).toEqual([[4, true], [40, true]]);
    expect(other.duck?.by).toBe(fresh.id);
  });
});
