// Joining recordings into one, and slicing them to the keys of a MULTI.
import { describe, expect, it } from 'vitest';
import { isAudioClip, type AudioTake } from '../../src/core/audioClips';
import { bounceCuts, bounceJobs, withBounced } from '../../src/core/bounce';
import { cutAtAll } from '../../src/core/hits';
import { wholeAgain } from '../../src/core/joinClips';
import { FIRST_KEY, planSlices, type Slices } from '../../src/core/slices';
import { makeClip, putClip, sanitizeSong, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { voicePatch } from '../fixtures';

const clip = (id: string, start: number, length: number, audio: Partial<AudioTake> = {}, more: Partial<Clip> = {}): Clip =>
  ({ id, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-one', at: 0, secs: 40, ...audio }, ...more });
const songOf = (...clips: Clip[]): Song => { const s = { ...songFromPatch(voicePatch()), bpm: 60 }; return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s); };
const clipsOf = (s: Song) => [...s.tracks[0].clips].sort((a, b) => a.start - b.start);
/** A hit each second, the ones named weaker than the rest. */
const hits = (count: number, weak: number[] = []) => () => Array.from({ length: count }, (_, i) => ({ at: i, strength: weak.includes(i) ? 0.1 : 1 }));
const planned = (s: Song, ids: string[], h = hits(0)) => { const p = planSlices(s, ids, h); if (typeof p === 'string') throw new Error(p); return p; };
const madeOf = (p: Slices) => new Map(p.pieces.map((c, i) => [c.id, [clip(`m${i}`, 0, 1, { sample: `smp-${i}` })]]));

describe('joining recordings', () => {
  it('makes those that were only split whole again, without a new sample', () => {
    const s = songOf(clip('a', 4, 8)), cut = cutAtAll(s, [{ id: 'a', beats: [5, 7, 9] }]).song, ids = clipsOf(cut).map(c => c.id);
    expect(ids).toHaveLength(4);
    expect(wholeAgain(cut, ids)!.tracks[0].clips).toEqual(s.tracks[0].clips);
    expect(wholeAgain(putClip(cut, cut.tracks[0].id, { ...clipsOf(cut)[1], start: 5.5 }), ids)).toBeUndefined();
  });

  it('is refused where one has several takes, also for the parts of one that was split', () => {
    const under = { sample: 'smp-under', secs: 40, off: 0 }, s = songOf(clip('a', 4, 8, { spares: { now: 1, others: [under] } }), clip('b', 12, 2)), cut = cutAtAll(s, [{ id: 'a', beats: [8] }]).song;
    for (const [x, ids] of [[s, ['a', 'b']], [cut, clipsOf(cut).map(c => c.id).filter(i => i !== 'b')]] as const) {
      expect(ids).toHaveLength(2);
      expect(wholeAgain(x, ids)).toBeUndefined();
      expect(() => bounceJobs(x, { join: [...ids] })).toThrow(/single take/);
    }
  });

  it('renders others from the first to the last, without the instrument, and puts the one in their place', () => {
    const s = songOf(clip('a', 4, 1), clip('b', 6, 2, { gain: 2 }), clip('c', 20, 1)), what = { join: ['b', 'a'] }, [{ part, clip: id }] = bounceJobs(s, what);
    expect(id).toBe('a');
    expect(part).toMatchObject({ start: 4, from: 4, to: 8, tail: 0, into: 'clip', song: { tracks: [{ instrument: { modules: [] }, clips: [{ id: 'a' }, { id: 'b' }] }] } });
    const [cut, ...more] = bounceCuts(part, { rate: 1000, channels: [new Float32Array(4000).fill(0.5)] });
    expect(more).toEqual([]);
    expect(cut.clip).toMatchObject({ start: 4, length: 4 });
    expect(cut.clip.audio.fadeOut).toBeUndefined(); // sound up to its very end is not a tail to fade
    const next = withBounced(s, what, new Map([['a', [{ ...cut.clip, audio: { ...cut.clip.audio, sample: 'smp-new' } }]]]));
    expect(clipsOf(next).map(c => [c.id, c.start, c.length, c.audio!.sample])).toEqual([['a', 4, 4, 'smp-new'], ['c', 20, 1, 'smp-one']]);
  });

  it('is refused for a single one, and over another clip in between', () => {
    const s = songOf(clip('a', 4, 1), clip('b', 6, 2)), id = s.tracks[0].id;
    expect(() => bounceJobs(s, { join: ['a'] })).toThrow(/two or more/);
    expect(() => bounceJobs(putClip(s, id, { ...makeClip(5, 0.5), id: 'n' }), { join: ['a', 'b'] })).toThrow(/between them/);
    expect(bounceJobs(putClip(s, id, clip('over', 4.5, 1)), { join: ['a', 'b'] })).toHaveLength(1); // laid over one of them already
  });
});

describe('slicing to keys', () => {
  it('cuts a recording at its hits, and plays the pieces where they were', () => {
    const s = songOf(clip('a', 4, 4)), p = planned(s, ['a'], hits(4)), next = withBounced(s, { slice: p }, madeOf(p)), [old, fresh] = next.tracks;
    expect(p.pieces).toHaveLength(4);
    expect(bounceJobs(s, { slice: p }).map(j => j.clip)).toEqual(p.pieces.map(c => c.id));
    expect(old).toMatchObject({ off: true, clips: s.tracks[0].clips });
    const [notes] = fresh.clips, zones = fresh.instrument.modules.find(m => m.type === 'multi')!.multi!.zones;
    expect(notes).toMatchObject({ start: 4, length: 4, kind: 'notes' });
    expect(notes.notes.map(n => n.pitch)).toEqual([0, 1, 2, 3].map(i => FIRST_KEY + i));
    expect(notes.notes.map(n => Math.round(n.start * 10) / 10)).toEqual([0, 1, 2, 3]);
    expect(zones.map(z => [z.low, z.high, z.root, z.sample])).toEqual([0, 1, 2, 3].map(i => [36 + i, 36 + i, 36 + i, `smp-${i}`]));
    expect(sanitizeSong(JSON.parse(JSON.stringify(next)))!.tracks[1].instrument.modules.find(m => m.type === 'multi')!.multi!.zones).toEqual(zones);
  });

  it('gives the rounds of a loop the same keys, and leaves out the weakest hits where there are too many', () => {
    const loop = planned(songOf(clip('a', 0, 16, { secs: 4 }, { loop: 4 })), ['a'], hits(4));
    expect(loop.pieces).toHaveLength(4);
    expect(loop.plays.map(p => p.piece)).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3]);
    expect(loop.fewer).toBe(false);
    const weak = [3, 7, 11, 15], many = planned(songOf(clip('a', 0, 20)), ['a'], hits(20, weak));
    expect(many.fewer).toBe(true);
    expect(many.plays.map(p => Math.round(p.start))).toEqual(Array.from({ length: 20 }, (_, i) => i).filter(i => !weak.includes(i)));
  });

  it('takes several as they are cut, and only those away from a track that has more to play', () => {
    const s = songOf(clip('a', 0, 2), clip('b', 3, 1, { at: -8 }), clip('c', 8, 1)), p = planned(s, ['a', 'b'], hits(4)), next = withBounced(s, { slice: p }, madeOf(p));
    expect(p.plays.map(x => [x.start, x.length])).toEqual([[0, 2], [3, 1]]);
    expect(next.tracks[0].off).toBeUndefined();
    expect(next.tracks[0].clips.filter(isAudioClip).map(c => c.id)).toEqual(['c']);
    // A silent piece gets no key
    const one = withBounced(s, { slice: p }, new Map([...madeOf(p)].slice(1)));
    expect(one.tracks[1].clips[0]).toMatchObject({ start: 3, notes: [{ pitch: FIRST_KEY + 1, start: 0 }] });
  });

  it('says why it cannot', () => {
    const apart = Array.from({ length: 17 }, (_, i) => clip(`x${i}`, i * 2, 1, { at: -i * 2 }));
    expect(planSlices(songOf(clip('a', 0, 4)), ['a'], hits(0))).toMatch(/No hits/);
    expect(planSlices(songOf(...apart), apart.map(c => c.id), hits(0))).toMatch(/17 different/);
    expect(planSlices(songOf(clip('a', 0, 70, { secs: 200 }), clip('b', 80, 1)), ['a', 'b'], hits(0))).toMatch(/60 seconds/);
  });
});
