// Changing the order of clips that touch, by dropping one on another.
import { describe, expect, it } from 'vitest';
import { droppedOnto, gapsClosed, gapsClosedIn, putBefore, runOf, swappedOnto } from '../../src/core/clipOrder';
import { makeClip, songFromPatch, type Clip } from '../../src/core/song';

describe('the order of pieces that touch', () => {
  // Four in a row from beat 4, and one after a gap
  const row = ([['a', 4, 1], ['b', 5, 2], ['c', 7, 3], ['d', 10, 2], ['far', 16, 2]] as const).map(([name, start, length]): Clip => ({ ...makeClip(start, length), id: name }));
  const after = (moved: Clip[] | undefined) => moved && row.map(c => moved.find(m => m.id === c.id) ?? c).sort((x, y) => x.start - y.start).map(c => `${c.id}${c.start}`).join(' ');
  /** Taken hold of in the middle of the first of them. */
  const onto = (ids: string[], beat: number) => { const c = row.find(x => x.id === ids[0])!; return droppedOnto(row, ids, c.id, beat, beat - c.start - c.length / 2, 0.1); };
  const drop = (ids: string[], beat: number) => after(onto(ids, beat)?.settled);

  it('changes as one is dragged over another: later it goes after that, earlier before it, and those between close up', () => {
    expect(runOf(row, 'c').map(c => c.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(drop(['a'], 5.1)).toBe('b4 a6 c7 d10 far16');
    expect(drop(['a'], 9.9)).toBe('b4 c6 a9 d10 far16');
    expect(drop(['a'], 10.3)).toBe('b4 c6 d9 a11 far16');
    expect(drop(['d'], 5.5)).toBe('a4 d5 b7 c9 far16');
    expect(drop(['d'], 9.9)).toBe('a4 b5 d7 c9 far16');
    expect(drop(['b'], 4.5)).toBe('b4 a6 c7 d10 far16');
  });
  it('keeps what is dragged under the pointer meanwhile', () => {
    const under = (ids: string[], beat: number) => onto(ids, beat)!.lifted.map(c => `${c.id}${+c.start.toFixed(6)}`).join(' ');
    expect(under(['a'], 5.1)).toBe('a4.6');
    expect(under(['a'], 9.9)).toBe('a9.4');
    expect(under(['d'], 5.5)).toBe('d4.5');
    // Several go together, around the one held
    expect(under(['a', 'c'], 10.3)).toBe('a9.8 c10.8');
    expect(under(['c', 'a'], 5.5)).toBe('a3 c4');
  });
  it('goes to an end also a little past it, while it would still lie over the others', () => {
    for (const beat of [12.05, 12.4]) expect(drop(['a'], beat)).toBe('b4 c6 d9 a11 far16');
    expect(drop(['a'], 12.6)).toBeUndefined();
    expect(drop(['d'], 3.2)).toBe('d4 a6 b7 c9 far16');
    expect(drop(['d'], 2.8)).toBeUndefined();
    // The first and last pulled away from the others are moved
    expect(drop(['a'], 3.8)).toBeUndefined();
    expect(drop(['d'], 12.2)).toBeUndefined();
  });
  it('takes several along, in their order', () => {
    expect(drop(['a', 'c'], 11.5)).toBe('b4 d6 a8 c9 far16');
    expect(after(putBefore(runOf(row, 'a'), ['a', 'c'], 'c'))).toBe('b4 a6 c7 d10 far16');
  });
  it('leaves other moves alone: over itself, over a gap or what does not touch', () => {
    for (const beat of [4.5, 14, 17, 1]) expect(onto(['a'], beat)).toBeUndefined();
    expect(onto(['a', 'far'], 10.3)).toBeUndefined();
  });
});

describe('closing gaps', () => {
  const clip = (id: string, start: number, length: number) => ({ ...makeClip(start, length), id });
  const row = [clip('c', 12, 2), clip('a', 2, 2), clip('b', 6, 4), clip('over', 9, 2), clip('d', 20, 1)];
  const close = (...ids: string[]) => gapsClosed(row, ids).map(c => `${c.id}${c.start}`).join(' ');

  it('moves the later ones to the end of those before, and leaves the first and what comes after', () => {
    expect(close('a', 'b')).toBe('b4');
    expect(close('c', 'd')).toBe('d14');
  });
  it('takes along what lies between, and keeps overlaps', () => {
    expect(close('a', 'c')).toBe('b4 over7 c9');
    expect(close('a', 'd', 'c')).toBe('b4 over7 c9 d11');
  });
  it('goes by track, and leaves notes under recordings where they are', () => {
    const rec = (id: string, start: number, length: number): Clip => ({ ...clip(id, start, length), kind: 'audio', audio: { sample: 'smp-a', at: 0, secs: 9 } });
    const base = songFromPatch({ modules: [], cables: [] }), [t] = base.tracks;
    const s = { ...base, tracks: [{ ...t, clips: [rec('r1', 0, 2), clip('n', 2, 4), rec('r2', 6, 2)] }, { ...t, id: 'other', clips: [clip('x', 0, 1), clip('y', 3, 1)] }] };
    const moved = (...ids: string[]) => gapsClosedIn(s, ids).map(p => `${p.trackId === 'other' ? 'other ' : ''}${p.clip.id}${p.clip.start}`);
    expect(moved('r1', 'r2')).toEqual(['r22']);
    expect(moved('r1', 'n', 'r2')).toEqual([]);
    expect(moved('r1', 'r2', 'x', 'y')).toEqual(['r22', 'other y1']);
    expect(moved('r1', 'y')).toEqual([]);
  });
  it('has nothing to do without a gap, or with one clip', () => {
    expect([close('a'), close(), close('b', 'over')]).toEqual(['', '', '']);
  });
});

describe('clips dropped on others on the timeline', () => {
  const clip = (id: string, start: number, length: number) => ({ ...makeClip(start, length), id });
  // Not in order, as clips of a track may be
  const row = [clip('b', 4, 2), clip('a', 0, 4), clip('c', 6, 4), clip('far', 20, 4)];
  const swap = (id: string, beat: number, by: number) => swappedOnto(row, [id], id, beat, by)?.map(c => `${c.id}${c.start}`).sort().join(' ');

  it('go past the one under the pointer', () => {
    expect(swap('a', 5, 3)).toBe('a2 b0');
    expect(swap('a', 7, 5)).toBe('a6 b0 c2');
    expect(swap('c', 1, -7)).toBe('a4 b8 c0');
  });

  it('go past those they were pushed over, with the pointer still over themselves', () => {
    expect(swap('a', 2, 1)).toBe('a2 b0');
    expect(swap('a', 3, 3)).toBe('a6 b0 c2');
    expect(swap('c', 7, -1)).toBe('b8 c4');
  });

  it('keep their order where nothing they touch is under them', () => {
    expect(swap('a', 21, 20)).toBeUndefined();
    expect(swap('far', 8, -14)).toBeUndefined();
    expect(swap('a', 1, 0)).toBeUndefined();
  });
});
