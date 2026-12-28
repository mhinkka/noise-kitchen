// Copying the notes of some beats and pasting them.
import { expect, it } from 'vitest';
import { copyFrame, copyOfNotes, notesFrom, notesOfCopy, pastedNotes } from '../../src/core/noteCopy';
import { readPasted, textOfCopy, type ThingOf } from '../../src/core/pasted';
import { makeClip, type Note } from '../../src/core/song';

const n = (pitch: number, start: number, length = 0.5): Note => ({ pitch, start, length, vel: 0.8 });
const notes = [n(60, 0, 3), n(62, 1), n(64, 2.5), n(65, 4)], range = { from: 1, to: 4 };
const starts = (x: readonly Note[]) => x.map(m => [m.pitch, m.start]);

it('takes the notes that start in the beats, and comes back from the clipboard as a clip of that length', () => {
  expect(starts(notesFrom(notes, range))).toEqual([[62, 1], [64, 2.5]]);
  const read = readPasted(textOfCopy(copyOfNotes(notes, range)!, 'c'));
  if ('error' in read) throw new Error(read.error);
  const copied = read.thing as ThingOf<'clips'>;
  expect(copied.rows[0][0]).toMatchObject({ start: 0, length: 3 });
  expect(starts(notesOfCopy(copied))).toEqual([[62, 0], [64, 1.5]]);
  expect(copyOfNotes(notes, { from: 3, to: 4 })).toBeNull();
});

it('takes the notes of copied clips where they are to each other, and none of recordings', () => {
  const rows = [[makeClip(8, 4, [n(60, 1), n(61, 5)])], [makeClip(6, 2, [n(50, 0)]), { ...makeClip(0, 0.5), start: 10, kind: 'audio' as const }]];
  expect(starts(notesOfCopy({ kind: 'clips', rows }))).toEqual([[60, 3], [50, 0]]);
});

it('pastes from a beat on, in place of the same notes, and nothing after the end', () => {
  const { out, into } = pastedNotes(makeClip(0, 4, notes), [n(64, 0), n(67, 0.5), n(69, 1.5)], 2.5);
  expect(starts(into)).toEqual([[64, 2.5], [67, 3]]);
  expect(starts(out)).toEqual([[64, 2.5]]);
});

it('copies notes with the chosen beats around them if all are in those, or else from the step of the first', () => {
  const clip = makeClip(0, 8), note = { pitch: 60, start: 2.5, length: 0.5, vel: 1 }, later = { ...note, start: 6 };
  expect(copyFrame(clip, [note], { from: 2, to: 4 }, 1)).toEqual({ from: 2, to: 4 });
  expect(copyFrame(clip, [note, later], { from: 2, to: 4 }, 0.5)).toEqual({ from: 2.5, to: 6.5 });
  expect(copyFrame(clip, [note], undefined, 1)).toEqual({ from: 2, to: 3 });
  expect(copyFrame(clip, [], undefined, 1)).toBeUndefined();
});
