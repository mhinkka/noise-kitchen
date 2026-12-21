import { describe, expect, it } from 'vitest';
import { answerLabel, runEdit } from '../../../src/core/ai/editTools';
import { editInstrument, editSong, pitchOf, type EditWorld } from '../../../src/core/ai/operations';
import { ToolInputError } from '../../../src/core/ai/toolInput';
import { makeModule } from '../../../src/core/patch';
import { songFromPatch, type Song } from '../../../src/core/song';
import { makeSub } from '../../../src/core/subpatch';
import type { ModType, Patch } from '../../../src/core/types';

const lead: Patch = {
  name: 'Lead', modules: [makeModule('vco', 'vco1'), makeModule('vcf', 'vcf1'), makeModule('vca', 'vca1')],
  cables: [{ id: 'c1', from: { m: 'vco1', p: 'saw' }, to: { m: 'vcf1', p: 'in' }, color: '#fff' }],
};
const verb: Patch = { name: 'Hall', modules: [makeModule('return', 'ret1')], cables: [] };
const world: EditWorld = {
  instrument: n => ({ hall: verb, lead }[n.trim().toLowerCase()]),
  moduleType: k => (['vco', 'vcf', 'vca', 'lfo', 'adsr'].includes(k.toLowerCase()) ? k.toLowerCase() as ModType : undefined),
  trackPalette: ['#111111', '#222222'], cablePalette: ['#abcdef'],
};
const song: Song = songFromPatch(lead);
const first = song.tracks[0].id;
const fails = (fn: () => unknown, message: RegExp) => { expect(fn).toThrow(ToolInputError); expect(fn).toThrow(message); };

describe('edit_song', () => {
  it('adds tracks from instruments by name, and says what it did with the ids', () => {
    const r = editSong(song, [{ op: 'addTrack', instrument: 'Hall', name: 'Reverb' }, { op: 'addTrack' }], world);
    expect(r.song.tracks.map(t => t.name ?? t.instrument.name)).toEqual(['Lead', 'Reverb', undefined]);
    expect(r.changes.map(c => c.text)).toEqual(['Added the track “Reverb”', 'Added the track “Untitled”']);
    expect(r.made.Reverb).toBe(r.song.tracks[1].id);
    expect(r.changes[0].track).toBe(r.song.tracks[1].id);
  });

  it('mixes and sends to an effect track only', () => {
    const two = editSong(song, [{ op: 'addTrack', instrument: 'hall', name: 'Reverb' }], world).song;
    const r = editSong(two, [{ op: 'mix', track: 'Lead', volume: 50, pan: -100, mute: true }, { op: 'send', track: 'Lead', to: 'Reverb', amount: 30 }], world);
    expect(r.song.tracks[0]).toMatchObject({ vol: 0.5, pan: -1, mute: true, sends: { [two.tracks[1].id]: 0.3 } });
    expect(r.changes[0].text).toBe('Set “Lead”: volume 50%, pan -100, muted');
    fails(() => editSong(two, [{ op: 'send', track: 'Reverb', to: 'Lead', amount: 10 }], world), /not an effect track/);
  });

  it('writes clips with notes placed in beats from their start', () => {
    const r = editSong(song, [{ op: 'addClip', track: first, bar: 2, bars: 2, notes: [{ pitch: 'E4', beat: 0.5, length: 1 }, { pitch: 'Bb3', beat: 1, length: 0.5, velocity: 100 }] }], world);
    const clip = r.song.tracks[0].clips[0];
    expect(clip).toMatchObject({ kind: 'notes', start: 4, length: 8 });
    expect(clip.notes).toEqual([{ pitch: 64, start: 0.5, length: 1, vel: 0.8 }, { pitch: 58, start: 1, length: 0.5, vel: 1 }]);
    expect(r.changes[0]).toMatchObject({ text: 'Added a clip of 2 notes to “Lead” at bar 2', clip: clip.id });
    const again = editSong(r.song, [{ op: 'setNotes', clip: clip.id, notes: [{ pitch: 60, beat: 0, length: 4 }] }, { op: 'moveClip', clip: clip.id, bar: 5 }], world).song;
    expect(again.tracks[0].clips[0]).toMatchObject({ start: 16, notes: [{ pitch: 60 }] });
  });

  it('changes the tempo, the master volume and the song’s name', () => {
    const r = editSong(song, [{ op: 'tempo', bpm: 96 }, { op: 'masterVolume', volume: 80 }, { op: 'songInfo', name: 'Night' }], world);
    expect(r.song).toMatchObject({ bpm: 96, vol: 0.8, name: 'Night' });
  });

  it('does all of a call or none of it, and says what is wrong', () => {
    const ops = [{ op: 'tempo', bpm: 100 }, { op: 'renameTrack', track: 'Drums', name: 'x' }];
    fails(() => editSong(song, ops, world), /no track “Drums”.*Lead/);
    fails(() => editSong(song, [{ op: 'tempo', bpm: 1000 }], world), /from 30 to 300/);
    fails(() => editSong(song, [{ op: 'tempo', bpm: 90, speed: 2 }], world), /takes no “speed”/);
    fails(() => editSong(song, [{ op: 'explode' }], world), /no song operation “explode”/);
    fails(() => editSong(song, [], world), /at least one/);
    fails(() => editSong(song, [{ op: 'addTrack', instrument: 'Tuba' }], world), /no instrument “Tuba”/);
    fails(() => editSong(song, [{ op: 'removeTrack', track: 'Lead' }], world), /always has a track/);
    fails(() => editSong(song, [{ op: 'addClip', track: first, bar: 1, notes: [{ pitch: 'H2', beat: 0, length: 1 }] }], world), /not a pitch/);
  });
});

describe('edit_instrument', () => {
  it('adds a module with an id of Claude’s, sets its knobs and connects it by jack labels', () => {
    const r = editInstrument(song, 'Lead', [], [
      { op: 'addModule', type: 'LFO', id: 'wobble', knobs: {} },
      { op: 'connect', from: 'vcf1.lpf', to: 'vca1.in' },
      { op: 'setKnob', module: 'vcf1', knob: 'cutoff', value: 500 },
    ], world);
    const p = r.song.tracks[0].instrument;
    expect(p.modules.map(m => m.id)).toEqual(['vco1', 'vcf1', 'vca1', 'wobble']);
    expect(p.modules[1].params.cutoff).toBe(500);
    expect(p.cables.at(-1)).toMatchObject({ from: { m: 'vcf1', p: 'lpf' }, to: { m: 'vca1', p: 'in' }, color: '#abcdef' });
    expect(r.changes.map(c => c.text)).toEqual(['Added LFO to “Lead”', 'Connected VCF LPF to VCA In in “Lead”', 'Set Cutoff on VCF in “Lead”']);
    expect(r.changes[0]).toMatchObject({ track: first, module: 'wobble' });
  });

  it('removes a module with its cables, disconnects, and bypasses', () => {
    const r = editInstrument(song, first, [], [{ op: 'disconnect', to: 'vcf1.in' }, { op: 'removeModule', module: 'vca1' }, { op: 'bypass', module: 'vcf1' }], world);
    const p = r.song.tracks[0].instrument;
    expect(p.cables).toEqual([]);
    expect(p.modules.map(m => m.id)).toEqual(['vco1', 'vcf1']);
    expect(p.modules[1].bypass).toBe(true);
  });

  it('works inside a sub-patch, and makes sub-patches', () => {
    const grouped = editInstrument(song, first, [], [{ op: 'makeSubPatch', modules: ['vcf1', 'vca1'], name: 'Tone', id: 'tone' }], world);
    expect(grouped.made).toEqual({ Tone: 'tone' });
    const inside = editInstrument(grouped.song, first, ['tone'], [{ op: 'setKnob', module: 'vcf1', knob: 'Res', value: 0.5 }], world);
    const sub = inside.song.tracks[0].instrument.modules.find(m => m.id === 'tone')!.sub!;
    expect(sub.patch.modules.find(m => m.id === 'vcf1')!.params.res).toBe(0.5);
    expect(inside.changes[0]).toMatchObject({ path: ['tone'], module: 'vcf1', text: 'Set Res on VCF in “Lead” (inside Tone)' });
    fails(() => editInstrument(song, first, ['vco1'], [{ op: 'bypass', module: 'vco1' }], world), /not a sub-patch/);
  });

  it('refuses knobs, jacks and modules that are not there, or values out of range', () => {
    fails(() => editInstrument(song, first, [], [{ op: 'setKnob', module: 'vcf1', knob: 'Cutoff', value: 1e9 }], world), /takes a number from/);
    fails(() => editInstrument(song, first, [], [{ op: 'setKnob', module: 'vcf1', knob: 'Colour', value: 1 }], world), /no knob “Colour”.*Cutoff/);
    fails(() => editInstrument(song, first, [], [{ op: 'connect', from: 'vco1.in', to: 'vcf1.in' }], world), /no output “in”/);
    fails(() => editInstrument(song, first, [], [{ op: 'connect', from: 'vco1.saw', to: 'vcf1.in' }], world), /already connected/);
    fails(() => editInstrument(song, first, [], [{ op: 'removeModule', module: 'osc' }], world), /no module “osc”.*VCO \(vco1\)/);
    fails(() => editInstrument(song, first, [], [{ op: 'addModule', type: 'LFO', id: 'vco1' }], world), /cannot be the new module’s id/);
  });

  it('names the instrument', () => {
    const r = editInstrument(song, first, [], [{ op: 'instrumentInfo', name: 'Acid', description: 'A *squelchy* bass' }], world);
    expect(r.song.tracks[0].instrument).toMatchObject({ name: 'Acid', desc: 'A *squelchy* bass' });
  });

  it('passes every result through the song’s gate', () => {
    const r = editSong(song, [{ op: 'tempo', bpm: 120 }], world);
    expect(r.song).not.toBe(song);
    expect(r.song.tracks[0].instrument.modules).toHaveLength(3);
  });
});

describe('the edit tools', () => {
  it('take the track on the rack when edit_instrument names none, and refuse other fields', () => {
    const r = runEdit('edit_instrument', { operations: [{ op: 'bypass', module: 'vco1' }] }, song, first, world);
    expect(r.song.tracks[0].instrument.modules[0].bypass).toBe(true);
    expect(() => runEdit('edit_song', { operations: [{ op: 'tempo', bpm: 90 }], track: 'Lead' }, song, first, world)).toThrow(/takes no “track”/);
  });
  it('read pitches as names or numbers', () => {
    expect([pitchOf('C4'), pitchOf('c#4'), pitchOf('Db4'), pitchOf('A-1'), pitchOf(127), pitchOf('C9'), pitchOf(128), pitchOf('X')]).toEqual([60, 61, 61, 9, 127, 120, undefined, undefined]);
  });
  it('label one answer’s changes as one undo step', () => {
    expect(answerLabel([{ text: 'Added the track “Bass”' }])).toBe('Assistant: Added the track “Bass”');
    expect(answerLabel([{ text: 'Added the track “Bass”' }, { text: 'x' }, { text: 'y' }])).toBe('Assistant: Added the track “Bass” and 2 more');
  });
});

// makeSub is used by the app's own Ctrl+G; the operation must give the same sub-patch
it('makes the same sub-patch as Ctrl+G', () => {
  const r = editInstrument(song, first, [], [{ op: 'makeSubPatch', modules: ['vcf1'], name: 'F', id: 's1' }], world);
  expect(r.song.tracks[0].instrument.modules.find(m => m.id === 's1')!.sub!.patch.modules.map(m => m.id))
    .toEqual(makeSub(song.tracks[0].instrument, ['vcf1'], 'F', 's1').modules.find(m => m.id === 's1')!.sub!.patch.modules.map(m => m.id));
});
