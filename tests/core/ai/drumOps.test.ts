// The assistant laying out a drum kit: its rows and its pads.
import { describe, expect, it } from 'vitest';
import { editSong, type EditWorld } from '../../../src/core/ai/operations';
import { readSongPart } from '../../../src/core/ai/songReader';
import { makeModule } from '../../../src/core/patch';
import { makeClip, putClip, songFromPatch, type Song } from '../../../src/core/song';
import type { DrumLayout, Patch } from '../../../src/core/types';
import { voicePatch } from '../../fixtures';

const KICK = 36, SNARE = 38, HAT = 42, BELL = 56;
const kit: Patch = { modules: [makeModule('kit', 'kit'), makeModule('audio', 'out')], cables: [{ id: 'c', from: { m: 'kit', p: 'l' }, to: { m: 'out', p: 'l' }, color: '#ffffff' }], name: 'Kit' };
const world = (newDrums?: DrumLayout): EditWorld => ({ instrument: () => kit, moduleType: () => undefined, sample: () => undefined, trackPalette: ['#111111'], cablePalette: ['#222222'], newDrums });
const empty = songFromPatch(kit), id = empty.tracks[0].id;
const song = putClip(empty, id, makeClip(0, 4, [KICK, HAT, KICK].map((pitch, i) => ({ pitch, start: i, length: 0.25, vel: 1 }))));
const lay = (s: Song, o: object) => editSong(s, [{ op: 'drumLayout', track: 'Kit', ...o }], world());
const drums = (s: Song) => s.tracks[0].instrument.drums;

describe('drumLayout', () => {
  it('shows drums by name or pitch, those used, all or the usual ones', () => {
    const r = lay(song, { show: ['acoustic snare', 'Cowbell', KICK, 'F#2'] });
    expect(drums(r.song)).toEqual({ shown: [KICK, SNARE, HAT, BELL] });
    expect(r.changes).toEqual([{ text: 'Laid out the drums of “Kit”: rows for 4 drums', track: id }]);
    expect(drums(lay(song, { show: 'used' }).song)).toEqual({ shown: [KICK, HAT] });
    expect(drums(lay(song, { show: 'all' }).song)!.shown).toHaveLength(47);
    expect(drums(lay(r.song, { show: 'usual' }).song)).toBeUndefined();
  });
  it('puts drums on pads: those shown, some by the number of the pad, or as the pads send', () => {
    const r = lay(song, { show: [BELL, KICK], pads: 'shown' });
    expect(Object.values(drums(r.song)!.pads!).slice(0, 3)).toEqual([KICK, BELL, null]);
    const more = lay(r.song, { pads: [{ pad: 2, drum: 'none' }, { pad: 9, drum: 'Closed Hi-Hat' }] });
    expect(drums(more.song)!.pads).toMatchObject({ 0: KICK, 1: null, 8: HAT });
    expect(JSON.stringify(readSongPart(more.song, { track: 'Kit' }))).toContain('"1":"Bass Drum 1 (36)","2":"none"');
    expect(drums(lay(more.song, { pads: 'asSent' }).song)).toEqual({ shown: [KICK, BELL] });
  });
  it('says what is wrong', () => {
    expect(() => lay(song, {})).toThrow(/needs/);
    expect(() => lay(song, { show: ['Gong'] })).toThrow(/not a drum/);
    expect(() => lay(song, { pads: 'shown' })).toThrow(/Give “show” too/);
    expect(() => lay(song, { pads: [{ pad: 0, drum: KICK }] })).toThrow(/pad/);
    expect(() => lay(empty, { show: 'used' })).toThrow(/no hits/);
    expect(() => editSong(songFromPatch({ ...voicePatch(), name: 'Kit' }), [{ op: 'drumLayout', track: 'Kit', show: 'all' }], world())).toThrow(/plays no drums/);
  });
  it('is that of new kits on a track it adds', () => {
    expect(editSong(song, [{ op: 'addTrack', instrument: 'Kit' }], world({ shown: [KICK] })).song.tracks[1].instrument.drums).toEqual({ shown: [KICK] });
  });
});
