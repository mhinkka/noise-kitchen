// The hits of recordings: how strong each is, where a clip can be cut at them, cutting at all of them, and putting the pieces on the beat.
import { describe, expect, it } from 'vitest';
import type { AudioClip, AudioTake } from '../../src/core/audioClips';
import { cutAtAll, hitPlaces, hitsAt, onBeat, putOnBeat, strongest } from '../../src/core/hits';
import { findHits } from '../../src/core/onsets';
import { putClip, songFromPatch, type Clip } from '../../src/core/song';
import { voicePatch } from '../fixtures';

const T = { bpm: 60 };
const clip = (start: number, length: number, audio: Partial<AudioTake> = {}, more: Partial<Clip> = {}): AudioClip =>
  ({ id: `a${start}`, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-one', at: 0, secs: 8, ...audio }, ...more }) as AudioClip;
const songOf = (...clips: Clip[]) => { const s = { ...songFromPatch(voicePatch()), bpm: 60 }; return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s); };
const HITS = [0, 1, 2.5, 4].map((at, i) => ({ at, strength: [1, 0.2, 0.6, 1][i] }));
const beats = (c: Parameters<typeof hitPlaces>[0], t = T) => hitPlaces(c, t, HITS).map(p => +p.beat.toFixed(1));
const ends = (cs: readonly Clip[]) => cs.map(c => [c.start, c.start + c.length]);

describe('the hits of a recording', () => {
  it('are found with how strong they are', () => {
    const rate = 24000, x = new Float32Array(rate * 2);
    [[0.2, 0.9], [0.7, 0.2], [1.3, 0.5]].forEach(([t, loud]) => { for (let i = 0; i < 4000; i++) x[t * rate + i] += loud * Math.exp(-i / 900) * Math.sin(i * 0.2); });
    const hits = findHits(x, rate);
    expect(hits.map(h => +h.at.toFixed(2))).toEqual([0.2, 0.7, 1.3]);
    [1, 0.22, 0.55].forEach((s, i) => expect(Math.abs(hits[i].strength - s)).toBeLessThan(0.08));
    expect(findHits(new Float32Array(rate), rate)).toEqual([]);
  });

  it('are fewer when only the strong ones are asked for', () => {
    expect([1, 0.5, 0.3, 0].map(share => hitsAt(HITS, share).length)).toEqual([4, 3, 3, 2]);
    expect(strongest(hitPlaces(clip(0, 8), T, HITS), 2).map(p => +p.beat.toFixed(2))).toEqual([2.5, 4]);
  });

  it('lie where the clip plays them: trimmed, fitted, repeating or backwards, a little before each', () => {
    expect(beats(clip(4, 8))).toEqual([5, 6.5, 8]);
    expect(hitPlaces(clip(4, 8), T, HITS)[0].beat).toBeLessThan(5);
    expect(beats(clip(4, 3, { at: -2 }))).toEqual([4.5, 6]);
    expect(beats(clip(4, 8, { bpm: 120 }))).toEqual([6, 9]);
    expect(beats(clip(4, 6, {}, { loop: 3 }))).toEqual([5, 6.5, 8, 9.5]);
    expect(beats(clip(4, 8, { back: true }))).toEqual([8, 9.5, 11]);
  });

  it('cut a clip into pieces that play what it played', () => {
    const c = clip(4, 8), { song, parts } = cutAtAll(songOf(c), [{ id: c.id, beats: [8, 5, 6.5] }]), made = song.tracks[0].clips;
    expect(ends([...made].sort((a, b) => a.start - b.start))).toEqual([[4, 5], [5, 6.5], [6.5, 8], [8, 12]]);
    expect(made.map(p => p.start + p.audio!.at)).toEqual([4, 4, 4, 4]);
    expect(parts).toHaveLength(3);
    const loop = clip(4, 6, {}, { loop: 3 }), cut = cutAtAll(songOf(loop), [{ id: loop.id, beats: beats(loop) }]).song.tracks[0].clips;
    expect(ends([...cut].sort((a, b) => a.start - b.start))).toEqual([[4, 5], [5, 6.5], [6.5, 7], [7, 8], [8, 9.5], [9.5, 10]]);
  });
});

describe('putting pieces on the beat', () => {
  const row = [clip(4, 1.1), clip(5.1, 0.8), clip(5.9, 1.3), clip(7.2, 2)], all = row.map(c => c.id);

  it('moves each to the grid, cuts what would reach into the next, and leaves a gap where one goes later', () => {
    const s = putOnBeat(songOf(...row), all, 1);
    expect(ends([...s.tracks[0].clips].sort((a, b) => a.start - b.start)).map(([a, b]) => [a, +b.toFixed(3)])).toEqual([[4, 5], [5, 5.8], [6, 7], [7, 9]]);
    // What a piece begins with stays
    expect(s.tracks[0].clips.map(c => c.audio!.at)).toEqual([0, 0, 0, 0]);
    expect(onBeat(s.tracks[0].clips, all, T, 1)).toEqual([]);
  });

  it('keeps two apart that would come to the same place, and never changes their order', () => {
    const close = [clip(4, 0.2), clip(4.2, 0.9), clip(5.1, 1)], done = onBeat(close, close.map(c => c.id), T, 1);
    expect(done.map(c => [c.id, c.start, +c.length.toFixed(3)])).toEqual([['a4.2', 4.2, 0.8], ['a5.1', 5, 1]]);
    // One that is not named stays, and none goes past it
    const past = onBeat([clip(4.6, 0.2), clip(4.8, 1)], ['a4.6'], T, 1);
    expect(past).toEqual([]);
  });

  it('leaves everything where it is without a grid', () => { expect(onBeat(row, all, T, 0)).toEqual([]); });
});
