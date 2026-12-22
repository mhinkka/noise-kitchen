// Saving a song as a MIDI file: what is written is read back with the reader, and opened as a song again.
import { describe, expect, it } from 'vitest';
import type { GmProgram } from '../../src/core/generalMidi';
import { goesAlong, midiExportTracks, midiOfSong } from '../../src/core/midiExport';
import { readMidiFile, type MidiEvent, type MidiFile } from '../../src/core/midiFile';
import { midiSong, songOfParts } from '../../src/core/midiImport';
import { writeMidiFile } from '../../src/core/midiWrite';
import { laneAt, type Lanes } from '../../src/core/lanes';
import { addTrack, makeClip, mixTrack, putClip, songFromPatch, trackName, type Note, type Song } from '../../src/core/song';
import { notesStarting, trackNotes } from '../../src/core/songPlayback';
import { PRESETS } from '../../src/presets';
import { placedSections } from '../../src/core/sections';
import { swung } from '../../src/core/swing';
import { EXAMPLE_SONGS } from '../../src/songs';
import { voicePatch } from '../fixtures';

const note = (pitch: number, start: number, length = 1, vel = 1): Note => ({ pitch, start, length, vel });
const preset = (name: string) => { const p = PRESETS.find(x => x.name === name)!; return { ...p.patch, name: p.name, gm: p.gm }; };
/** A song of tracks with these notes and lanes, played by these programs. */
const songOf = (...tracks: { gm?: GmProgram; notes?: Note[]; lanes?: Lanes; vol?: number; pan?: number }[]): Song => tracks.reduce<Song | null>((s, { gm, notes = [note(60, 0)], lanes, vol = 1, pan = 0 }, i) => {
  const p = { ...voicePatch(), name: `T${i}`, ...(gm ? { gm } : {}) }, next = s ? addTrack(s, p) : songFromPatch(p), { id } = next.tracks[i];
  return mixTrack(putClip(next, id, { ...makeClip(0, 8, notes), ...(lanes ? { lanes } : {}) }), id, { vol, pan });
}, null)!;
const all = (s: Song) => { const t = midiExportTracks(s); return s.tracks.map((track, i) => ({ track, gm: t[i].gm })); };
const reread = (f: MidiFile): MidiFile => { const r = readMidiFile(writeMidiFile(f)); if ('error' in r) throw new Error(r.error); return r; };
/** Saves all tracks of a song and opens the file. */
const again = (s: Song) => { const m = midiSong(reread(midiOfSong(s, all(s)).file)); if ('error' in m) throw new Error(m.error); return m; };
const events = (s: Song, track: number, kind: MidiEvent['kind']) => midiOfSong(s, all(s)).file.tracks[track + 1].events.filter(e => e.kind === kind);

describe('writeMidiFile', () => {
  it('writes what the reader reads back the same', () => {
    const f: MidiFile = { ticksPerBeat: 960, damaged: false, tracks: [
      { name: 'Ä song – 1', end: 5_000_000, events: [{ tick: 0, kind: 'meter', beats: 7, unit: 8 }, { tick: 0, kind: 'tempo', bpm: 120 }, { tick: 300, kind: 'tempo', bpm: 60 }] },
      { name: undefined, end: 96_000_000, events: [
        { tick: 0, kind: 'program', channel: 3, program: 40 }, { tick: 0, kind: 'control', channel: 3, control: 7, value: 127 }, { tick: 5, kind: 'bend', channel: 3, value: -1 },
        { tick: 127, kind: 'on', channel: 3, pitch: 60, vel: 1 }, { tick: 128, kind: 'bend', channel: 3, value: 0.5 }, { tick: 20_000, kind: 'off', channel: 3, pitch: 60 }] },
    ] };
    expect(reread(f)).toEqual(f);
  });
  it('takes long tracks', () => {
    const many = Array.from({ length: 200_000 }, (_, i): MidiEvent => ({ tick: i, kind: 'control', channel: 0, control: 1, value: i % 128 }));
    expect(reread({ ticksPerBeat: 480, damaged: false, tracks: [{ events: many, end: 200_000 }] }).tracks[0].events).toHaveLength(200_000);
  });
});

describe('the tracks to save', () => {
  it('begin with the program of their instrument, the drums for a kit, or else a piano', () => {
    const { gm: _gm, ...kit } = preset('GM drum kit'), s = addTrack(songOf({ gm: 41 }, {}), kit);
    expect(midiExportTracks(s).map(t => [t.gm, t.known])).toEqual([[41, true], [1, false], ['drums', true]]);
  });
  it('are those heard that have notes', () => {
    const s = songOf({}, { notes: [] }, {}, {}, { vol: 0 }), [, , c, d] = s.tracks;
    expect(midiExportTracks(mixTrack(mixTrack(s, c.id, { mute: true }), d.id, { off: true })).map(goesAlong)).toEqual([true, false, false, false, false]);
  });
  it('are not those whose notes only let a sequencer play', () => {
    const s = EXAMPLE_SONGS.find(x => x.name === 'House arrangement')!.make();
    const t = midiExportTracks(s).filter(x => !goesAlong(x));
    expect(t.map(x => [x.name, x.sequenced, x.onlyStarts])).toEqual([['Tops', true, true], ['Acid', true, true]]);
  });
});

describe('a song saved and opened again', () => {
  it('keeps its chords, which do not end up in its description', () => {
    const chords = [{ beat: 0, root: 10, kind: 'maj' as const }, { beat: 4, root: 2, kind: 'm7b5' as const }, { beat: 6, root: 0, kind: 'none' as const }, { beat: 8, root: 5, kind: '7' as const, bass: 9 }];
    const s = { ...songOf({}), key: { root: 5, scale: 'major' as const }, chords };
    const file = reread(midiOfSong(s, all(s)).file);
    expect(file.tracks[0].texts?.map(t => t.text)).toEqual(['Bb', 'Dm7b5', 'N.C.', 'F7/A']);
    expect(again(s).chords).toEqual(chords);
    expect(again(s).about ?? '').not.toContain('N.C.');
    expect(songOfParts(again(s), 'x', []).chords).toEqual(chords);
  });
  it('takes no words for chords', () => {
    const f = midiOfSong(songOf({}), all(songOf({}))).file;
    const chordsOf = (...texts: [number, string][]) => {
      const m = midiSong(reread({ ...f, tracks: [{ ...f.tracks[0], texts: texts.map(([tick, text]) => ({ tick, kind: 'text' as const, text })) }, ...f.tracks.slice(1)] }));
      return 'error' in m ? m.error : m.chords?.length ?? 0;
    };
    expect([chordsOf([0, 'A']), chordsOf([0, 'A'], [960, 'day'], [1920, 'C']), chordsOf([0, 'Made by hand'], [0, 'A'], [960, 'Dm'])]).toEqual([0, 0, 2]);
  });
  it('keeps its key, but C major only where the notes fit it', () => {
    const inC = [60, 62, 64, 65, 67, 69, 71, 72].map((pitch, i) => ({ pitch, start: i, length: 1, vel: 0.8 }));
    const key = { root: 3, scale: 'minor' as const }, plain = { root: 0, scale: 'major' as const };
    expect(again({ ...songOf({}), key }).key).toEqual(key);
    expect(again(songOf({})).key).toBeUndefined();
    expect(again({ ...songOf({ notes: inC }), key: plain }).key).toEqual(plain);
    expect(again({ ...songOf({ notes: inC.map(n => ({ ...n, pitch: n.pitch + 6 })) }), key: plain }).key).toBeUndefined();
  });
  it.each(EXAMPLE_SONGS.map(e => [e.name, e] as const))('has the same notes, tempo and sounds: %s', (_name, example) => {
    const s = example.make(), chosen = all(s).filter(c => trackNotes(s, c.track).length), { file, remarks } = midiOfSong(s, chosen), m = midiSong(reread(file));
    if ('error' in m) throw new Error(m.error);
    expect(m.beatsPerBar).toBe(s.beatsPerBar);
    const starts = (x: Pick<Song, 'sections'>) => placedSections(x).map(p => [p.name, p.start]);
    expect(starts(m)).toEqual(starts(s));
    expect(m.about ?? '').not.toContain('Markers');
    const speeds = (x: { bpm: number; tempos?: { bpm: number }[] }) => [x.bpm, ...(x.tempos ?? []).map(t => t.bpm)];
    expect(speeds(m)).toHaveLength(speeds(s).length);
    speeds(m).forEach((bpm, i) => expect(bpm).toBeCloseTo(speeds(s)[i], 2));
    expect(m.parts.map(p => p.name)).toEqual(chosen.map(c => trackName(c.track)));
    if (!remarks.length) expect(m.parts.map(p => p.gm)).toEqual(chosen.map(c => c.gm));
    const back = songOfParts(m, 'x', m.parts.map(part => ({ part, instrument: voicePatch() })));
    chosen.forEach(({ track }, i) => {
      const key = (n: { pitch: number; start: number }) => `${n.pitch} ${Math.round(n.start * 960)}`;
      // A file says how a song swings by where its notes are
      const was = new Map(trackNotes(s, track).map(n => ({ ...n, start: swung(n.start, s.swing), end: swung(n.end, s.swing) })).map(n => [key(n), n])), now = notesStarting(back.tracks[i].clips, 0, Infinity);
      expect(new Set(now.map(key))).toEqual(new Set(was.keys()));
      const strays = now.filter(n => Math.abs(n.end - was.get(key(n))!.end) > 0.002).length;
      expect(strays / now.length).toBeLessThan(0.02); // only where a pitch starts again while it sounds
    });
  });

  it('keeps volume, pan and velocity', () => {
    const [a, b] = again(songOf({ vol: 0.25, pan: -1, notes: [note(60, 0, 1, 0.5)] }, { gm: 41, vol: 1, pan: 0.5 })).parts;
    expect([a.vol, a.pan]).toEqual([0.25, -1]);
    expect(a.notes[0].vel).toBeCloseTo(0.5, 1);
    expect(b.vol).toBe(1);
    expect(b.pan).toBeCloseTo(0.5, 1);
  });
  it('turns all tracks down together when one is louder than MIDI goes', () => {
    const [a, b] = again(songOf({ vol: 2 }, { gm: 41, vol: 1 })).parts;
    expect(a.vol / b.vol).toBeCloseTo(2, 1);
  });
  it('keeps bends, modulation, fades and moving pans', () => {
    const lanes: Lanes = { bend: [[1, 7], [2, 0]], mod: [[0, 0.5]], vol: [[0, 0.25], [4, 1]], pan: [[3, -1]] };
    const s = songOf({ lanes, notes: [note(60, 0, 7)], pan: 0.5 }), [p] = again(s).parts, clip = { ...makeClip(0, 8), lanes: p.lanes };
    for (const [beat, bend, mod, vol, pan] of [[0.5, 0, 0.5, 0.25, 0.5], [1.5, 7, 0.5, 0.25, 0.5], [3.5, 0, 0.5, 0.25, -0.5], [5, 0, 0.5, 1, -0.5]]) {
      expect(laneAt([clip], 'bend', beat)).toBeCloseTo(bend, 2);
      expect(laneAt([clip], 'mod', beat)).toBeCloseTo(mod, 1);
      expect(laneAt([clip], 'vol', beat) * p.vol).toBeCloseTo(vol, 1);
      expect(laneAt([clip], 'pan', beat)).toBeCloseTo(pan, 1);
    }
  });
  it('writes repeats out, and notes only where their clip is', () => {
    const s = songFromPatch(voicePatch());
    expect(again(putClip(s, s.tracks[0].id, { ...makeClip(2, 5, [note(60, 0), note(61, 1, 9), note(62, 3)]), loop: 2 })).parts[0].notes.map(n => [n.pitch, n.start, n.length]))
      .toEqual([[60, 2, 1], [61, 3, 1], [60, 4, 1], [61, 5, 1], [60, 6, 1]]);
  });
  it.each([[4, 4, 4], [3.5, 7, 8], [0.75 + 2, 11, 16]])('writes a bar of %f beats as %i/%i', (beatsPerBar, beats, unit) => {
    const s = { ...songOf({}), beatsPerBar };
    expect(midiOfSong(s, all(s)).file.tracks[0].events[0]).toMatchObject({ beats, unit });
    expect(again(s).beatsPerBar).toBe(beatsPerBar);
  });
});

describe('swing', () => {
  it('is in the places of the notes, as a file cannot say it otherwise', () => {
    const s = { ...songOf({ notes: [note(60, 0, 0.5), note(62, 0.5, 0.5)] }), swing: { unit: 0.5, share: 0.6 } };
    expect(again(s).parts[0].notes.map(n => [Math.round(n.start * 10) / 10, Math.round(n.length * 10) / 10])).toEqual([[0, 0.6], [0.6, 0.4]]);
  });
});

describe('channels', () => {
  const channelsOf = (s: Song) => s.tracks.map((_, i) => (events(s, i, 'program')[0] as { channel: number }).channel);
  it('are one for each track, passing by the drums', () => {
    expect(channelsOf(songOf(...Array.from({ length: 15 }, () => ({})), { gm: 'drums' }))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 9]);
  });
  it('are shared by the tracks most alike when there are too few, with their loudness in the notes', () => {
    const s = songOf(...Array.from({ length: 14 }, (_, i) => ({ gm: i + 1 })), { gm: 50, vol: 1 }, { gm: 50, vol: 0.5, notes: [note(64, 0)] });
    expect(channelsOf(s).slice(14)).toEqual([15, 15]);
    expect(new Set(channelsOf(s)).size).toBe(15);
    expect(midiOfSong(s, all(s)).remarks).toEqual([]);
    const { parts } = again(s);
    expect(parts).toHaveLength(16);
    expect([parts[14].notes[0].vel, parts[15].notes[0].vel * parts[15].vol]).toEqual([1, expect.closeTo(0.5, 1)]);
  });
  it('say what sharing one costs', () => {
    const s = songOf(...Array.from({ length: 16 }, (_, i) => ({ gm: i * 8 + 1 }))), { remarks } = midiOfSong(s, all(s));
    expect(remarks).toHaveLength(1);
    expect(remarks[0]).toMatch(/share a channel.*are all played by/);
    const drums = songOf({ gm: 'drums', pan: -1 }, { gm: 'drums', notes: [note(38, 0)] });
    expect(midiOfSong(drums, all(drums)).remarks[0]).toBe('“T0” and “T1” share a channel, as a MIDI file has only one for drums. There they have the same pan.');
  });
  it('hold a key down once: a second note of its pitch takes over', () => {
    const { parts: [p] } = again(songOf({ notes: [note(60, 0, 4), note(60, 1, 1), note(64, 0, 1, 0.5), note(64, 0, 2, 0.2)] }));
    expect(p.notes.map(n => [n.pitch, n.start, n.length])).toEqual([[60, 0, 1], [64, 0, 2], [60, 1, 3]]);
  });
});
