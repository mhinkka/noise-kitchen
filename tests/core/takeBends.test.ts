// The pitch painted along recordings: what is made of it, and that it stays with the sound through every edit. The points are those of the volume (takeLines.test.ts).
import { describe, expect, it } from 'vitest';
import { audioStarting, isAudioClip, type AudioClip, type AudioTake } from '../../src/core/audioClips';
import { fittedFor, withBpm } from '../../src/core/audioTime';
import { takeMarks, withBack, withSemis } from '../../src/core/audioTurn';
import { splitClips } from '../../src/core/clipCut';
import { paintedPieces, settledLine, withoutLine } from '../../src/core/clipPainting';
import { wholeAgain } from '../../src/core/joinClips';
import { putClip, songFromPatch, type Song } from '../../src/core/song';
import { compactSong, expandSong } from '../../src/core/songShare';
import { withChoice } from '../../src/core/takeChoices';
import { LINES, MAX_BEND_ST, sanitizeLine, thinned, type TakePoint } from '../../src/core/takeLines';
import { voicePatch } from '../fixtures';

const clip = (start: number, length: number, audio: Partial<AudioTake> = {}, id = `a${start}`): AudioClip =>
  ({ id, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-a', at: 0, secs: 10, ...audio } });
/** At 60 bpm a beat is a second. */
const songOf = (clips: readonly AudioClip[]): Song => { const s = { ...songFromPatch(voicePatch()), bpm: 60 }; return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s); };
/** What is made for a clip. */
const madeFor = (c: AudioClip) => fittedFor(c, T60, c.start + c.audio.at, c.audio);
const T60 = { bpm: 60 }, down = LINES.bends.downOf;
const LINE: TakePoint[] = [[2, 0], [4, 2], [4, 0]];
const only = (s: Song) => s.tracks[0].clips.filter(isAudioClip);
const paint = (cs: readonly AudioClip[], from: number, to: number, a: number, b = a) =>
  paintedPieces(cs, [], T60, { beat: from, down: down(a) }, { beat: to, down: down(b) }, 'bends').map(c => settledLine(c, 'bends'));

describe('the pitch painted along a recording', () => {
  it('rests at 0, in the middle of its height, and is read back within its limits', () => {
    expect([MAX_BEND_ST, 0, -MAX_BEND_ST].map(down)).toEqual([0, 0.5, 1]);
    expect(LINES.bends.valueOf(down(1.5))).toBeCloseTo(1.5, 9);
    expect(thinned([[0, 0], [3, 0]], 'bends')).toBeUndefined();
    expect(sanitizeLine([[1, 0], [2, 40]], 10, 'bends')).toEqual([[1, 0], [2, 12]]);
    expect(sanitizeLine([[1, 0]], 10, 'bends')).toBeUndefined();
  });

  it('is painted as a slide, and taken away, without touching the volume', () => {
    const [c] = paint([clip(0, 8, { levels: [[1, 0.5]] })], 2, 4, 0, 2);
    expect(c.audio.bends!.map(p => p.map(x => +x.toFixed(6)))).toEqual([[2, 0], [4, 2], [4, 0]]);
    expect(c.audio.levels).toEqual([[1, 0.5]]);
    expect(withoutLine(c, 'bends')).toEqual(clip(0, 8, { levels: [[1, 0.5]] }));
    expect(paint([c], 1, 5, 0)[0].audio.bends).toBeUndefined();
  });

  it('is made ahead with the recording, from its other end when it plays backwards, and only where it is needed', () => {
    expect(madeFor(clip(0, 8))).toBeUndefined();
    const f = madeFor(clip(0, 8, { bends: LINE }))!;
    expect(f.bends).toEqual(LINE);
    expect(f.secs).toBeCloseTo(10);
    expect(madeFor(clip(0, 8, { bends: LINE.map(p => [...p] as const) }))!.key).toBe(f.key);
    expect(madeFor(clip(0, 8, { bends: [[2, 0], [4, 2.01], [4, 0]] }))!.key).not.toBe(f.key);
    expect(madeFor(clip(0, 8, { bends: LINE, back: true }))!.bends).toEqual([[6, 0], [6, 2], [8, 0]]);
    // Of a long recording a part is made, whose moments begin with it
    const long = madeFor(clip(0, 8, { secs: 300, at: -100, bends: [[103, 0], [104, 1]] }))!;
    expect(long.part).toBeDefined();
    expect(long.bends!.map(p => p[0] + long.part!.from)).toEqual(expect.arrayContaining([103, 104]));
    expect(audioStarting([clip(0, 8, { bends: LINE })], 0, 1, T60, false)[0].fitted?.key ?? f.key).toBe(f.key);
  });

  it('is the same for pieces that go on into each other, so that they sound as one and can be whole again', () => {
    const whole = clip(0, 8), s = splitClips(songOf([whole]), [whole.id], 3).song, parts = only(s);
    expect(parts).toHaveLength(2);
    // Painted within the first piece only
    const done = paint(parts, 1, 2, 1), painted = done.reduce((x, c) => putClip(x, x.tracks[0].id, c), s);
    expect(done[1].audio.bends).toEqual(done[0].audio.bends);
    expect(only(wholeAgain(painted, done.map(c => c.id))!)).toHaveLength(1);
    // One moved away is painted by itself
    const apart = paint([parts[0], { ...parts[1], start: 5 }], 1, 2, 1);
    expect(apart[1].audio.bends).toBeUndefined();
  });

  it('stays through splitting, stretching, transposing, turning round, links and choosing takes', () => {
    const c = clip(0, 8, { bends: LINE }), song = songOf([c]);
    for (const p of only(splitClips(song, [c.id], 3).song)) expect(p.audio.bends).toEqual(LINE);
    for (const x of [withBpm(c, 90, T60), withSemis(c, 3), withBack(c, true, T60)]) expect(x.audio!.bends).toEqual(LINE);
    expect(only(expandSong(JSON.parse(JSON.stringify(compactSong(song))))!)[0].audio.bends).toEqual(LINE);
    const two = clip(0, 8, { bends: LINE, spares: { now: 0, others: [{ sample: 'smp-b', secs: 10, off: 0 }] } }), other = withChoice(two, 1);
    expect(other.audio!.bends).toBeUndefined();
    expect(withChoice(other, 0).audio!.bends).toEqual(LINE);
    expect(takeMarks(c.audio)).toBe('pitch painted');
  });
});
