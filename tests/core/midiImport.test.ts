// Making a song of a MIDI file.
import { describe, expect, it } from 'vitest';
import { nearestGm } from '../../src/core/generalMidi';
import { readMidiFile } from '../../src/core/midiFile';
import { addParts, clipsOf, headroom, MAX_MIDI_NOTES, midiSong, nameOfFile, songOfParts, voicesAtOnce, type MidiPart } from '../../src/core/midiImport';
import { sanitizeSong, songFromPatch, type Note } from '../../src/core/song';
import { voicePatch } from '../fixtures';
import { bend, control, meter, midi, off, on, program, tempo, title, track } from '../midiBytes';

const result = (...tracks: number[][]) => {
  const f = readMidiFile(midi(...tracks));
  if ('error' in f) throw new Error(f.error);
  return midiSong(f);
};
const song = (...tracks: number[][]) => {
  const m = result(...tracks);
  if ('error' in m) throw new Error(m.error);
  return m;
};
/** The notes of a part as pitch, start and length. */
const short = (p: MidiPart) => p.notes.map(n => [n.pitch, n.start, n.length]);
const note = (start: number, length = 1, vel = 1): Note => ({ pitch: 60, start, length, vel });

describe('midiSong', () => {
  it('makes a part of every track, channel and program with notes, named after the track or else the sound', () => {
    const m = song(
      track([0, title('Title')], [0, tempo(96)], [0, meter(3, 4)]),
      track([0, title('Melody')], [0, program(0, 40)], [0, on(0, 60)], [96, off(0, 60)]),
      track([0, title('Both hands')], [0, on(1, 48)], [0, on(9, 36)], [96, off(1, 48)], [96, off(9, 36)], [96, program(1, 18)], [96, on(1, 50)], [192, off(1, 50)]),
    );
    expect(m).toMatchObject({ bpm: 96, beatsPerBar: 3, remarks: [] });
    expect(m.parts.map(p => [p.name, p.gm, p.notes.length])).toEqual([['Melody', 41, 1], ['Acoustic Grand Piano', 1, 1], ['Rock Organ', 19, 1], ['Drum kit', 'drums', 1]]);
  });

  it('uses a program set at the same moment on another track', () => {
    expect(song(track([0, on(0, 60)], [96, off(0, 60)]), track([0, program(0, 73)])).parts[0].gm).toBe(74);
  });

  it('places notes in beats, and ends the first of two of the same pitch first', () => {
    expect(short(song(track([48, on(0, 60)], [96, on(0, 60)], [144, off(0, 60)], [288, off(0, 60)])).parts[0])).toEqual([[60, 0.5, 1], [60, 1, 2]]);
  });

  it('lengthens notes the pedal holds, until it lifts or the key is struck again', () => {
    expect(short(song(track([0, control(0, 64, 127)], [0, on(0, 60)], [10, off(0, 60)], [24, on(0, 64)], [30, off(0, 64)], [96, on(0, 60)], [100, off(0, 60)], [192, control(0, 64, 0)])).parts[0]))
      .toEqual([[60, 0, 1], [64, 0.25, 1.75], [60, 1, 1]]);
  });

  it('ends notes that never end with the track', () => {
    expect(short(song(track([0, on(0, 60)], [192, program(0, 1)])).parts[0])).toEqual([[60, 0, 2]]);
  });

  it('takes volume, expression and pan from where a part starts', () => {
    const [p] = song(track([0, control(0, 7, 50)], [0, control(0, 10, 127)], [0, on(0, 60, 127)], [96, off(0, 60)])).parts;
    expect(p).toMatchObject({ vol: 0.25, pan: 1, notes: [{ vel: 1 }] });
    const fadesIn = song(track([0, control(0, 11, 0)], [0, on(0, 60)], [96, off(0, 60)], [96, control(0, 11, 127)], [96, on(0, 62)], [192, off(0, 62)]));
    expect(fadesIn.parts[0].vol).toBe(1);
    expect(fadesIn.parts[0].lanes?.vol?.[0]).toEqual([0, 0]);
    expect(fadesIn.remarks).toEqual([]);
  });

  it('keeps the tempo changes and bars of any length, and says what it leaves out', () => {
    const m = song(track([0, tempo(200)], [0, meter(7, 8)], [10, tempo(100)], [900, tempo(60)], [901, meter(4, 4)]),
      track([0, on(0, 60)], [5, [0xe0, 0, 80]], [1000, off(0, 60)]));
    expect([m.bpm, m.beatsPerBar, m.tempos?.map(t => t.bpm)]).toEqual([200, 3.5, [100, 60]]);
    expect(m.tempos![1].beat).toBeCloseTo(900 / 96, 5);
    expect([m.remarks, m.meters]).toEqual([[], [{ beat: expect.closeTo(901 / 96, 5), beatsPerBar: 4 }]]);
    // Without a tempo at its start, a file goes at 120 until the first one
    expect(song(track([0, on(0, 60)], [96, tempo(90)], [96, off(0, 60)]))).toMatchObject({ bpm: 120, tempos: [{ beat: 1, bpm: 90 }] });
  });

  it('bends the notes as far as the file says a wheel turned all the way does', () => {
    const wheel = (...range: [number, number[]][]) => song(track(...range, [0, on(0, 60)], [96, bend(0, 0.5)], [192, bend(0, 0)], [288, off(0, 60)])).parts[0].lanes;
    expect(wheel()).toEqual({ bend: [[1, 1], [2, 0]] });
    expect(wheel([0, control(0, 101, 0)], [0, control(0, 100, 0)], [0, control(0, 6, 12)])).toEqual({ bend: [[1, 6], [2, 0]] });
    // The same controllers after another setting was chosen mean something else
    expect(wheel([0, control(0, 101, 0)], [0, control(0, 100, 1)], [0, control(0, 6, 12)])).toEqual({ bend: [[1, 1], [2, 0]] });
  });

  it('makes lanes of volume, pan and modulation that move, and counts the volume from the loudest', () => {
    const { parts: [p] } = song(track([0, control(0, 7, 50)], [0, on(0, 60)], [48, control(0, 1, 127)], [96, control(0, 7, 100)], [96, control(0, 10, 127)], [192, off(0, 60)], [300, control(0, 7, 127)]));
    expect([p.vol, p.pan]).toEqual([1, 0]);
    expect(p.lanes).toEqual({ mod: [[0.5, 1]], vol: [[0, 0.25], [1, 1]], pan: [[1, 1]] });
  });

  it('gives each clip the part of the lanes that lies over it', () => {
    const [a, b] = clipsOf([note(0), note(20)], { beatsPerBar: 4 }, { bend: [[1, 2], [21, 0]] });
    expect([a.lanes, b.lanes]).toEqual([{ bend: [[1, 2]] }, { bend: [[0, 2], [1, 0]] }]);
  });

  it('counts 6/8 as three beats', () => {
    expect(song(track([0, meter(6, 8)], [0, on(0, 60)], [96, off(0, 60)]))).toMatchObject({ beatsPerBar: 3, remarks: [] });
  });

  it('refuses a file without notes, or with too many', () => {
    expect(result(track([0, title('x')]))).toEqual({ error: expect.stringMatching(/no notes/) });
    const many = Array.from({ length: MAX_MIDI_NOTES + 1 }, (_, i): [number, number[]] => [i, on(0, i % 128)]);
    expect(result(track(...many))).toEqual({ error: expect.stringMatching(/50,001 notes/) });
  });
});

describe('clipsOf', () => {
  it('starts a new clip after two whole bars of rest, on whole bars', () => {
    const clips = clipsOf([note(1), note(5, 4), note(21), note(28)], { beatsPerBar: 4 });
    expect(clips.map(c => [c.start, c.length, c.notes.map(n => n.start)])).toEqual([[0, 12, [1, 5]], [20, 12, [1, 8]]]);
  });
});

describe('songs of parts', () => {
  const part = (vol: number, ...notes: Note[]): MidiPart => ({ name: 'P', gm: 1, notes, vol, pan: 0 });

  it('turns tracks down together, as far as their loudest moment needs', () => {
    expect(headroom([part(1, note(0))])).toBe(1);
    expect(headroom([part(1, note(0), note(1), note(2))])).toBe(1); // one after another
    expect(headroom([part(1, ...Array.from({ length: 16 }, () => note(0)))])).toBeCloseTo(1 / (0.7 * 4));
  });

  it('counts the voices that sound at once, eight to an instrument at most', () => {
    const chord = (n: number) => part(1, ...Array.from({ length: n }, () => note(0)), note(1));
    expect(voicesAtOnce([chord(3), chord(20), part(1, note(1))])).toBe(11);
    expect(voicesAtOnce([{ ...chord(3), gm: 'drums' }])).toBe(0);
  });

  it('makes a song that reads back as it is, and adds tracks to another', () => {
    const m = song(track([0, on(0, 60)], [96, off(0, 60)]), track([0, on(9, 36)], [96, off(9, 36)]));
    const played = m.parts.map(p => ({ part: p, instrument: voicePatch() }));
    const s = songOfParts(m, 'Mine', played);
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(s.tracks.map(t => t.name)).toEqual(['Acoustic Grand Piano', 'Drum kit']);
    const base = songFromPatch(voicePatch()), more = addParts(base, played);
    expect([more.tracks.length, more.tracks[0] === base.tracks[0], more.bpm]).toEqual([3, true, base.bpm]);
    expect(new Set(more.tracks.map(t => t.color)).size).toBe(3);
  });

  it('names a song after its file', () => {
    expect(nameOfFile('My_old_song.MID')).toBe('My old song');
  });
});

describe('nearestGm', () => {
  it('takes the program itself, then the nearest of its family, then something like it', () => {
    const have = [1, 6, 15, 26, 41, 43, 62, 74, 99, 118, 'drums'] as const;
    expect(([1, 4, 42, 66, 108, 114, 125, 'drums'] as const).map(g => nearestGm(g, have))).toEqual([1, 6, 41, 62, 26, 15, 99, 'drums']);
    expect(nearestGm('drums', [1])).toBeUndefined();
  });
});
