// Parts of one take: which row a take is in, and deleting, copying and pasting in it while the other takes stay.
import { describe, expect, it } from 'vitest';
import { audioStarting, type AudioTake } from '../../src/core/audioClips';
import { withoutPart } from '../../src/core/recordingPart';
import { putClip, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { secondsBetween } from '../../src/core/songTime';
import { choiceCount, withChoice } from '../../src/core/takeChoices';
import { putTake } from '../../src/core/takePicking';
import { copyRowPart, pasteInRow, pickRow, withoutRow, withoutRowPart } from '../../src/core/takeParts';
import { takeRowsOf } from '../../src/core/takeRows';
import { voicePatch } from '../fixtures';

/** A beat lasts a second. */
const empty: Song = { ...songFromPatch(voicePatch()), bpm: 60 };
const id = empty.tracks[0].id;
const rec = (name: string, start: number, length: number, more: Partial<AudioTake> = {}): Clip =>
  ({ id: name, kind: 'audio', start, length, notes: [], audio: { sample: `smp-${name}`, at: 0, secs: length, ...more } });
const heardIn = (s: Song, clips: readonly Clip[], beat: number) =>
  audioStarting(clips, beat, beat + 0.01, s, true).map(p => `${p.sample.slice(4)}${+(p.offset + secondsBetween(s, p.start, beat)).toFixed(3)}`).join('+') || '-';
const AT = [1, 3, 5, 7];
const plays = (s: Song) => AT.map(b => heardIn(s, s.tracks[0].clips, b)).join(' ');
/** What each row holds at those beats. */
const rows = (s: Song) => takeRowsOf(s.tracks[0]).map(r => AT.map(b => heardIn(s, r.map(({ clip, k }) => withChoice(clip, k)), b)).join(' '));
const lay = (...clips: Clip[]) => clips.reduce((s, c) => putTake(s, id, [c]), empty);

const three = lay(rec('a', 0, 8), rec('b', 0, 8), rec('c', 0, 8));
const MIDDLE = { from: 2, to: 6 };

describe('a part of one take', () => {
  it('is deleted between its two sides, where the other takes stay in their rows', () => {
    const s = withoutRowPart(three, id, 1, MIDDLE);
    expect(rows(s)).toEqual(['a1 a3 a5 a7', 'b1 - - b7', 'c1 c3 c5 c7']);
    expect(plays(s)).toBe('c1 c3 c5 c7');
    expect(plays(withoutRowPart(three, id, 2, MIDDLE))).toBe('c1 b3 b5 c7');
    expect(rows(withoutRowPart(three, id, 0, { from: 0, to: 4 }))).toEqual(['- - a5 a7', 'b1 b3 b5 b7', 'c1 c3 c5 c7']);
    expect(plays(pickRow(s, id, 0, { from: 0, to: 8 }))).toBe('a1 a3 a5 a7');
    expect(plays(pickRow(s, id, 1, { from: 0, to: 8 }))).toBe('b1 c3 c5 b7');
  });

  it('goes with all of the take, whole or in parts, and another plays where it did', () => {
    expect([rows(withoutRow(three, id, 1)), plays(withoutRow(three, id, 1))]).toEqual([['a1 a3 a5 a7', 'c1 c3 c5 c7'], 'c1 c3 c5 c7']);
    const mixed = withoutRow(pickRow(three, id, 0, MIDDLE), id, 2);
    expect([rows(mixed), plays(mixed)]).toEqual([['a1 a3 a5 a7', 'b1 b3 b5 b7'], 'b1 a3 a5 b7']);
    const none = withoutRow(withoutRow(three, id, 2), id, 1);
    expect([none.tracks[0].clips.length, plays(none)]).toEqual([1, 'a1 a3 a5 a7']);
    expect(withoutRow(three, id, 1, () => false)).toBe(three);
  });

  it('leaves nothing only where there is no other take', () => {
    const one = [0, 1].reduce(s => withoutRowPart(s, id, 0, MIDDLE), three);
    expect(rows(one)).toEqual(['a1 - - a7', 'b1 b3 b5 b7', 'c1 c3 c5 c7']); // the second time there was nothing in the row
    const s = withoutRowPart(withoutRowPart(one, id, 1, MIDDLE), id, 2, MIDDLE);
    expect(plays(s)).toBe('c1 - - c7');
  });

  it('shows what lies beside a shorter recording in the row of its take', () => {
    expect(rows(lay(rec('a', 0, 8), rec('b', 2, 4)))).toEqual(['a1 a3 a5 a7', '- b1 b3 -']);
    expect(takeRowsOf(lay(rec('a', 0, 4), rec('b', 4, 4)).tracks[0])).toEqual([]);
  });

  it('is copied whether it plays or not, and pasted into the same take or another', () => {
    const copied = copyRowPart(three, id, 0, { from: 0, to: 2 })!;
    expect(copied.rows[0].map(c => [c.start, c.length, choiceCount(c.audio!)])).toEqual([[0, 2, 1]]);
    const same = pasteInRow(three, id, 0, 4, copied);
    expect(rows(same)).toEqual(['a1 a3 a1 a7', 'b1 b3 b5 b7', 'c1 c3 c5 c7']);
    expect(plays(same)).toBe('c1 c3 a1 c7');
    expect(plays(pickRow(same, id, 0, { from: 0, to: 8 }))).toBe('a1 a3 a1 a7');
    expect(rows(pasteInRow(three, id, 1, 4, copied))).toEqual(['a1 a3 a5 a7', 'b1 b3 a1 b7', 'c1 c3 c5 c7']);
    expect(rows(pasteInRow(three, id, 2, 4, copied))).toEqual(['a1 a3 a5 a7', 'b1 b3 b5 b7', 'c1 c3 a1 c7']);
    expect(copyRowPart(three, id, 0, { from: 9, to: 12 })).toBeNull();
  });

  it('can be the same as another take at the same place, which stays', () => {
    const s = pasteInRow(three, id, 1, 2, copyRowPart(three, id, 0, { from: 2, to: 4 })!);
    expect(rows(s)).toEqual(['a1 a3 a5 a7', 'b1 a3 b5 b7', 'c1 c3 c5 c7']);
  });

  it('keeps the rows on both sides of a place where every take was replaced', () => {
    const first = { ...rec('b', 0, 8), id: 'b' }, s = lay(rec('a', 0, 8), first), other = copyRowPart(lay(rec('x', 2, 4)), id, 0, MIDDLE) ?? { kind: 'clips' as const, rows: [[rec('x', 2, 4)]] };
    const both = [1, 0].reduce((z, row) => pasteInRow(z, id, row, 2, other), pickRow(s, id, 0, { from: 6, to: 8 }));
    expect(rows(both)).toEqual(['a1 x1 x3 a7', 'b1 x1 x3 b7']);
    // The takes after it lie the other way round, as if laid over each other there in another order
    const turned = { ...both, tracks: both.tracks.map(t => ({ ...t, clips: t.clips.map(c => (c.start === 6 ? putTake(putTake(empty, id, [{ ...rec('b', 6, 2), audio: { sample: 'smp-b', at: -6, secs: 8 } }]), id, [{ ...rec('a', 6, 2), audio: { sample: 'smp-a', at: -6, secs: 8 } }]).tracks[0].clips[0] : c)) })) };
    expect(rows(turned)).toEqual(['a1 x1 x3 a7', 'b1 x1 x3 b7']);
  });

  it('goes back where it was cut, and past the end of the takes', () => {
    const copied = copyRowPart(three, id, 1, MIDDLE)!, cut = withoutRowPart(three, id, 1, MIDDLE);
    expect(rows(pasteInRow(cut, id, 1, 2, copied))).toEqual(rows(three));
    const past = pasteInRow(three, id, 0, 6, copied);
    expect(heardIn(past, past.tracks[0].clips, 9)).toBe('b5');
  });

  it('is a part of a round too', () => {
    const r: Clip = { ...rec('r', 0, 8), audio: { sample: 'smp-r', at: 0, secs: 24, rounds: { first: 8, each: 8, count: 3, now: 2 } } }, s = putClip(empty, id, r);
    const cut = withoutRowPart(s, id, 1, MIDDLE);
    expect(rows(cut)).toEqual(['r1 r3 r5 r7', 'r9 - - r15', 'r17 r19 r21 r23']);
    expect(rows(pasteInRow(cut, id, 1, 2, copyRowPart(s, id, 0, { from: 0, to: 4 })!))).toEqual(['r1 r3 r5 r7', 'r9 r1 r3 r15', 'r17 r19 r21 r23']);
  });

  it('taken out of what plays in the recording editor moves nothing where there are takes', () => {
    expect(plays(withoutPart(three, id, MIDDLE, { close: true, lines: false }))).toBe('c1 b3 b5 c7');
    expect(rows(withoutPart(three, id, MIDDLE, { close: true, lines: false }))).toEqual(['a1 a3 a5 a7', 'b1 b3 b5 b7', 'c1 - - c7']);
  });
});
