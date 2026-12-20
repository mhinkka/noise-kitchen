// Reading MIDI files, whole and broken.
import { describe, expect, it } from 'vitest';
import { MAX_MIDI_BYTES, readMidiFile, type MidiFile } from '../../src/core/midiFile';
import { chunk, header, meta, midi, off, on, program, tempo, title, track } from '../midiBytes';

const read = (b: Uint8Array | number[]) => {
  const f = readMidiFile(Uint8Array.from(b));
  if ('error' in f) throw new Error(f.error);
  return f;
};
const error = (b: number[] | Uint8Array) => (readMidiFile(Uint8Array.from(b)) as { error?: string }).error;
const kinds = (f: MidiFile) => f.tracks.map(t => t.events.map(e => `${e.tick} ${e.kind}`));

describe('readMidiFile', () => {
  it('reads names, notes and settings at their ticks', () => {
    const f = read(midi(track([0, title('Song')], [0, tempo(90)]), track([0, title('Lead')], [0, program(2, 40)], [0, on(2, 60, 90)], [300, off(2, 60)])));
    expect(f).toMatchObject({ ticksPerBeat: 96, damaged: false, tracks: [{ name: 'Song' }, { name: 'Lead', end: 300 }] });
    expect(kinds(f)[0]).toEqual(['0 tempo']);
    expect(f.tracks[1].events).toEqual([
      { tick: 0, kind: 'program', channel: 2, program: 40 }, { tick: 0, kind: 'on', channel: 2, pitch: 60, vel: 90 }, { tick: 300, kind: 'off', channel: 2, pitch: 60 },
    ]);
  });

  it('reads messages that leave their first byte out, and a note on without velocity as its end', () => {
    expect(kinds(read(midi(track([0, on(0, 60)], [10, [62, 80]], [20, [60, 0]]))))).toEqual([['0 on', '10 on', '20 off']]);
  });

  it('skips messages and chunks it does not know', () => {
    const t = track([0, [0xf0, 3, 1, 2, 0xf7]], [0, meta(0x7f, 1, 2, 3)], [0, [0xa0, 60, 5]], [0, [0xd0, 5]], [5, on(0, 60)]);
    expect(kinds(read([...header(1, 1, 96), ...chunk('XFIH', [1, 2, 3]), ...t]))).toEqual([['5 on']]);
  });

  it('keeps the channels of further ports apart', () => {
    expect(read(midi(track([0, meta(0x21, 1)], [0, on(0, 60)]))).tracks[0].events[0]).toMatchObject({ channel: 16 });
  });

  it('reads names in UTF-8 and in Latin-1', () => {
    const name = (...bytes: number[]) => read(midi(track([0, meta(3, ...bytes)]))).tracks[0].name;
    expect(name(0x46, 0x6c, 0xc3, 0xb6, 0x74, 0x65)).toBe('Flöte');
    expect(name(0x46, 0x6c, 0xf6, 0x74, 0x65)).toBe('Flöte');
  });

  it('counts a file timed in seconds as if at 120 beats a minute, whatever tempo it names', () => {
    const f = read([...header(1, 1, 0xe728), ...track([0, tempo(60)], [500, on(0, 60)])]); // 25 frames a second, 40 ticks a frame
    expect(f.ticksPerBeat).toBe(500);
    expect(kinds(f)).toEqual([['500 on']]);
  });

  it('opens a file wrapped in RIFF', () => {
    const riff = [...chunk('RIFF', []), ...chunk('RMID', []).slice(0, 4), ...chunk('data', [])];
    expect(read([...riff, ...midi(track([0, on(0, 60)]))]).tracks).toHaveLength(1);
  });

  it('keeps what it can of a file that is cut short, has a wrong length, or goes wrong half-way', () => {
    const whole = [...midi(track([0, on(0, 60)], [96, off(0, 60)], [96, on(0, 62)], [192, off(0, 62)]))];
    for (let n = whole.length - 1; n > 30; n--) {
      const f = read(whole.slice(0, n));
      expect(f.damaged).toBe(true);
      expect(f.tracks[0].events.length).toBeLessThanOrEqual(4);
    }
    const long = [...whole];
    long[21] = 200; // the track says it is longer than the file
    expect(read(long)).toMatchObject({ damaged: false, tracks: [{ events: { length: 4 } }] });
    const bad = read(midi(track([0, on(0, 60)], [5, [0x90, 200, 1]], [9, on(0, 64)])));
    expect([bad.damaged, kinds(bad)]).toEqual([true, [['0 on']]]);
  });

  it('never throws, whatever the bytes', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const whole = [...midi(track([0, title('x')], [0, on(0, 60)], [96, off(0, 60)]))];
    for (let i = 0; i < 2000; i++) {
      const b = [...whole];
      for (let k = 0; k < 3; k++) b[Math.floor(random() * b.length)] = Math.floor(random() * 256);
      expect(() => readMidiFile(Uint8Array.from(b))).not.toThrow();
    }
  });

  it('says why it cannot read a file', () => {
    expect(error([])).toMatch(/empty/);
    expect(error([1, 2, 3, 4, 5])).toMatch(/not a MIDI file/);
    expect(error(header(2, 1, 96))).toMatch(/several separate pieces/);
    expect(error(header(1, 1, 96).slice(0, 9))).toMatch(/cut short/);
    expect(error(header(1, 1, 0))).toMatch(/how long a beat/);
    expect(error(new Uint8Array(MAX_MIDI_BYTES + 1))).toMatch(/too large/);
  });
});
