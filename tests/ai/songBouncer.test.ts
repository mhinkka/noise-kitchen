// The assistant's recordings of clips and tracks, with renders made up in place of audio.
import { describe, expect, it, vi } from 'vitest';
import { SongBouncer } from '../../src/ai/songBouncer';
import { SongEditor } from '../../src/ai/songEditor';
import type { BounceWork } from '../../src/audio/bouncer';
import { readWav } from '../../src/core/wavFile';
import { makeClip, putClip, songFromPatch, type Song } from '../../src/core/song';
import { voicePatch } from '../fixtures';

function bouncer(level = 0.5) {
  const first = songFromPatch(voicePatch()), id = first.tracks[0].id;
  let song: Song = putClip(first, id, { ...makeClip(0, 4, [{ pitch: 60, start: 0, length: 1, vel: 1 }]), id: 'c1' });
  const kept: [string, ArrayBuffer][] = [], commit = vi.fn();
  const work: BounceWork = {
    render: async () => ({ rate: 8000, channels: [Float32Array.from({ length: 8000 }, () => level)] }),
    keep: async (name, wav) => { kept.push([name, wav]); return { sample: `smp-${kept.length}` }; },
  };
  const editor = new SongEditor({ song: () => song, shownTrack: () => id, world: () => { throw new Error('not needed'); }, setSong: s => { song = s; }, openTransaction: () => {}, commit, rendered: async () => {} });
  return { set: (s: Song) => { song = s; }, kept, commit, editor, song: () => song, run: (input: unknown, signal = new AbortController().signal) => new SongBouncer(work, editor, () => song, async () => () => [0, 0.5, 1].map(at => ({ at, strength: 1 }))).run(input, signal) };
}

describe('the assistant recording a sound', () => {
  it('puts a recording in the place of a clip, as part of the answer’s one step', async () => {
    const b = bouncer(), r = await b.run({ clips: ['c1'] }), [clip] = b.song().tracks[0].clips;
    expect(r.error).toBe(false);
    expect(clip.audio?.sample).toBe('smp-1');
    expect(JSON.parse(r.text).idsOfWhatWasMade).toEqual({ 'recording 1': clip.id });
    expect(readWav(b.kept[0][1])!.channels[0][10]).toBeCloseTo(0.5, 2);
    b.editor.ended();
    expect(b.commit).toHaveBeenCalledWith('Assistant: Turned a clip into a recording');
  });

  it('puts those of a track on a new one, whose id it tells', async () => {
    const b = bouncer(), r = await b.run({ track: b.song().tracks[0].id });
    expect(b.song().tracks).toHaveLength(2);
    expect(JSON.parse(r.text).idsOfWhatWasMade.track).toBe(b.song().tracks[1].id);
  });

  it('joins recordings, and slices one to keys', async () => {
    const rec = (id: string, start: number, more = {}) => ({ id, kind: 'audio' as const, start, length: 2, notes: [], audio: { sample: 'smp-r', at: 0, secs: 9, ...more } });
    const b = bouncer(), id = b.song().tracks[0].id, with2 = putClip(putClip(b.song(), id, rec('r1', 8)), id, rec('r2', 10, { gain: 0.5 }));
    b.set(with2);
    const joined = await b.run({ join: ['r1', 'r2'] });
    expect(JSON.parse(joined.text).idsOfWhatWasMade).toEqual({ 'recording 1': 'r1' });
    expect(b.kept).toHaveLength(1);
    // Those only split need no new sample
    b.set(putClip(putClip(b.song(), id, rec('r3', 20)), id, rec('r4', 22, { at: -2 })));
    await b.run({ join: ['r3', 'r4'] });
    expect(b.kept).toHaveLength(1);
    expect(b.song().tracks[0].clips.find(c => c.id === 'r3')!.length).toBe(4);
    const sliced = JSON.parse((await b.run({ sliceToKeys: ['r3'] })).text).idsOfWhatWasMade;
    expect(b.kept).toHaveLength(4);
    expect(b.song().tracks[1]).toMatchObject({ id: sliced.track, clips: [{ id: sliced.notes, kind: 'notes' }] });
    expect((await b.run({ join: ['r1'] })).text).toMatch(/two or more/);
    expect((await b.run({ sliceToKeys: ['c1'] })).text).toMatch(/holds notes/);
  });

  it('says what is wrong, and then keeps nothing', async () => {
    const stopped = new AbortController(); stopped.abort();
    for (const [b, input, says, signal] of [
      [bouncer(), {}, /either clips or a track/], [bouncer(), { clips: ['x'] }, /no clip/], [bouncer(0), { clips: ['c1'] }, /Nothing is heard/], [bouncer(), { clips: ['c1'] }, /stopped/, stopped.signal],
    ] as const) {
      const was = b.song(), r = await b.run(input, signal);
      expect(r.error).toBe(true);
      expect(r.text).toMatch(says);
      expect(b.song()).toBe(was);
    }
  });
});
