// Audio clips: what is kept of them, and which pieces of their recordings start in a stretch of the song.
import { describe, expect, it } from 'vitest';
import { audioStarting, isAudioClip, songTakes, takeBeats } from '../../src/core/audioClips';
import { mergeOverlaps } from '../../src/core/clipOverlap';
import { putClip, sanitizeSong, songFromPatch, type Clip } from '../../src/core/song';
import { resizeClip } from '../../src/core/timeline';
import { voicePatch } from '../fixtures';

const take = (start: number, length: number, at = 0, secs = 4, loop?: number): Clip =>
  ({ id: `a${start}`, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-take1', at, secs }, ...(loop ? { loop } : {}) });
/** 60 bpm: a beat is a second. */
const T60 = { bpm: 60 };

describe('audio clips', () => {
  it('are kept through storage, and dropped when their recording is not a stored sample', () => {
    const s = songFromPatch(voicePatch());
    const raw = JSON.parse(JSON.stringify({ ...s, tracks: [{ ...s.tracks[0], clips: [take(2, 4, -1, 6), { ...take(8, 2), audio: { sample: 'builtin:kick', at: 0, secs: 1 } }] }] }));
    const back = sanitizeSong(raw)!.tracks[0].clips;
    expect(back).toHaveLength(1);
    expect(isAudioClip(back[0])).toBe(true);
    expect(back[0].audio).toEqual({ sample: 'smp-take1', at: -1, secs: 6 });
    expect(songTakes(sanitizeSong(raw)!)).toEqual(['smp-take1']);
  });

  it('start where the clip or the recording starts, and in the middle only after a jump', () => {
    const clips = [take(2, 4)];
    expect(audioStarting(clips, 0, 3, T60, false)).toMatchObject([{ start: 2, end: 6, offset: 0 }]);
    expect(audioStarting(clips, 3, 4, T60, false)).toEqual([]);
    expect(audioStarting(clips, 3, 4, T60, true)).toMatchObject([{ start: 3, offset: 1 }]);
    // A recording that starts later than its clip waits for its first sound
    expect(audioStarting([take(2, 4, 1)], 2, 3, T60, false)).toEqual([]);
    expect(audioStarting([take(2, 4, 1)], 3, 4, T60, false)).toMatchObject([{ start: 3, offset: 0 }]);
    // Cut at the start: it plays from further in
    expect(audioStarting([take(2, 4, -1.5)], 2, 3, T60, false)).toMatchObject([{ start: 2, offset: 1.5 }]);
  });

  it('come round in a repeating clip, and count seconds at the tempo', () => {
    expect(audioStarting([take(0, 8, 0, 2, 2)], 0, 8, T60, false).map(p => [p.start, p.end])).toEqual([[0, 2], [2, 4], [4, 6], [6, 8]]);
    expect(audioStarting([take(0, 4)], 1, 2, { bpm: 120 }, true)).toMatchObject([{ offset: 0.5 }]);
    expect(takeBeats({ bpm: 120 }, 0, 3)).toBeCloseTo(6);
    expect(audioStarting([take(0, 8, 0, 2)], 5, 6, T60, true)).toEqual([]); // the recording is over by then
  });

  it('keep their recording in place when their start is moved, and are not merged with others', () => {
    expect(resizeClip(take(2, 4), 'start', 3).audio!.at).toBe(-1);
    const empty = songFromPatch(voicePatch()), id = empty.tracks[0].id;
    const s = putClip(putClip(empty, id, take(0, 4)), id, take(2, 4));
    expect(mergeOverlaps(s, ['a2']).tracks[0].clips).toHaveLength(2);
  });
});

describe('changing a recording', () => {
  it('plays louder and quieter by steps, and back to as recorded', async () => {
    const { withGain, gainDb } = await import('../../src/core/audioClips');
    const louder = withGain(take(0, 4), 3);
    expect(gainDb(louder.audio!)).toBeCloseTo(3, 3);
    expect(withGain(louder, -3).audio).not.toHaveProperty('gain');
  });

  it('gets its whole recording back after its edges were trimmed', async () => {
    const { wholeTake } = await import('../../src/core/audioClips');
    const trimmed = resizeClip(resizeClip(take(2, 4), 'start', 3), 'end', 4); // 3 to 4 of a recording at 2 to 6
    expect(wholeTake(trimmed, T60)).toMatchObject({ start: 2, length: 4, audio: { at: 0 } });
    expect(wholeTake({ ...take(0, 8, -1, 2), loop: 1 }, T60)).toMatchObject({ start: 0, length: 8, loop: 2, audio: { at: 0 } });
  });
});
