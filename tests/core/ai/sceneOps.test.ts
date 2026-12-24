// The assistant and the grid of clips to launch: making scenes, filling them, changing their clips, arranging them, and reading and launching them.
import { describe, expect, it } from 'vitest';
import { editSong, type EditWorld } from '../../../src/core/ai/operations';
import { readSongPart } from '../../../src/core/ai/songReader';
import { planTransport, planUi } from '../../../src/core/ai/uiTools';
import { scenesOf, slotOf } from '../../../src/core/launchGrid';
import { placedSections } from '../../../src/core/sections';
import { SubPath } from '../../../src/core/subPath';
import { addTrack, lastBarEnd, renameTrack, songFromPatch, type Song } from '../../../src/core/song';

const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined as never, trackPalette: ['#111111', '#222222'], cablePalette: ['#333333'] };
const empty = { modules: [], cables: [] };
const base = (): Song => { let s = addTrack(songFromPatch(empty), empty); s = renameTrack(s, s.tracks[0].id, 'Bass'); return renameTrack(s, s.tracks[1].id, 'Pad'); };
const edit = (s: Song, ...ops: object[]) => editSong(s, ops, world);
const n = (pitch: string, beat: number) => ({ pitch, beat, length: 1 });
const filled = () => edit(base(),
  { op: 'addScene', name: 'Verse', rounds: 2 }, { op: 'addScene', name: 'Break' },
  { op: 'putInScene', track: 'Bass', scene: 'verse', notes: [n('C2', 0), n('G2', 2)], bars: 1 },
  { op: 'putInScene', track: 'Pad', scene: 'Break', notes: [n('C4', 0)], bars: 2 });

describe('the assistant’s operations on the grid', () => {
  it('make scenes and fill them', () => {
    const { song, made, changes } = filled(), [verse, brk] = scenesOf(song);
    expect([verse.name, verse.rounds, brk.name]).toEqual(['Verse', 2, 'Break']);
    expect(made).toMatchObject({ Verse: verse.id, 'Bass in Verse': slotOf(song, song.tracks[0].id, verse.id)!.id });
    expect(changes.at(-1)!.text).toBe('Put a clip of “Pad” into the scene “Break”');
    const after = edit(song, { op: 'changeScene', scene: 'Break', name: 'Bridge', position: 1, color: '#FF0000' }, { op: 'copyScene', scene: 'Verse' }, { op: 'removeScene', scene: 'Verse' }).song;
    expect(scenesOf(after).map(x => x.name)).toEqual(['Bridge', 'Verse 2']);
  });
  it('change a clip there by the operations for any clip', () => {
    const { song, made } = filled(), id = made['Bass in Verse'], t = song.tracks[0].id, scene = made.Verse;
    const out = edit(song, { op: 'addNotes', clip: id, notes: [n('D2', 3)] }, { op: 'changeNotes', clip: id, transpose: 12 }, { op: 'moveClip', clip: id, bars: 2 }), clip = slotOf(out.song, t, scene)!;
    expect(clip.notes.map(x => x.pitch)).toEqual([48, 55, 50]);
    expect(clip.length).toBe(8);
    expect(out.changes).toHaveLength(3);
    expect(slotOf(edit(song, { op: 'removeClip', clip: id }).song, t, scene)).toBeUndefined();
    expect(() => edit(song, { op: 'moveClip', clip: id, bar: 3 })).toThrow(/has no bar/);
    expect(() => edit(song, { op: 'copyClip', clip: id, bars: [2] })).toThrow(/is in the grid/);
  });
  it('lay scenes out on the timeline as sections, on an empty one and after what is there', () => {
    const { song } = filled(), out = edit(song, { op: 'arrangeScenes', scenes: ['Verse', { scene: 'Break', rounds: 1 }, 'Verse'] }).song;
    expect(placedSections(out).map(x => [x.name, x.start, x.end])).toEqual([['Verse', 0, 8], ['Break', 8, 16], ['Verse 2', 16, 24]]);
    const starts = (t: number) => out.tracks[t].clips.map(c => [c.start, c.length]);
    expect(starts(0)).toEqual([[0, 8], [16, 8]]);
    expect(starts(1)).toEqual([[8, 8]]);
    const more = edit(out, { op: 'arrangeScenes', scenes: ['Break'] }).song;
    expect(lastBarEnd(more)).toBe(32);
    expect(() => edit(song, { op: 'arrangeScenes', scenes: ['Chorus'] })).toThrow(/no scene “Chorus”/);
  });
  it('read and launch it', () => {
    const { song, made } = filled(), track = readSongPart(song, { track: 'Bass' }) as { clipsToLaunch: Record<string, { id: string; notes: number; from?: string }> };
    expect(track.clipsToLaunch.Verse).toMatchObject({ id: made['Bass in Verse'], notes: 2 });
    expect(track.clipsToLaunch.Verse.from).toBeUndefined();
    expect(readSongPart(song, { clip: made['Bass in Verse'] })).toMatchObject({ scene: 'Verse', clip: { noteList: ['C2 at 0 for 1, velocity 80%', 'G2 at 2 for 1, velocity 80%'] } });
    expect(planTransport({ action: 'launch', scene: 'verse', track: 'Bass' }, song)).toEqual({ do: 'launch', scene: made.Verse, track: song.tracks[0].id });
    expect(() => planTransport({ action: 'launch', scene: 'verse', track: 'Pad' }, song)).toThrow(/has no clip/);
    const w = { song, shownTrack: song.tracks[0].id, path: SubPath.ROOT, moduleType: () => undefined };
    expect(planUi({ launch: true, pianoRoll: made['Bass in Verse'] }, w, {}).map(s => s.do)).toEqual(['launch', 'roll']);
  });
});
