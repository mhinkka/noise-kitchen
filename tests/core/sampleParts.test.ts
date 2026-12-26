// Leaving out of a song's file what no clip plays of its recordings: which parts are needed, and that the song plays the same from them.
import { describe, expect, it } from 'vitest';
import { audioStarting, type AudioTake } from '../../src/core/audioClips';
import { AROUND, partsNeeded, withParts, type SamplePart } from '../../src/core/sampleParts';
import { putClip, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { voicePatch } from '../fixtures';

const clip = (start: number, length: number, audio: Partial<AudioTake>, more: Partial<Clip> = {}): Clip =>
  ({ id: `a${start}`, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-long', at: 0, secs: 60, ...audio }, ...more });
const songOf = (clips: readonly Clip[], more: Partial<Song> = {}): Song => { const s = { ...songFromPatch(voicePatch()), bpm: 120, ...more }; return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s); };
const needed = (s: Song) => [...partsNeeded(s)].map(([id, parts]) => [id, ...parts.map(p => [+p.from.toFixed(3), +p.to.toFixed(3)])]);
const cut = (s: Song) => withParts(s, new Map([...partsNeeded(s)].map(([id, parts]) => [id, parts.map((p, i): SamplePart => ({ ...p, id: `${id}-part-${i}` }))])));
/** What plays when, and from which second of the whole recording, as it was before parts were made of it. */
const plays = (s: Song, parts?: ReadonlyMap<string, readonly { from: number; to: number }[]>) => audioStarting(s.tracks[0].clips, 0, 200, s, false).map(p => {
  const c = s.tracks[0].clips.find(x => x.id === p.clip)!, [id, i] = p.sample.split('-part-'), part = i === undefined ? undefined : parts?.get(id)![+i];
  // The place in the sound that is played, along the map it is stretched by, then in the whole recording
  const { map } = p.fitted ?? { map: [[0, 0], [1, 1]] }, k = Math.max(1, map.findIndex(m => m[1] >= p.offset)), a = map[k - 1], b = map[k];
  const into = a[0] + ((p.offset - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), at = c.audio!.back ? c.audio!.secs - into : into;
  return [p.start, p.end, +(at + (part?.from ?? 0)).toFixed(3)];
});
const alike = (s: Song) => { const parts = partsNeeded(s); expect(parts.size).toBeGreaterThan(0); expect(plays(cut(s), parts)).toEqual(plays(s)); };

describe('the parts of recordings that a song needs', () => {
  it('are what its clips play, with a little around, near ones together', () => {
    const s = songOf([clip(0, 4, { at: -20 }), clip(8, 4, { at: -28 }), clip(20, 2, { at: -80 })]);
    expect(needed(s)).toEqual([['smp-long', [10 - AROUND, 16 + AROUND], [40 - AROUND, 41 + AROUND]]]);
    expect(cut(s).tracks[0].clips.map(c => c.audio!.sample)).toEqual(['smp-long-part-0', 'smp-long-part-0', 'smp-long-part-1']);
    alike(s);
  });

  it('are all of it where nearly everything plays, and where rounds or the instrument need it', () => {
    expect(needed(songOf([clip(0, 118, {})]))).toEqual([]);
    expect(needed(songOf([clip(0, 4, { rounds: { first: 2, each: 2, count: 5, now: 0 } })]))).toEqual([]);
    const s = songOf([clip(0, 4, {})]), held = { ...s, tracks: s.tracks.map(t => ({ ...t, instrument: { modules: [{ id: 'x', type: 'sampler' as const, params: {}, sample: 'smp-long' }], cables: [] } })) };
    expect(needed(s)).toHaveLength(1);
    expect(needed(held)).toEqual([]);
  });

  it('play the same when fitted, backwards, repeating, or stretched between hits', () => {
    const paces = [{ beat: 0, bpm: 60 }, { beat: 10, bpm: 90 }, { beat: 25, bpm: 45 }];
    for (const audio of [{ bpm: 90 }, { back: true }, { bpm: 60, paces }, { bpm: 60, paces, back: true }]) alike(songOf([clip(4, 6, { at: -14, ...audio })]));
    alike(songOf([clip(4, 12, { at: -14 }, { loop: 4 })]));
    alike(songOf([clip(4, 6, { at: -14, bpm: 90 })], { tempos: [{ beat: 6, bpm: 100 }] }));
    // Its own speed, begun before the clip, would be at another place after a change of tempo
    expect(needed(songOf([clip(4, 6, { at: -14 })], { tempos: [{ beat: 6, bpm: 100 }] }))).toEqual([]);
  });

  it('keep the other takes of a clip, at their places', () => {
    const s = songOf([clip(4, 6, { at: -20, spares: { now: 1, others: [{ sample: 'smp-first', secs: 50, off: 4 }] } })]);
    expect(needed(s)).toEqual([['smp-first', [8 - AROUND, 11 + AROUND]], ['smp-long', [10 - AROUND, 13 + AROUND]]]);
    const { audio } = cut(s).tracks[0].clips[0];
    expect(audio).toMatchObject({ sample: 'smp-long-part-0', secs: 5, spares: { now: 1, others: [{ sample: 'smp-first-part-0', secs: 5 }] } });
    // 9 seconds of the one that plays are gone before the clip, and 7 of the other: 18 and 14 beats
    expect([audio!.at, audio!.spares!.others[0].off]).toEqual([-2, 0]);
    alike(s);
  });
});
