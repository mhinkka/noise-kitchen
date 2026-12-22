import { describe, expect, it } from 'vitest';
import { lineAt } from '../../../src/core/automation';
import { MASTER_PARAM, sanitizeSong, type Song } from '../../../src/core/song';
import type { TrackerModule } from '../../../src/core/tracker/module';
import { readTracker } from '../../../src/core/tracker/readTracker';
import { songOfTracker, trackerSong, type TrackerSong } from '../../../src/core/tracker/trackerSong';
import { xmBytes, XM_WAVE, type TestXm, type XmInstrument } from '../../trackerBytes';

const made = (m: TestXm) => trackerSong(readTracker(xmBytes(m), 'x.xm') as TrackerModule, 1) as TrackerSong;
const songOf = (t: TrackerSong): Song => songOfTracker(t, 'Test', t.parts, new Map(t.parts.flatMap(p => p.samples.map(s => [s, `sample-${s}`]))));
const multi = (s: Song, track: number) => s.tracks[track].instrument.modules.find(m => m.type === 'multi')!;
const PIANO: XmInstrument = {
  name: 'Piano', samples: [XM_WAVE, { ...XM_WAVE, name: 'High', both: true, fine: 64 }], keys: Object.fromEntries(Array.from({ length: 48 }, (_, i) => [60 + i, 1])),
  vol: { points: [[0, 64], [10, 32], [30, 0]], hold: 1 }, pan: { points: [[0, 0], [50, 64]] }, fade: 1024,
};

describe('a song of an XM file', () => {
  it('plays an instrument of several samples and its envelopes with one MULTI', () => {
    const t = made({ instruments: [PIANO], patterns: [{ 0: { 0: [48, 1] }, 4: { 0: ['off', 0] }, 16: { 0: [72, 1] }, 17: { 0: ['off', 0] }, 32: { 0: [74, 1] }, 33: { 0: ['off', 0] } }] }), s = songOf(t);
    expect(t.parts).toMatchObject([{ name: 'Piano', samples: [0, 1], sample: 1, rings: true }]);
    expect(multi(s, 0).multi).toEqual({
      zones: [{ sample: 'sample-0', low: 0, high: 59, root: 60, cents: 0, gain: 1, pan: 0, loop: { from: 0, to: 64, kind: 'forward' } },
        { sample: 'sample-1', low: 60, high: 127, root: 60, cents: 50, gain: 1, pan: 0, loop: { from: 0, to: 64, kind: 'both' } }],
      vol: { points: [[0, 1], [0.2, 0.5], [0.6, 0]], hold: 1 }, pan: { points: [[0, -1], [1, 1]] },
    });
    expect(multi(s, 0).params.rel).toBeCloseTo(32 * 0.02);
    expect(s.tracks[0].clips[0].notes[0]).toMatchObject({ pitch: 48, start: 0, length: 1 });
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('has notes that are cut off on a track of their own, without the fade', () => {
    const t = made({ instruments: [PIANO, { samples: [XM_WAVE] }], patterns: [{ 0: { 0: [48, 1] }, 4: { 0: ['off', 0] }, 16: { 0: [50, 1] }, 20: { 0: [50, 2] } }] }), s = songOf(t);
    expect(t.parts.map(p => [p.name, p.rings, p.notes.length])).toEqual([['Piano', false, 1], ['Piano 2', true, 1], ['Wave', false, 1]]);
    expect(multi(s, 0).params.rel).toBe(0.005);
  });

  it('keeps a chord of notes with envelopes on one track', () => {
    const t = made({ channels: 3, instruments: [PIANO], patterns: [{ 0: { 0: [48, 1], 1: [52, 1], 2: [55, 1] }, 8: { 0: ['off', 0], 1: ['off', 0], 2: ['off', 0] } }] });
    expect(t.parts).toMatchObject([{ voices: 3, rings: true }]);
  });

  it('turns the volume of everything into that of the tracks, or a line for the master volume', () => {
    const still = made({ patterns: [{ 0: { 0: [60, 1, 0, 0x10, 32] } }] }), loud = made({ patterns: [{ 0: { 0: [60, 1] } }] });
    expect(songOf(still).auto).toBeUndefined();
    expect(songOf(still).tracks[0].vol).toBeCloseTo(songOf(loud).tracks[0].vol / 2, 2);
    const line = songOf(made({ patterns: [{ 0: { 0: [60, 1] }, 16: { 1: [0, 0, 0, 0x10, 32] }, 32: { 1: [0, 0, 0, 0x11, 0x20] } }] })).auto!.vol!, vol = (beat: number) => lineAt(line, MASTER_PARAM, beat);
    expect([vol(0), vol(3.9), vol(4), vol(7.9)]).toEqual([1, 1, 0.5, 0.5]);
    expect(vol(9)).toBeCloseTo(42 / 64, 2);
  });

  it('says what is left out', () => {
    expect(made({ instruments: [PIANO], patterns: [{ 0: { 0: [60, 1, 0, 0x15, 5] } }] }).remarks).toEqual(['Once it jumps to another place in an envelope, which is left out.']);
    expect(made({ instruments: [PIANO], patterns: [{ 0: { 0: [60, 1] }, 32: { 0: [0, 0, 0, 0xf, 0x60] } }] }).remarks[0]).toContain('envelopes keep the pace');
  });

  it('tells the texts of its instruments and samples, each once', () => {
    const { about } = made({ title: 'Night', instruments: [{ name: 'by somebody', samples: [XM_WAVE] }, { name: 'Wave' }], patterns: [{ 0: { 0: [60, 1] } }] });
    expect(about).toContain('**Title:** Night');
    expect(about!.match(/- /g)).toHaveLength(2);
  });
});
