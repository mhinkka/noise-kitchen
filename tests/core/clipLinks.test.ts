// Linked clips: what they share stays the same through every way of changing one, and what makes a clip go its own way.
import { describe, expect, it } from 'vitest';
import { editSong, type EditWorld } from '../../src/core/ai/operations';
import { describeClip } from '../../src/core/ai/songReader';
import { splitClips } from '../../src/core/clipCut';
import { asLinks, keepLinks, linkedTo, linkOrigin, unlinkClips, withLinked } from '../../src/core/clipLinks';
import { mergeOverlaps } from '../../src/core/clipOverlap';
import { followClips } from '../../src/core/followClips';
import { frozenNeed, frozenPart } from '../../src/core/freeze';
import { putLane, replaceNotes } from '../../src/core/notes';
import { rearranged } from '../../src/core/rearrange';
import { duplicateTrack, makeClip, putClip, removeClips, repeatClip, sanitizeSong, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { transposeSong } from '../../src/core/songKey';
import { compactSong, expandSong } from '../../src/core/songShare';
import { trackNotes } from '../../src/core/songPlayback';
import { duplicateClips, placedClips, resizeClip } from '../../src/core/timeline';
import { copyOfClips, placeCopies } from '../../src/core/trackCopy';
import { parseChord } from '../../src/core/chords';
import { voicePatch } from '../fixtures';

const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: [], cablePalette: [] };
const note = (pitch: number, start = 0): Note => ({ pitch, start, length: 1, vel: 0.8 });
const clipsOf = (s: Song): Clip[] => s.tracks.flatMap(t => t.clips);
const pitches = (s: Song) => clipsOf(s).map(c => c.notes.map(n => n.pitch).join(' '));
/** A change of the song, as the app makes it. */
const change = (s: Song, fn: (s: Song) => Song) => keepLinks(s, fn(s));
const duplicate = (s: Song, ids: string[], linked = true) => {
  const placed = placedClips(s, ids), copies = duplicateClips(placed);
  return change(s, x => (linked ? asLinks(s, copies, ids) : copies).reduce((y, p) => putClip(linkOrigin(y, p), p.trackId, p.clip), x));
};
/** One clip of a bar with two notes, and its linked copies after it, `n` clips in all. */
const linked = (n = 3): Song => {
  let s = songFromPatch(voicePatch());
  s = putClip(s, s.tracks[0].id, makeClip(0, 4, [note(60), note(64, 1)]));
  for (let i = 1; i < n; i++) s = duplicate(s, [clipsOf(s)[i - 1].id]);
  return s;
};
const links = (s: Song) => new Set(clipsOf(s).map(c => c.link)).size === 1 && !!clipsOf(s)[0].link;

describe('linked clips', () => {
  it('are copies that share a link with the clip they were made from', () => {
    const s = linked();
    expect(links(s)).toBe(true);
    expect(clipsOf(s).map(c => c.start)).toEqual([0, 4, 8]);
    expect(linkedTo(s, clipsOf(s)[1])).toHaveLength(2);
    expect(withLinked(s, [clipsOf(s)[0].id])).toHaveLength(3);
  });
  it('take on what changes in one: notes, lanes, repeats and following', () => {
    let s = linked();
    const [, b] = clipsOf(s);
    s = change(s, x => replaceNotes(x, b.id, [b.notes[0]], [note(72)]));
    expect(new Set(pitches(s))).toEqual(new Set(['72 64']));
    s = change(s, x => putLane(x, b.id, 'bend', [[0, 0.5]]));
    s = change(s, x => putClip(x, x.tracks[0].id, repeatClip(clipsOf(x)[2], true)));
    expect(clipsOf(s).map(c => [c.lanes?.bend?.length, c.loop])).toEqual([[1, 4], [1, 4], [1, 4]]);
    s = change({ ...s, chords: [{ ...parseChord('C')!, beat: 0 }] }, x => followClips(x, [clipsOf(x)[0].id], 'shape'));
    expect(clipsOf(s).every(c => c.follow?.way === 'shape')).toBe(true);
    s = change(s, x => followClips(x, [clipsOf(x)[0].id], null));
    expect(clipsOf(s).some(c => c.follow)).toBe(false);
  });
  it('stop following the chords each as it is heard: those heard alike together, one over another chord by itself', () => {
    const chord = (name: string, beat: number) => ({ ...parseChord(name)!, beat });
    // Over C, F and C again
    let s = change({ ...linked(), chords: [chord('C', 0)] }, x => followClips(x, clipsOf(x).map(c => c.id), 'shape'));
    s = { ...s, chords: [chord('C', 0), chord('F', 4), chord('C', 8)] };
    const [a, b] = clipsOf(s), heard = trackNotes(s, s.tracks[0]), stop = (ids: string[]) => change(s, x => followClips(x, ids, null));
    expect(heard.map(n => n.pitch)).toEqual([60, 64, 65, 69, 60, 64]);
    for (const ids of [[a.id], [b.id], [a.id, b.id], clipsOf(s).map(c => c.id)]) { const now = stop(ids); expect(trackNotes(now, now.tracks[0])).toEqual(heard); }
    expect(clipsOf(stop([a.id])).map(c => [!!c.follow, !!c.link])).toEqual([[false, true], [true, false], [false, true]]);
    expect(clipsOf(stop([b.id])).map(c => [!!c.follow, !!c.link])).toEqual([[true, true], [false, false], [true, true]]);
  });
  it('keep a place and a length of their own', () => {
    const s = linked(), [a, b, c] = clipsOf(s), moved = change(s, x => putClip(putClip(x, x.tracks[0].id, { ...b, start: 20 }), x.tracks[0].id, resizeClip(c, 'end', 10)));
    expect(clipsOf(moved).map(x => [x.start, x.length])).toEqual([[0, 4], [20, 4], [8, 2]]);
    expect(links(moved)).toBe(true);
    expect(clipsOf(moved)[0]).toBe(a);
  });
  it('take on the first change when several change differently at once', () => {
    const s = linked(2), up = change(s, x => clipsOf(x).reduce((y, c, i) => putClip(y, y.tracks[0].id, { ...c, notes: [note(70 + i)] }), x));
    expect(pitches(up)).toEqual(['70', '70']);
  });
  it('leave the song as it is when nothing in them changed', () => {
    const s = linked();
    expect(keepLinks(s, s)).toBe(s);
    const louder = { ...s, tracks: s.tracks.map(t => ({ ...t, vol: 0.5 })) };
    expect(keepLinks(s, louder)).toBe(louder);
  });
  it('are heard each by its own chords, and written back from any of them', () => {
    let s: Song = { ...linked(2), key: { root: 0, scale: 'major' }, chords: [{ ...parseChord('C')!, beat: 0 }, { ...parseChord('F')!, beat: 4 }] };
    s = change(s, x => followClips(x, [clipsOf(x)[0].id], 'shape'));
    expect(trackNotes(s, s.tracks[0]).map(n => n.pitch)).toEqual([60, 64, 65, 69]);
  });
});

describe('a clip goes its own way', () => {
  it('when unlinked, or left alone', () => {
    const s = linked(), [a, b] = clipsOf(s), one = unlinkClips(s, [a.id]);
    expect(clipsOf(one).map(c => !!c.link)).toEqual([false, true, true]);
    expect(clipsOf(change(one, x => removeClips(x, [b.id]))).some(c => c.link)).toBe(false);
    expect(clipsOf(unlinkClips(linked(2), [clipsOf(linked(2))[0].id]))).toHaveLength(2);
  });
  it('when its start is trimmed or cut off, and not when its end is', () => {
    const s = linked(), [, b] = clipsOf(s), trimmed = change(s, x => putClip(x, x.tracks[0].id, resizeClip(b, 'start', 5)));
    expect(clipsOf(trimmed).map(c => !!c.link)).toEqual([true, false, true]);
    expect(clipsOf(trimmed)[0].notes).toBe(clipsOf(s)[0].notes);
    const cut = change(s, x => splitClips(x, [b.id], 5).song);
    expect(clipsOf(cut).map(c => !!c.link)).toEqual([true, true, false, true]);
  });
  it('when merged with another', () => {
    const s = linked(), t = s.tracks[0].id, top = makeClip(1, 2, [note(40)]);
    const merged = change(s, x => mergeOverlaps(putClip(x, t, top), [top.id]));
    expect(clipsOf(merged).filter(c => c.link)).toHaveLength(2);
  });
  it('when only a part of the song is transposed', () => {
    const s = linked(4), up = transposeSong(s, 2, 8);
    expect(pitches(up)).toEqual(['60 64', '60 64', '62 66', '62 66']);
    expect(new Set(clipsOf(up).map(c => c.link)).size).toBe(2);
    expect(links(transposeSong(s, 2))).toBe(true);
  });
});

describe('copies of linked clips', () => {
  it('are linked to each other, and not to the clips copied', () => {
    const s = linked(2), ids = clipsOf(s).map(c => c.id), twice = duplicate(s, ids, false), found = clipsOf(twice).map(c => c.link);
    expect([found[0] === found[1], found[2] === found[3], found[1] === found[2], !!found[2]]).toEqual([true, true, false, true]);
    expect(clipsOf(duplicate(s, [ids[0]], false))[2].link).toBeUndefined();
    const track = change(s, x => duplicateTrack(x, x.tracks[0].id));
    expect(new Set(clipsOf(track).map(c => c.link)).size).toBe(2);
    const bars = rearranged(s, [{ from: 0, to: 8 }, { from: 0, to: Infinity }]);
    expect(clipsOf(bars)).toHaveLength(4);
    expect(new Set(clipsOf(bars).map(c => c.link)).size).toBe(2);
  });
  it('pasted as links take on what the clip is by then', () => {
    const s = linked(1), [a] = clipsOf(s), copied = copyOfClips(s, [a.id])!, now = putClip(s, s.tracks[0].id, { ...a, notes: [note(50)] });
    const rows = copied.kind === 'clips' ? copied.rows : [], placed = asLinks(now, placeCopies(now, rows, now.tracks[0].id, 8), [a.id]);
    const out = change(now, x => putClip(linkOrigin(x, placed[0]), placed[0].trackId, placed[0].clip));
    expect(pitches(out)).toEqual(['50', '50']);
    expect(links(out)).toBe(true);
    expect(asLinks(removeClips(now, [a.id]), placed, [a.id])[0]).toBe(placed[0]);
  });
});

describe('links kept', () => {
  it('come back from storage and links, but not where they do not hold', () => {
    const s = linked();
    for (const back of [sanitizeSong(JSON.parse(JSON.stringify(s)))!, sanitizeSong(expandSong(JSON.parse(JSON.stringify(compactSong(s)))))!]) expect(links(back)).toBe(true);
    const [t] = s.tracks, odd = { ...s, tracks: [{ ...t, clips: t.clips.map((c, i) => (i === 1 ? { ...c, notes: [note(1)] } : c)) }] };
    expect(clipsOf(sanitizeSong(odd)!).map(c => !!c.link)).toEqual([true, false, true]);
    expect(pitches(sanitizeSong(odd)!)[1]).toBe('1');
  });
  it('do not count for a frozen track', () => {
    const s = linked(), key = (x: Song) => frozenNeed(frozenPart(x, x.tracks[0])!, 'v').key;
    expect(key(unlinkClips(s, clipsOf(s).map(c => c.id)))).toBe(key(s));
  });
});

describe('the assistant', () => {
  it('makes linked copies, tells of them, and changes them together', () => {
    const s = linked(1), [a] = clipsOf(s);
    const r = editSong(s, [{ op: 'copyClip', clip: a.id, bars: [3, 5], linked: true }, { op: 'setNotes', clip: a.id, notes: [{ pitch: 'C2', beat: 0, length: 1 }] }], world);
    expect(clipsOf(r.song).map(c => c.start)).toEqual([0, 8, 16]);
    expect(new Set(pitches(r.song))).toEqual(new Set(['36']));
    expect(describeClip(clipsOf(r.song)[0], r.song).linkedWith).toHaveLength(2);
    const id = clipsOf(r.song)[1].id, own = editSong(r.song, [{ op: 'unlinkClip', clip: id }, { op: 'setNotes', clip: id, notes: [] }], world);
    expect(pitches(own.song)).toEqual(['36', '', '36']);
    expect(() => editSong(s, [{ op: 'unlinkClip', clip: a.id }], world)).toThrow('not linked');
    expect(clipsOf(editSong(s, [{ op: 'copyClip', clip: a.id, bars: [2] }], world).song).some(c => c.link)).toBe(false);
  });
  it('sets the key from a bar on', () => {
    const s = linked(1), r = editSong(s, [{ op: 'setKey', key: 'C major' }, { op: 'setKey', key: 'D major', bar: 3 }], world);
    expect(r.song.keys).toEqual([{ beat: 8, root: 2, scale: 'major' }]);
    expect('keys' in editSong(r.song, [{ op: 'setKey', key: 'none', bar: 3 }], world).song).toBe(false);
    expect(() => editSong(s, [{ op: 'setKey', key: 'none', bar: 3 }], world)).toThrow('does not change');
  });
});
