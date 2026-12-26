// The rules behind the ways to write notes in the piano roll: painting velocities, step input, the drum view and chord stamps.
import { describe, expect, it } from 'vitest';
import { HeldNotes } from '../../src/audio/heldNotes';
import { stampPitches, STAMPS } from '../../src/core/chordStamp';
import { hitLength, hitsIn, paintHit } from '../../src/core/drumHits';
import { drumName, isDrum, RollRows } from '../../src/core/rollRows';
import { inKey } from '../../src/core/scales';
import { makeClip, type Note } from '../../src/core/song';
import { hasRoom, stepBack, stepLength, stepOn, writeStep } from '../../src/core/stepInput';
import { paintVelocity } from '../../src/core/velocityLane';

const note = (pitch: number, start: number, length = 0.25, vel = 0.8): Note => ({ pitch, start, length, vel });

describe('painting velocities', () => {
  const notes = [note(60, 0), note(64, 0), note(62, 1), note(65, 2)];
  const painted = (from: [number, number], to: [number, number], among = notes) =>
    [...paintVelocity(new Map(), among, { beat: from[0], value: from[1] }, { beat: to[0], value: to[1] }, 0.1)].map(([n, v]) => [n.pitch, v]);

  it('draws a line over the notes passed, either way', () => {
    expect(painted([-0.5, 0.25], [1.5, 0.75])).toEqual([[60, 0.38], [64, 0.38], [62, 0.63]]);
    expect(painted([1.5, 0.75], [-0.5, 0.25])).toEqual([[60, 0.38], [64, 0.38], [62, 0.63]]);
  });
  it('takes the nearest bar when the pointer only goes up and down, and none far from all', () => {
    expect(painted([1.05, 0.2], [1.05, 0.9])).toEqual([[62, 0.9]]);
    expect(painted([0.5, 0.2], [0.5, 0.9])).toEqual([]);
  });
  it('changes only the notes it is given, and never makes one silent', () => {
    expect(painted([0, 0], [0, 0], [notes[1]])).toEqual([[64, 0.01]]);
  });
  it('goes on from what was painted before, the last value counting', () => {
    const one = paintVelocity(new Map(), notes, { beat: 0, value: 0.5 }, { beat: 1, value: 0.5 }, 0.1);
    expect([...paintVelocity(one, notes, { beat: 1, value: 0.5 }, { beat: 1, value: 1 }, 0.1).values()]).toEqual([0.5, 0.5, 1]);
  });
});

describe('step input', () => {
  const clip = (...notes: Note[]) => makeClip(4, 4, notes), keys = new Map([[60, 0.5], [64, 0.9]]);

  it('writes what was held as one chord, as long as a step or several, and goes on after it', () => {
    expect(writeStep(clip(), 1, keys, 0.5)).toEqual({ out: [], into: [note(60, 1, 0.5, 0.5), note(64, 1, 0.5, 0.9)], at: 1.5 });
    expect(writeStep(clip(), 1, keys, 0.5, 3)).toMatchObject({ into: [{ length: 1.5 }, { length: 1.5 }], at: 2.5 });
  });
  it('replaces the same pitch there, and leaves the others', () => {
    const c = clip(note(60, 1), note(67, 1), note(60, 2));
    expect(writeStep(c, 1, keys, 0.5).out).toEqual([c.notes[0]]);
  });
  it('ends with the clip, or with a round of one that repeats, and writes nothing past it', () => {
    expect(writeStep(clip(), 3.5, keys, 1)).toMatchObject({ into: [{ length: 0.5 }, { length: 0.5 }], at: 4 });
    expect(hasRoom(clip(), 4)).toBe(false);
    expect(writeStep(clip(), 4, keys, 1)).toEqual({ out: [], into: [], at: 4 });
    expect(hasRoom({ ...clip(), loop: 2 }, 2)).toBe(false);
  });
  it('goes back over what was written, not past the start, and on without writing', () => {
    const c = clip(note(60, 0.5), note(62, 1));
    expect(stepBack(c, 1, 0.5)).toEqual({ out: [c.notes[0]], into: [], at: 0.5 });
    expect([stepBack(c, 0.25, 0.5).at, stepOn(c, 3.8, 0.5), stepOn(c, 0.2, -0.5)]).toEqual([0, 4, 0]);
    expect([stepLength(0), stepLength(1 / 3)]).toEqual([0.25, 1 / 3]);
  });
  it('lands on the lines of a triplet grid all along', () => {
    let at = 0;
    for (let i = 0; i < 12; i++) at = writeStep(clip(), at, keys, 1 / 3).at;
    expect(at).toBeCloseTo(4, 5);
    expect(hasRoom(clip(), at)).toBe(false);
  });
});

describe('the notes held, for step input', () => {
  it('tell how hard they were played, the harder of two modules', () => {
    const h = new HeldNotes();
    h.played('a|keys1', 60, 0.4);
    h.played('a|midi1', 60, 0.7);
    expect([h.velocityOf('a', 60), h.velocityOf('b', 60), h.velocityOf('a', 61)]).toEqual([0.7, 0, 0]);
  });
});

describe('the rows of the drum view', () => {
  it('are the common drums and those used, from the highest down, or all of the kit', () => {
    const rows = RollRows.drums([54, 36, 20]);
    expect(rows.pitches).toEqual([...rows.pitches].sort((a, b) => b - a));
    expect([54, 36, 20, 52].map(p => rows.pitches.includes(p))).toEqual([true, true, true, false]);
    expect(RollRows.drums([], true).pitches).toHaveLength(47);
    expect([drumName(36), drumName(20)]).toEqual(['Bass Drum 1', 'Note G♯0']);
  });
  it('find pitches by row and back, and stay within the rows', () => {
    for (const rows of [RollRows.every, RollRows.drums([])]) {
      for (const p of rows.pitches) expect(rows.pitchAt(rows.rowOf(p))).toBe(p);
      expect([rows.pitchAt(-3), rows.pitchAt(999)]).toEqual([rows.pitches[0], rows.pitches[rows.pitches.length - 1]]);
    }
  });
  it('have every drum of the first octave of the computer keyboard', () => {
    expect(Array.from({ length: 13 }, (_, i) => 36 + i).filter(p => !RollRows.drums([]).pitches.includes(p))).toEqual([]);
    expect([34, 35, 81, 82].map(isDrum)).toEqual([false, true, true, false]);
  });
  it('stay where they are as others come, and scroll to a drum only when none of its row shows', () => {
    const few = RollRows.drums([]), more = RollRows.drums([60, 52]), row = 20, room = 100;
    // 60 comes above all and 52 between: what was at the top moves down by one row, or by two from below 52
    expect([more.keepTop(few, 0, row), more.keepTop(few, 65, row), few.keepTop(few, 65, row)]).toEqual([20, 105, 65]);
    expect(few.inSight(56, { top: 60, room, row })).toBe(0);
    expect(few.inSight(56, { top: 15, room, row })).toBe(15);
    expect(few.inSight(36, { top: 0, room, row })).toBe(few.pitches.length * row - room);
    // Whole, and with some rows beyond it where it has to scroll
    const at = RollRows.every.rowOf(60) * row, see = (top: number, whole = true) => RollRows.every.inSight(60, { top, room, row, whole, beyond: 2 });
    expect([see(at + 1), see(at), see(at + row - room), see(at + row - room - 1)]).toEqual([at - 2 * row, at, at + row - room, at + 3 * row - room]);
    expect([see(at + 1, false), see(at + row, false), see(at - room, false)]).toEqual([at + 1, at - 2 * row, at + 3 * row - room]);
  });
  it('move notes from drum to drum together, as far as all have a row', () => {
    const rows = RollRows.drums([]), at = (...ps: number[]) => ps.map(pitch => ({ pitch }));
    expect(rows.moveUp(at(36, 39), 1)).toEqual(at(37, 40));
    expect(rows.moveUp(at(36, 38), -5)).toEqual(at(36, 38));
    expect(rows.moveUp(at(36, 51), 9)).toEqual(at(37, 56));
  });
});

describe('hits', () => {
  it('belong to the cell they start in, also when played off the grid', () => {
    const notes = [note(36, 0.6), note(38, 0.5), note(36, 1)];
    expect(hitsIn(notes, 36, 0.5, 0.5)).toEqual([notes[0]]);
  });
  it('are painted once into each free cell of what is played', () => {
    const there = [note(36, 0.3)];
    let painted: readonly Note[] = [];
    for (const start of [-0.25, 0, 0, 0.25, 0.5, 1]) painted = paintHit(there, painted, note(36, start), 0.25, 1);
    expect(painted.map(n => n.start)).toEqual([0, 0.5]);
    expect([hitLength(4), hitLength(1 / 6), hitLength(0)]).toEqual([0.25, 1 / 6, 0.25]);
  });
});

describe('a chord stamp', () => {
  const c = { root: 0, scale: 'major' as const };
  it('stands on the note clicked', () => {
    expect([stampPitches(60, 'off', c), stampPitches(60, 'm7'), stampPitches(125, 'maj')]).toEqual([[60], [60, 63, 67, 70], [125]]);
  });
  it('takes the chord of the key, on the nearest note of it', () => {
    expect([60, 62, 71, 61].map(p => stampPitches(p, 'key', c))).toEqual([[60, 64, 67], [62, 65, 69], [71, 74, 77], [60, 64, 67]]);
    expect(stampPitches(60, 'key')).toEqual([60]);
    for (let p = 0; p <= 127; p++) for (const x of stampPitches(p, 'key', { root: 9, scale: 'minor' })) expect(inKey({ root: 9, scale: 'minor' }, x)).toBe(true);
  });
  it('is offered for every kind of chord, each once', () => {
    expect(new Set(STAMPS.map(s => s.id)).size).toBe(STAMPS.length);
    expect(STAMPS.map(s => s.id)).not.toContain('none');
  });
});
