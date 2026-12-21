// The lanes of clips: what falls due as the song plays, painting, clips that change, and what is kept of saved ones.
import { describe, expect, it } from 'vitest';
import { laneAt, laneEvents, paintLane, sanitizeLanes, shiftLane, strokeTo, withLane, type LanePoint, type Lanes } from '../../src/core/lanes';
import { putLane } from '../../src/core/notes';
import { makeClip, putClip, sanitizeSong, songFromPatch, type Clip } from '../../src/core/song';
import { compactSong, expandSong } from '../../src/core/songShare';
import { resizeClip } from '../../src/core/timeline';
import { voicePatch } from '../fixtures';

const clip = (start: number, length: number, lanes?: Lanes, loop?: number): Clip => ({ ...makeClip(start, length), ...(lanes ? { lanes } : {}), ...(loop ? { loop } : {}) });
const flat = (e: { beat: number; value: number }[]) => e.map(x => [x.beat, x.value]);

describe('a lane as the song plays', () => {
  it('moves at its points, and is at rest again where the clip ends', () => {
    const clips = [clip(4, 4, { bend: [[1, 2], [2, -1], [9, 5]] })];
    expect(flat(laneEvents(clips, 'bend', 0, 100))).toEqual([[4, 0], [5, 2], [6, -1], [8, 0]]);
    expect(flat(laneEvents(clips, 'bend', 5, 6))).toEqual([[5, 2]]);
    expect([3, 5, 7.9, 8].map(b => laneAt(clips, 'bend', b))).toEqual([0, 2, -1, 0]);
    expect(laneEvents(clips, 'mod', 0, 100)).toEqual([]);
  });

  it('starts over with every round of a repeating clip', () => {
    const clips = [clip(0, 5, { mod: [[1, 1]] }, 2)];
    expect(flat(laneEvents(clips, 'mod', 0, 9))).toEqual([[0, 0], [1, 1], [2, 0], [3, 1], [4, 0], [5, 0]]);
    expect([1.5, 2.5, 3.5].map(b => laneAt(clips, 'mod', b))).toEqual([1, 0, 1]);
  });

  it('holds volume after the clip, so that what rings on does not come back, until the next one', () => {
    const clips = [clip(0, 4, { vol: [[2, 0]] }), clip(8, 4)];
    expect(flat(laneEvents(clips, 'vol', 0, 20))).toEqual([[0, 1], [2, 0], [8, 1]]);
    expect([1, 3, 6, 9].map(b => laneAt(clips, 'vol', b))).toEqual([1, 0, 0, 1]);
  });

  it('ends one clip before the next begins on the same beat', () => {
    const clips = [clip(4, 4, { bend: [[0, 1]] }), clip(0, 4, { bend: [[0, 2]] })];
    expect(flat(laneEvents(clips, 'bend', 0, 8))).toEqual([[0, 2], [4, 0], [4, 1]]);
  });
});

describe('painting a lane', () => {
  it('fills the cells of a stroke along a line, whichever way it goes', () => {
    expect([...strokeTo(new Map(), { beat: 0, value: 0 }, { beat: 1, value: 1 }, 0.25)]).toEqual([[0, 0], [1, 0.25], [2, 0.5], [3, 0.75], [4, 1]]);
    expect([...strokeTo(new Map([[0, 9]]), { beat: 0.5, value: 1 }, { beat: 0, value: 0 }, 0.25)]).toEqual([[0, 0], [2, 1], [1, 0.5]]);
  });

  it('changes only what was painted', () => {
    const points: LanePoint[] = [[0, 1], [2, 0.5]];
    expect(paintLane(points, new Map([[4, 0.2], [5, 0.2]]), 0.25, 0)).toEqual([[0, 1], [1, 0.2], [1.5, 1], [2, 0.5]]);
    expect(paintLane(points, new Map([[7, 0], [8, 0]]), 0.25, 0)).toEqual([[0, 1], [1.75, 0], [2.25, 0.5]]);
    expect(paintLane(undefined, new Map([[0, 0]]), 0.25, 0)).toEqual([]);
  });

  it('leaves nothing behind when a clip is cleared', () => {
    const s = songFromPatch(voicePatch()), c = clip(0, 4), at = putClip(s, s.tracks[0].id, c);
    const bent = putLane(at, c.id, 'bend', [[1, 2]]);
    expect(bent.tracks[0].clips[0].lanes).toEqual({ bend: [[1, 2]] });
    expect(putLane(bent, c.id, 'bend', []).tracks[0].clips[0]).not.toHaveProperty('lanes');
    expect(withLane(c, 'vol', [[0, 1]])).not.toHaveProperty('lanes');
  });
});

describe('a clip made shorter or longer at its start', () => {
  it('keeps its lanes where they are in the song', () => {
    const c = clip(4, 4, { bend: [[1, 2], [3, 0]] }), later = resizeClip(c, 'start', 6);
    expect(later.lanes).toEqual({ bend: [[-1, 2], [1, 0]] });
    expect([6, 6.9, 7].map(b => laneAt([later], 'bend', b))).toEqual([2, 2, 0]);
    expect(resizeClip(later, 'start', 4).lanes).toEqual(c.lanes);
  });

  it('turns the rounds of a repeating one', () => {
    const points: LanePoint[] = [[1, 1], [2, 0]], was = [clip(0, 16, { mod: points }, 4)], now = [clip(1.5, 14.5, { mod: shiftLane(points, 1.5, 4, 0) }, 4)];
    for (let b = 1.5; b < 16; b += 0.25) expect(laneAt(now, 'mod', b), `beat ${b}`).toBe(laneAt(was, 'mod', b));
  });
});

describe('saved lanes', () => {
  it('are kept with the song, in files and in links', () => {
    const s = songFromPatch(voicePatch()), lanes: Lanes = { bend: [[0.5, -2]], pan: [[0, 0.25], [1, 0]] };
    const song = putClip(s, s.tracks[0].id, clip(0, 4, lanes));
    expect(sanitizeSong(JSON.parse(JSON.stringify(song)))!.tracks[0].clips[0].lanes).toEqual(lanes);
    expect(expandSong(JSON.parse(JSON.stringify(compactSong({ ...song, tempos: [{ beat: 4, bpm: 90 }] }))))).toMatchObject({ tempos: [{ beat: 4, bpm: 90 }], tracks: [{ clips: [{ lanes }] }] });
  });

  it('are put in order and in range, without what cannot be read', () => {
    expect(sanitizeLanes({ mod: [[2, 9], [1, 0.5], ['x', 1], null], vol: 'no', bend: [[0, 0]], other: [[0, 1]] }, 100)).toEqual({ mod: [[1, 0.5], [2, 1]] });
    expect([sanitizeLanes(null, 1), sanitizeLanes({}, 1)]).toEqual([undefined, undefined]);
  });
});
