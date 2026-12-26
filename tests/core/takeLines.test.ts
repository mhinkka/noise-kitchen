// The volume painted along recordings: the points, painting them on the timeline, what plays, and that they stay with the sound through every edit.
import { describe, expect, it } from 'vitest';
import { audioStarting, isAudioClip, sanitizeTake, type AudioClip, type AudioTake } from '../../src/core/audioClips';
import { withBpm } from '../../src/core/audioTime';
import { withBack } from '../../src/core/audioTurn';
import { splitClips } from '../../src/core/clipCut';
import { gainPoints } from '../../src/core/clipFades';
import { lineSpots, painted, paintedPieces, settledLine, withoutLine } from '../../src/core/clipPainting';
import { wholeAgain } from '../../src/core/joinClips';
import { putClip, sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { compactSong, expandSong } from '../../src/core/songShare';
import { secondsBetween } from '../../src/core/songTime';
import { choicesOf, withChoice } from '../../src/core/takeChoices';
import { gainOfLine, linePart, lineOfGain, lineValue, MAX_TAKE_POINTS, paintedOver, playedLine, sanitizeLine, thinned, type TakePoint } from '../../src/core/takeLines';
import { resizeClip } from '../../src/core/timeline';
import { voicePatch } from '../fixtures';

const clip = (start: number, length: number, audio: Partial<AudioTake> = {}, id = `a${start}`): AudioClip =>
  ({ id, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-a', at: 0, secs: 10, ...audio } });
/** At 60 bpm a beat is a second. */
const songOf = (clips: readonly AudioClip[], bpm = 60): Song => { const s = { ...songFromPatch(voicePatch()), bpm }; return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s); };
const T60 = { bpm: 60 }, down = lineOfGain;
/** How loud what is heard at a beat plays, by its points as they are scheduled. */
function heardAt(s: Song, beat: number): number {
  return audioStarting(s.tracks[0].clips, 0, 200, s, false).filter(p => beat >= p.start && beat < p.end).reduce((sum, p) => {
    const x = secondsBetween(s, p.start, beat), points = gainPoints(p, { late: 0, length: secondsBetween(s, p.start, p.end), offset: p.offset, rest: 100 });
    const i = points.findIndex(q => q[0] > x), a = points[i - 1], b = points[i];
    return sum + (i < 1 ? 0 : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]));
  }, 0);
}
const heard = (s: Song, beats: readonly number[]) => beats.map(b => +heardAt(s, b).toFixed(2));

describe('the points of a line', () => {
  it('are joined by straight lines, keep the value of the ends outside, and jump where two are at one moment', () => {
    const line: TakePoint[] = [[1, 0], [3, 1], [3, 0.5], [5, 0.5]];
    expect([0, 2, 3, 4, 9].map(s => lineValue(line, s))).toEqual([0, 0.5, 0.5, 0.5, 0.5]);
    expect(lineValue(line, 3, 'before')).toBe(1);
    expect(lineValue(undefined, 3)).toBe(1);
  });

  it('are painted over from one moment to another, and stay as they were outside it', () => {
    const line = paintedOver(undefined, [[2, 0.5], [4, 0.5]], 10);
    expect(line).toEqual([[2, 1], [2, 0.5], [4, 0.5], [4, 1]]);
    expect(paintedOver(line, [[3, 0], [10, 0]], 10)).toEqual([[2, 1], [2, 0.5], [3, 0.5], [3, 0], [10, 0]]);
    expect([0, 0.5, 1].map(d => +down(gainOfLine(d)).toFixed(6))).toEqual([0, 0.5, 1]);
  });

  it('are as few as draw the same line, and none where nothing changes', () => {
    const many = Array.from({ length: 1001 }, (_, i): TakePoint => [i / 100, i < 500 ? 1 : 0.25]);
    expect(thinned(many)).toEqual([[0, 1], [4.99, 1], [5, 0.25], [10, 0.25]]);
    expect(thinned([[0, 1], [4, 1]])).toBeUndefined();
    const wave = Array.from({ length: 4001 }, (_, i): TakePoint => [i / 400, 1 + 0.5 * Math.sin(i / 200)]), thin = thinned(wave)!;
    expect(thin.length).toBeLessThan(120);
    for (const [s, v] of wave) expect(Math.abs(down(lineValue(thin, s)) - down(v))).toBeLessThan(0.0041);
  });

  it('are read back only if they are any good', () => {
    expect(sanitizeLine([[4, 9], [2, 0.5], ['x', 1], [99, -1]], 10)).toEqual([[2, 0.5], [4, 4], [10, 0]]);
    for (const x of [undefined, 'x', [], [[1, 1]]]) expect(sanitizeLine(x, 10)).toBeUndefined();
    expect(sanitizeLine(Array.from({ length: MAX_TAKE_POINTS + 5 }, (_, i) => [i / 1000, 0.5]), 10)).toHaveLength(MAX_TAKE_POINTS);
    expect(sanitizeTake({ sample: 'smp-a', at: 0, secs: 10, levels: [[1, 0.5]] })!.levels).toEqual([[1, 0.5]]);
  });

  it('go with a part of the recording, and take a moment to jump as they play, also backwards', () => {
    expect(linePart([[1, 0], [3, 1]], 2, 6)).toEqual([[0, 0.5], [1, 1], [4, 1]]);
    expect(playedLine([[2, 1], [2, 0.5]], 10, false)).toEqual([[1.998, 1], [2.002, 0.5]]);
    expect(playedLine([[2, 1], [2, 0.5]], 10, true)).toEqual([[7.998, 0.5], [8.002, 1]]);
  });
});

describe('painting on the timeline', () => {
  it('goes on from one piece into the next, and changes nothing where there is no recording', () => {
    const [a, b, c] = paintedPieces([clip(0, 4), clip(6, 4), clip(12, 2)], [], T60, { beat: 8, down: down(0.25) }, { beat: 2, down: down(0.25) });
    expect(a.audio.levels).toEqual([[2, 1], [2, 0.25], [4, 0.25], [4, 1]]);
    expect(b.audio.levels).toEqual([[0, 0.25], [2, 0.25], [2, 1]]);
    expect(c.audio.levels).toBeUndefined();
  });

  it('paints the selected piece where two overlap, or else the later one', () => {
    const two = [clip(0, 4), clip(2, 4)], line = [{ beat: 0, down: 1 }, { beat: 6, down: 1 }] as const;
    const heardOf = (cs: AudioClip[]) => cs.map(c => c.audio.levels?.filter(p => p[1] === 0).map(p => p[0]));
    expect(heardOf(paintedPieces(two, [], T60, ...line))).toEqual([[0, 2], [0, 4]]);
    expect(heardOf(paintedPieces(two, ['a0'], T60, ...line))).toEqual([[0, 4], [2, 4]]);
  });

  it('plays what was painted at its place, whichever way and however fast the recording plays', () => {
    for (const audio of [{}, { back: true }, { bpm: 120 }, { bpm: 90, back: true }, { bpm: 60, paces: [{ beat: 0, bpm: 60 }, { beat: 3, bpm: 90 }] }, { at: -2 }]) {
      const c = painted(clip(1, 4, audio), T60, { beat: 2, down: down(1) }, { beat: 4, down: down(0) }), s = songOf([c]);
      const [one, two, three] = heard(s, [1.5, 3, 4.5]);
      expect([one, three]).toEqual([1, 1]);
      expect(two).toBeCloseTo(gainOfLine((down(1) + down(0)) / 2), 1);
      const spots = lineSpots(settledLine(c), T60, 0, 20)[0];
      expect([spots[0].beat, spots[spots.length - 1].beat].map(b => +b.toFixed(3))).toEqual([1, 5]);
      for (const [i, p] of spots.entries()) if (i) expect(p.beat).toBeGreaterThanOrEqual(spots[i - 1].beat - 1e-9);
      expect(spots.find(p => p.beat >= 3)!.down).toBeCloseTo((down(1) + down(0)) / 2, 1);
    }
  });

  it('paints every round of a repeating clip alike', () => {
    const c = painted({ ...clip(0, 6), loop: 2 }, T60, { beat: 3, down: down(0.5) }, { beat: 4, down: down(0.5) });
    expect(heard(songOf([c]), [0.5, 1.5, 2.5, 3.5, 5.5])).toEqual([1, 0.5, 1, 0.5, 0.5]);
    expect(lineSpots(c, T60, 0, 6)).toHaveLength(3);
  });
});

describe('what is painted', () => {
  const c = settledLine(painted(clip(0, 8), T60, { beat: 3, down: down(0.25) }, { beat: 5, down: down(0.25) })), whole = songOf([c]), at = [1, 2.9, 3.1, 4.5, 5.2, 7];
  const LOUD = [1, 1, 0.25, 0.25, 1, 1];

  it('stays with the sound when the clip is moved, split, trimmed, joined again and kept', () => {
    expect(heard(whole, at)).toEqual(LOUD);
    const cut = splitClips(whole, ['a0'], 4).song, ids = cut.tracks[0].clips.map(x => x.id);
    expect(heard(cut, at)).toEqual(LOUD);
    expect(wholeAgain(cut, ids)!.tracks[0].clips.map(x => x.audio!.levels)).toEqual([c.audio.levels]);
    const other = { ...cut, tracks: cut.tracks.map(t => ({ ...t, clips: t.clips.map((x, i) => (i ? withoutLine(x, 'levels') : x)) })) };
    expect(wholeAgain(other, ids)).toBeUndefined();
    const t = whole.tracks[0].id;
    expect(heard(putClip(whole, t, { ...c, start: 2 }), at.map(b => b + 2))).toEqual(LOUD);
    expect(heard(putClip(whole, t, resizeClip(resizeClip(c, 'start', 2), 'end', 6)), [2.9, 3.1, 5.2])).toEqual([1, 0.25, 1]);
    expect(sanitizeSong(JSON.parse(JSON.stringify(whole)))!.tracks[0].clips[0].audio!.levels).toEqual(c.audio.levels);
    expect(expandSong(compactSong(whole))!.tracks[0].clips[0].audio!.levels).toEqual(c.audio.levels);
  });

  it('follows the sound when it is stretched or turned round, and the tempo of the song', () => {
    const t = whole.tracks[0].id, fitted = withBpm(c, 60, whole);
    expect(heard({ ...putClip(whole, t, fitted), bpm: 120 }, at)).toEqual(LOUD);
    const turned = withBack(c, true, whole) as AudioClip;
    expect(heard(putClip(whole, t, turned), at.map(b => 8 - b).reverse())).toEqual([...LOUD].reverse());
  });

  it('belongs to its take, multiplies the volume of the piece, and never plays louder than a clip may', () => {
    const two = { ...c, audio: { ...c.audio, spares: { now: 0, others: [{ sample: 'smp-b', secs: 8, off: 0 }] } } }, other = withChoice(two, 1);
    expect(isAudioClip(other) && [other.audio.sample, other.audio.levels]).toEqual(['smp-b', undefined]);
    expect(choicesOf(other.audio!)).toHaveLength(2);
    expect(withChoice(other, 0).audio!.levels).toEqual(c.audio.levels);
    expect(heard(songOf([{ ...c, audio: { ...c.audio, gain: 0.5 } }]), [1, 4])).toEqual([0.5, 0.13]);
    expect(heard(songOf([clip(0, 8, { gain: 3, levels: [[0, 3]] })]), [4])).toEqual([4]);
    expect(withoutLine(c, 'levels').audio).toEqual({ sample: 'smp-a', at: 0, secs: 10 });
  });
});
