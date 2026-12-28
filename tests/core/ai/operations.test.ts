import { describe, expect, it } from 'vitest';
import { answerLabel, EDIT_TOOLS, runEdit } from '../../../src/core/ai/editTools';
import { editInstrument, editSong, INSTRUMENT_OPS, pitchOf, SONG_OPS, type EditWorld } from '../../../src/core/ai/operations';
import { readSongPart } from '../../../src/core/ai/songReader';
import { ToolInputError } from '../../../src/core/ai/toolInput';
import { makeModule } from '../../../src/core/patch';
import { songFromPatch, updateTrack, type Song } from '../../../src/core/song';
import { trackNotes } from '../../../src/core/songPlayback';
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
  sample: k => ({ kick: { id: 's1', name: 'Kick' }, 'bass e2': { id: 's2', name: 'Bass E2', root: 40, loop: { from: 10, to: 90, kind: 'forward' as const } } }[k.toLowerCase()]),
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

  it('makes a track duck under another, and stops it', () => {
    const three = editSong(song, [{ op: 'addTrack', instrument: 'lead', name: 'Bass' }, { op: 'addTrack', instrument: 'hall', name: 'Reverb' }], world).song;
    const r = editSong(three, [{ op: 'duck', track: 'Bass', under: first, depth: 6 }], world);
    expect(r.song.tracks[1].duck).toEqual({ by: first, depth: 6, release: 0.2 });
    expect(r.changes[0].text).toBe('Made “Bass” duck by 6 dB under “Lead”');
    expect(JSON.stringify(readSongPart(r.song, { track: 'Bass' }))).toContain('"depth":"6 dB"');
    // What is left out stays as it is
    const again = editSong(r.song, [{ op: 'duck', track: 'Bass', under: first, release: 400, lowOnly: true }], world).song;
    expect(again.tracks[1].duck).toEqual({ by: first, depth: 6, release: 0.4, low: true });
    expect(editSong(again, [{ op: 'duck', track: 'Bass', under: 'none' }], world).song.tracks[1]).not.toHaveProperty('duck');
    fails(() => editSong(three, [{ op: 'duck', track: 'Bass', under: 'Bass' }], world), /under itself/);
    fails(() => editSong(three, [{ op: 'duck', track: 'Bass', under: 'Reverb' }], world), /effect track/);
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

  it('changes the notes of a pitch where they are, in a clip far longer than is read at once', () => {
    const notes = Array.from({ length: 1114 }, (_, i) => ({ pitch: i % 2 ? 51 : 36, beat: i / 2, length: 0.25, velocity: 50 }));
    const r = editSong(song, [{ op: 'addClip', track: first, bar: 1, bars: 140, notes }], world), { id } = r.song.tracks[0].clips[0];
    const count = (s: Song, pitch: number) => s.tracks[0].clips.reduce((n, c) => n + c.notes.filter(x => x.pitch === pitch).length, 0);
    const swapped = editSong(r.song, [{ op: 'changeNotes', clip: id, pitches: ['D#3'], toPitch: 'F#2' }], world);
    expect([count(swapped.song, 51), count(swapped.song, 42), count(swapped.song, 36)]).toEqual([0, 557, 557]);
    expect(swapped.changes[0].text).toBe('Changed 557 notes on “Lead”');
    // From bar 2 up to bar 3: beats 4 to 8
    const part = editSong(r.song, [{ op: 'changeNotes', track: 'Lead', fromBar: 2, toBar: 3, velocityTimes: 150, transpose: 1, shift: 0.5 }], world).song.tracks[0].clips[0].notes;
    expect(part.filter(n => n.vel === 0.75)).toHaveLength(8);
    expect(part[8]).toEqual({ pitch: 37, start: 4.5, length: 0.25, vel: 0.75 });
    expect(count(editSong(r.song, [{ op: 'changeNotes', clip: id, pitches: [51], remove: true }], world).song, 51)).toBe(0);
    fails(() => editSong(r.song, [{ op: 'changeNotes', clip: id, pitches: [50], toPitch: 42 }], world), /no note there matches/);
    fails(() => editSong(r.song, [{ op: 'changeNotes', clip: id, pitches: [51] }], world), /needs what to change/);
    fails(() => editSong(r.song, [{ op: 'changeNotes', toPitch: 42 }], world), /either a clip, or a track/);
  });

  it('lists the notes of a long clip part by part, and of a split one only those it plays', () => {
    const notes = Array.from({ length: 900 }, (_, i) => ({ pitch: i % 2 ? 51 : 36, beat: i / 2, length: 0.25 }));
    const r = editSong(song, [{ op: 'addClip', track: first, bar: 1, bars: 113, notes }], world), { id } = r.song.tracks[0].clips[0];
    const read = (s: Song, clip: string, notesFrom?: number) => readSongPart(s, { clip, notesFrom }).clip as { notes: number; noteList: string[]; listed?: string; pitches?: object; notesOutsideTheClip?: string };
    expect(read(r.song, id)).toMatchObject({ notes: 900, listed: 'notes 1 to 400 of 900; ask again with notesFrom 401 for the next', pitches: { C2: 450, 'D#3': 450 } });
    expect(read(r.song, id, 801)).toMatchObject({ listed: 'notes 801 to 900 of 900' });
    expect(read(r.song, id, 801).noteList[0]).toMatch(/^C2 at 400 /);
    const split = editSong(r.song, [{ op: 'splitClip', clip: id, bar: 101 }], world), after = split.song.tracks[0].clips[1];
    expect(read(split.song, after.id)).toMatchObject({ notes: 100, notesOutsideTheClip: expect.stringMatching(/^800 more/) });
    expect(read(split.song, after.id).noteList[0]).toMatch(/^C2 at 0 /);
  });

  it('changes the tempo, the master volume and the song’s name', () => {
    const r = editSong(song, [{ op: 'tempo', bpm: 96 }, { op: 'masterVolume', volume: 80 }, { op: 'songInfo', name: 'Night' }], world);
    expect(r.song).toMatchObject({ bpm: 96, vol: 0.8, name: 'Night' });
  });

  it('sets the key by its name, or takes it away', () => {
    const r = editSong(song, [{ op: 'setKey', key: 'Bb major' }], world);
    expect(r.song.key).toEqual({ root: 10, scale: 'major' });
    expect(r.changes[0].text).toBe('Set the key to B♭ major');
    expect(editSong(r.song, [{ op: 'setKey', key: 'none' }], world).song.key).toBeUndefined();
    fails(() => editSong(song, [{ op: 'setKey', key: 'H minor' }], world), /not a key.*harmonic minor/);
  });

  it('sets chords by name, a bar each or longer, and removes them', () => {
    const r = editSong(song, [{ op: 'setChords', bar: 2, chords: ['Am7', { chord: 'C/E', bars: 0.5 }, { chord: 'N.C.', bars: 0.5 }, 'F#m7b5'] }], world);
    expect(r.song.chords).toEqual([
      { beat: 4, root: 9, kind: 'm7' }, { beat: 8, root: 0, kind: 'maj', bass: 4 }, { beat: 10, root: 0, kind: 'none' }, { beat: 12, root: 6, kind: 'm7b5' }]);
    expect(r.changes[0].text).toBe('Set the chords from bar 2: Am7 – C/E – N.C. – F♯m7♭5');
    expect(editSong(r.song, [{ op: 'setChords', bar: 3, chords: [] }], world).song.chords).toHaveLength(1);
    expect(editSong(r.song, [{ op: 'setChords', chords: [] }], world).song.chords).toBeUndefined();
    const long = editSong(song, [{ op: 'addClip', track: first, bar: 1, bars: 8 }, { op: 'setChords', chords: ['Am', 'F'], toEnd: true }], world).song;
    expect(long.chords!.map(c => c.beat)).toEqual([0, 4, 8, 12, 16, 20, 24, 28]);
    fails(() => editSong(song, [{ op: 'setChords', chords: ['Am', 'Cblah'] }], world), /chord 2.*not a chord.*maj7/);
    fails(() => editSong(song, [{ op: 'setChords', chords: [{ chord: 'C', beats: 2 }] }], world), /takes no “beats”/);
  });

  it('makes a repeating clip follow the chords, and stop, sounding the same', () => {
    const playable = songFromPatch({ name: 'Keys', modules: [makeModule('keys', 'k')], cables: [] }), id = playable.tracks[0].id;
    const notes = [{ pitch: 'A2', beat: 0, length: 1 }, { pitch: 'E3', beat: 2, length: 1 }];
    const r = editSong(playable, [
      { op: 'setKey', key: 'A minor' }, { op: 'addClip', track: 'Keys', bar: 1, bars: 2, repeatEvery: 1, notes }, { op: 'setChords', chords: ['Am', 'F'] }, { op: 'followChords', track: 'Keys', way: 'shape' },
    ], world);
    const heard = (s: Song) => trackNotes(s, s.tracks[0]).map(n => n.pitch), clip = r.song.tracks[0].clips[0].id;
    expect(heard(r.song)).toEqual([45, 52, 41, 48]);
    expect(r.changes[3]).toMatchObject({ text: 'Made a clip on “Keys” follow the chords (keep the shape)', track: id, clip });
    const off = editSong(r.song, [{ op: 'followChords', clips: [clip], way: 'off' }], world);
    expect(off.song.tracks[0].clips[0].follow).toBeUndefined();
    expect(heard(off.song)).toEqual(heard(r.song));
    // Notes written into a clip that follows are for the chords there now
    const other = editSong(r.song, [{ op: 'setChords', chords: ['C'] }, { op: 'setNotes', clip, notes: [{ pitch: 'C3', beat: 0, length: 1 }] }], world).song;
    expect(heard(other)).toEqual([48, 53]);
  });

  it('says why clips cannot follow the chords', () => {
    const s = editSong(song, [{ op: 'addClip', track: first, bar: 1, notes: [{ pitch: 60, beat: 0, length: 1 }] }], world).song, id = s.tracks[0].clips[0].id;
    fails(() => editSong(s, [{ op: 'followChords', clips: [id], way: 'near' }], world), /no chords.*setChords first/);
    fails(() => editSong(s, [{ op: 'followChords', clips: [id], way: 'up' }], world), /shape, near or off/);
    fails(() => editSong(s, [{ op: 'followChords', way: 'near' }], world), /either a track/);
    fails(() => editSong(song, [{ op: 'followChords', track: first, way: 'near' }], world), /no clips/);
    const kit = songFromPatch({ name: 'Drums', modules: [makeModule('kit', 'k')], cables: [] });
    fails(() => editSong(kit, [{ op: 'addClip', track: 'Drums', bar: 1 }, { op: 'setChords', chords: ['C'] }, { op: 'followChords', track: 'Drums', way: 'shape' }], world), /plays drums/);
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

describe('groups, humanizing and freezing in edit_song', () => {
  const band = editSong(song, [{ op: 'addTrack', instrument: 'lead', name: 'Bass' }, { op: 'addTrack', instrument: 'hall', name: 'Reverb' }, { op: 'addTrack', instrument: 'lead', name: 'Drums' }], world).song;
  const names = (s: Song) => s.tracks.map(t => (t.group ? '-' : '') + (t.name ?? t.instrument.name));

  it('groups tracks, puts others in, takes them out and dissolves the group', () => {
    const made = editSong(band, [{ op: 'groupTracks', tracks: ['Drums', 'Bass'], name: 'Rhythm' }, { op: 'mix', track: 'Rhythm', volume: 70 }], world);
    expect(names(made.song)).toEqual(['Lead', 'Rhythm', '-Bass', '-Drums', 'Reverb']);
    expect(made.changes[0]).toEqual({ text: 'Made the group “Rhythm” of “Bass” and “Drums”', track: made.made.Rhythm });
    expect(made.song.tracks[1]).toMatchObject({ isGroup: true, vol: 0.7 });
    const more = editSong(made.song, [{ op: 'setGroup', tracks: ['Lead'], group: 'Rhythm' }], world).song;
    expect(names(more)).toEqual(['Rhythm', '-Bass', '-Drums', '-Lead', 'Reverb']);
    expect(names(editSong(more, [{ op: 'setGroup', tracks: ['Lead', 'Bass'], group: 'none' }], world).song)).toEqual(['Rhythm', '-Drums', 'Bass', 'Lead', 'Reverb']);
    expect(names(editSong(more, [{ op: 'ungroup', group: 'Rhythm' }], world).song)).toEqual(['Bass', 'Drums', 'Lead', 'Reverb']);
    // A track of another group moves to the new one
    expect(names(editSong(more, [{ op: 'groupTracks', tracks: ['Bass'], name: 'Low' }], world).song)).toEqual(['Rhythm', '-Drums', '-Lead', 'Low', '-Bass', 'Reverb']);
    const gone = editSong(more, [{ op: 'removeTrack', track: 'Rhythm' }], world);
    expect([names(gone.song), gone.changes[0].text]).toEqual([['Reverb'], 'Removed the group “Rhythm” with its 3 tracks']);
  });

  it('refuses groups in groups, clips on a group and sends that could go round', () => {
    const s = editSong(band, [{ op: 'groupTracks', tracks: ['Lead', 'Bass'], name: 'G' }, { op: 'groupTracks', tracks: ['Reverb', 'Drums'], name: 'H' }], world).song;
    fails(() => editSong(s, [{ op: 'setGroup', tracks: ['G'], group: 'H' }], world), /cannot be in another/);
    fails(() => editSong(s, [{ op: 'setGroup', tracks: ['Lead'], group: 'Bass' }], world), /not a group/);
    fails(() => editSong(s, [{ op: 'groupTracks', tracks: [] }], world), /at least one/);
    fails(() => editSong(s, [{ op: 'addClip', track: 'G', bar: 1 }], world), /has no clips of its own/);
    fails(() => editSong(s, [{ op: 'send', track: 'G', to: 'Reverb', amount: 20 }], world), /outside groups/);
    fails(() => editSong(editSong(song, [{ op: 'groupTracks', tracks: ['Lead'], name: 'All' }], world).song, [{ op: 'removeTrack', track: 'All' }], world), /always has a track/);
  });

  it('humanizes the notes meant, by no more than asked', () => {
    const notes = Array.from({ length: 16 }, (_, i) => ({ pitch: i % 2 ? 42 : 36, beat: i / 2, length: 0.25, velocity: 60 }));
    const s = editSong(band, [{ op: 'addClip', track: 'Drums', bar: 1, bars: 2, notes }], world).song, was = s.tracks[3].clips[0];
    const r = editSong(s, [{ op: 'humanize', clip: was.id, pitches: [42], fromBar: 2, timing: 20, velocity: 10 }], world), now = r.song.tracks[3].clips[0].notes;
    expect(r.changes[0]).toEqual({ text: 'Humanized 4 notes on “Drums”', track: s.tracks[3].id, clip: was.id });
    const moved = was.notes.filter(n => !now.some(x => x.pitch === n.pitch && x.start === n.start && x.vel === n.vel));
    expect(moved.length).toBeGreaterThan(0);
    expect(moved.every(n => n.pitch === 42 && n.start >= 4)).toBe(true);
    // 20 ms at 120 bpm are 0.04 beats
    for (const n of moved) expect(now.some(x => x.pitch === 42 && Math.abs(x.start - n.start) <= 0.0401 && Math.abs(x.vel - n.vel) <= 0.1001)).toBe(true);
    expect(editSong(s, [{ op: 'humanize', track: 'Drums' }], world).changes[0].text).toBe('Humanized 16 notes on “Drums”');
    // Of a bar that repeats, only the hats of its third round
    const loop = editSong(band, [{ op: 'addClip', track: 'Drums', bar: 1, bars: 4, repeatEvery: 1, notes: notes.slice(0, 8) }], world).song;
    const third = editSong(loop, [{ op: 'humanize', track: 'Drums', pitches: [42], fromBar: 3, toBar: 4 }], world);
    expect(third.changes[0].text).toBe('Humanized 4 notes on “Drums”, each repeat in its own way');
    expect(third.song.tracks[3].clips[0].notes).toHaveLength(32);
    fails(() => editSong(s, [{ op: 'humanize', track: 'Drums', pitches: [50] }], world), /no note there matches/);
    fails(() => editSong(s, [{ op: 'humanize', track: 'Drums', timing: 80 }], world), /from 0 to 50/);
  });

  it('freezes a track and thaws it, and says why one cannot be frozen', () => {
    const s = updateTrack(band, first, t => ({ ...t, follow: true })), frozen = editSong(s, [{ op: 'freeze', track: 'Lead' }], world);
    expect([frozen.song.tracks[0].frozen, frozen.changes[0].text]).toEqual([true, 'Froze “Lead”']);
    expect(editSong(frozen.song, [{ op: 'freeze', track: 'Lead', on: false }], world).song.tracks[0].frozen).toBeUndefined();
    fails(() => editSong(s, [{ op: 'freeze', track: 'Reverb' }], world), /effect track/);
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

  it('passes every result through the song’s gate, which leaves what did not change the same object', () => {
    const broken = { ...song, tracks: [{ ...song.tracks[0], pan: 5 }, ...song.tracks.slice(1)] }, r = editSong(broken, [{ op: 'tempo', bpm: 97 }], world).song;
    expect([r.bpm, r.tracks[0].pan]).toEqual([97, 1]);
    expect(r.tracks[0].instrument).toBe(song.tracks[0].instrument);
  });
});

describe('the edit tools', () => {
  it('describe every operation there is', () => {
    for (const [i, ops] of [SONG_OPS, INSTRUMENT_OPS].entries()) for (const op of ops) expect(EDIT_TOOLS[i].description, op).toMatch(new RegExp(`\\b${op} \\{`));
  });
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
