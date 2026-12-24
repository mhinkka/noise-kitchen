// Clips of the grid edited as if they lay on a timeline, copied to it and back, moved, and recorded into; and the lights of a controller's pads.
import { describe, expect, it } from 'vitest';
import { NOTHING } from '../../src/core/launch';
import { copyOfSlots, duplicateSlots, pasteSlots, shiftedSlots, shiftSlots } from '../../src/core/launchCopy';
import { addScene, changeScene, putSlot, scenesOf, slotOf, slotPlace } from '../../src/core/launchGrid';
import { launchLights, padPlace } from '../../src/core/launchPads';
import { endSlotTake, OPEN_END, putSlotTake, recordInSlot, recordLaneInSlot, type SlotTake } from '../../src/core/slotRecording';
import { changeInSlot, slotSong } from '../../src/core/slotSong';
import { addTrack, makeClip, MAX_SCENES, songFromPatch, type Note, type Song } from '../../src/core/song';

const n = (pitch: number, start: number, length = 1): Note => ({ pitch, start, length, vel: 0.8 });
const empty = { modules: [], cables: [] };
/** Two tracks and three scenes: a clip of each track in the first scene, one of the first track in the second. */
const grid = () => {
  let s: Song = addTrack(songFromPatch(empty), empty);
  for (const id of ['x', 'y', 'z']) s = addScene(s, id, undefined, id);
  const [a, b] = s.tracks.map(t => t.id);
  s = putSlot(putSlot(putSlot(s, a, 'x', makeClip(0, 4, [n(60, 0)])), b, 'x', makeClip(0, 8, [n(40, 5)])), a, 'y', makeClip(0, 4, [n(64, 1)]));
  return { s, a, b, id: (t: string, scene: string, of = s) => slotOf(of, t, scene)!.id };
};
const pitches = (s: Song, t: string, scene: string) => slotOf(s, t, scene)?.notes.map(x => x.pitch);

describe('editing a clip of the grid', () => {
  it('works on a song with only that clip, and takes over only what became of it', () => {
    const { s, a, b, id } = grid(), own = slotSong({ ...s, chords: [], bpm: 99 }, id(b, 'x'))!;
    expect(own.tracks.map(t => t.clips.length)).toEqual([0, 1]);
    expect(own).not.toHaveProperty('scenes');
    const next = changeInSlot(s, id(b, 'x'), x => ({ ...x, bpm: 77, tracks: x.tracks.map(t => ({ ...t, clips: t.clips.map(c => ({ ...c, start: 4, notes: [n(41, 0)] })) })) }));
    expect(pitches(next, b, 'x')).toEqual([41]);
    expect(slotOf(next, b, 'x')!.start).toBe(0);
    expect(next.bpm).toBe(s.bpm);
    expect(next.tracks[0]).toBe(s.tracks[0]);
    expect(changeInSlot(s, id(a, 'x'), x => x)).toBe(s);
    expect(slotSong(s, 'nothing')).toBeUndefined();
  });
});

describe('copying and moving', () => {
  it('lays scenes one after another on a timeline, and puts them back as scenes', () => {
    const { s, a, b, id } = grid(), copied = copyOfSlots(s, [id(a, 'x'), id(b, 'x'), id(a, 'y')])!;
    expect(copied.kind === 'clips' && copied.rows.map(r => r.map(c => c.start))).toEqual([[0, 8], [0]]);
    const { song, ids, lost } = pasteSlots(s, copied.kind === 'clips' ? copied.rows : [], a, 'z');
    expect([ids.length, lost, scenesOf(song).length]).toEqual([3, 0, 4]);
    expect(pitches(song, b, 'z')).toEqual([40]);
    expect(ids).not.toContain(id(a, 'x'));
  });
  it('changes places with what is there, and moves neighbours together', () => {
    const { s, a, b, id } = grid(), one = shiftSlots(s, [id(a, 'x')], 1, 0)!;
    const swapped = shiftedSlots(s, one).song;
    expect([pitches(swapped, a, 'x'), pitches(swapped, b, 'x')]).toEqual([[40], [60]]);
    const both = shiftedSlots(s, shiftSlots(s, [id(a, 'x'), id(a, 'y')], 0, 1)!).song;
    expect([pitches(both, a, 'x'), pitches(both, a, 'y'), pitches(both, a, 'z')]).toEqual([undefined, [60], [64]]);
    expect(shiftSlots(s, [id(a, 'x')], -1, 0)).toBeUndefined();
  });
  it('duplicates into the next scenes that are empty there, or new ones', () => {
    const { s, a, b, id } = grid(), first = duplicateSlots(s, [id(a, 'x'), id(b, 'x')])!;
    expect(pitches(first.song, a, 'z')).toEqual([60]);
    expect(pitches(first.song, a, 'y')).toEqual([64]);
    const linked = duplicateSlots(first.song, [slotOf(first.song, a, 'z')!.id], true)!;
    expect(scenesOf(linked.song)).toHaveLength(4);
    expect(slotPlace(linked.song, linked.ids[0])!.clip.link).toBe(slotOf(linked.song, a, 'z')!.link);
    let full = s;
    while (scenesOf(full).length < MAX_SCENES) full = addScene(full);
    const last = scenesOf(full)[MAX_SCENES - 1].id;
    full = putSlot(full, a, last, makeClip(0, 4, []));
    expect(duplicateSlots(full, [slotOf(full, a, last)!.id])).toBeUndefined();
  });
});

describe('recording into the grid', () => {
  const take = (s: Song, a: string, from: number): SlotTake => ({ trackId: a, clipId: slotOf(s, a, 'x')!.id, from });
  it('puts what is played where the clip was then, round after round', () => {
    const { s, a } = grid(), to = take(s, a, 8);
    const out = [n(70, 9), n(72, 14.5, 0.5), n(74, 7.98)].reduce((x, note) => recordInSlot(x, to, note), s);
    expect(slotOf(out, a, 'x')!.notes.map(x => [x.pitch, x.start]).sort((p, q) => p[0] - q[0])).toEqual([[60, 0], [70, 1], [72, 2.5], [74, 0]]);
    expect(slotOf(out, a, 'x')!.length).toBe(4);
    const bent = recordLaneInSlot(s, to, 'bend', 11, [[11, 1], [11.5, 2], [12.5, 0]]);
    const points = slotOf(bent, a, 'x')!.lanes!.bend!;
    expect(points.every(([b]) => b >= 0 && b < 4)).toBe(true);
    expect(points.some(([b, v]) => b === 3.5 && v === 2)).toBe(true);
  });
  it('ends a new clip on whole bars, or where it was ended', () => {
    const { s, a } = grid(), open = putSlot(s, a, 'x', { ...makeClip(0, OPEN_END), notes: [n(60, 4.2, 0.5)] }), to = take(open, a, 0);
    expect(slotOf(endSlotTake(open, to), a, 'x')!.length).toBe(8);
    expect(slotOf(endSlotTake(open, to, 16), a, 'x')!.length).toBe(16);
    const mic = slotOf(putSlotTake(open, { ...to, from: 4 }, { sample: 'user:1', secs: 9 }, { to: 12 }), a, 'x')!;
    expect([mic.kind, mic.start, mic.length, mic.id]).toEqual(['audio', 0, 8, to.clipId]);
  });
});

describe('the lights of the pads', () => {
  it('show the scenes in the first bank and the clips of the track in the second', () => {
    const { s: plain, a } = grid(), s = changeScene(plain, 'x', { color: '#ff0000' }), pads = Array.from({ length: 16 }, (_, i) => 36 + i);
    expect(padPlace(9)).toEqual({ bank: 1, index: 1 });
    const sum = (l?: readonly number[]) => l!.reduce((x, y) => x + y, 0);
    const still = launchLights(pads, NOTHING, s, a, 0);
    expect(sum(still.get(36))).toBeGreaterThan(0);
    expect(sum(still.get(39))).toBe(0);
    expect(sum(still.get(46))).toBe(0); // the track has no clip in the third scene
    const track = { now: { scene: 'x', start: 0, at: 0 } }, playing = launchLights(pads, { ...NOTHING, tracks: { [a]: track } }, s, a, 0);
    expect(sum(playing.get(44))).toBeGreaterThan(sum(still.get(44)));
  });
});
