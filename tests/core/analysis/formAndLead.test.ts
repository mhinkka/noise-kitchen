// Hearing the lead, the rhythm of the chords and the form of music, with sounds made here.
import { describe, expect, it } from 'vitest';
import { musicCourse } from '../../../src/core/analysis/course';
import { formOf } from '../../../src/core/analysis/formHeard';
import { leadOf } from '../../../src/core/analysis/leadHeard';
import type { WayHeard } from '../../../src/core/analysis/musicHeard';
import { heardIn } from '../../../src/core/analysis/musicHeard';
import { chordRhythm } from '../../../src/core/analysis/rhythmHeard';

const RATE = 11025, BEAT = 0.5, hz = (p: number) => 440 * 2 ** ((p - 69) / 12);
/** Notes played by a plain tone with some harmonics. at, long: in beats. */
interface Played { at: number; long: number; pitch: number; loud: number }
function sound(notes: readonly Played[], beats: number): Float32Array {
  const x = new Float32Array(beats * BEAT * RATE);
  for (const n of notes) {
    const from = Math.round(n.at * BEAT * RATE), to = Math.min(x.length, from + n.long * BEAT * RATE);
    for (let i = from; i < to; i++) { const t = (i - from) / RATE; for (let h = 1; h < 4; h++) x[i] += (n.loud / h ** 1.5) * Math.sin(2 * Math.PI * hz(n.pitch) * h * t) * Math.min(1, t * 100, (to - i) / 200) * Math.exp(-t * 1.5); }
  }
  return x;
}
const BEATS = 48, beat = { bpm: 120, at: Array.from({ length: BEATS }, (_, i) => i * BEAT), perBar: 4, first: 0, drift: 0, score: 1 };
const way: WayHeard = { beat, harmony: { chords: [{ root: 0, kind: 'maj', at: 0, beat: 0, sure: 1 }], keys: [], sure: true } };
const course = (notes: readonly Played[]) => musicCourse(sound(notes, BEATS), RATE);
const bars = Array.from({ length: BEATS / 4 }, (_, b) => b * 4), each = (f: (bar: number) => Played[]) => bars.flatMap(f);
const chord = (loud: number, ...places: number[]) => each(b => places.flatMap((p, i) => [60, 64, 67].map(pitch => ({ at: b + p, long: (places[i + 1] ?? 4) - p, pitch, loud }))));
const TUNE = [76, 79, 84, 81], tune = (loud: number) => each(b => TUNE.map((pitch, i) => ({ at: b + i, long: 1, pitch, loud })));

describe('what a rebuilt song needs besides its drums and bass', () => {
  it('writes the lead where it stands out, and none where it is one of many', () => {
    const lead = leadOf(course([...tune(0.4), ...chord(0.03, 0)]), beat), right = beat.at.filter((t, i) => lead.some(n => n.at <= t + 0.2 && n.at + n.secs > t + 0.2 && n.pitch === TUNE[i % 4]));
    expect(right.length).toBeGreaterThan(BEATS * 0.85);
    expect(leadOf(course([...tune(0.12), ...chord(0.2, 0, 1, 2, 3)]), beat)).toEqual([]);
  });
  it('hears where in the bar the chords are struck, and nothing where they are held or struck evenly', () => {
    expect(chordRhythm(course(chord(0.2, 0, 1.5, 3)), way)).toEqual([0, 1.5, 3]);
    expect(chordRhythm(course([60, 64, 67].map(pitch => ({ at: 0, long: BEATS, pitch, loud: 0.2 }))), way).length).toBeLessThanOrEqual(1);
  });
  it('writes no chord where nothing but drums sounds', () => {
    const from = 16, thud = (at: number): Played => ({ at, long: 0.5, pitch: 24, loud: 0.5 }), late = chord(0.2, 0, 2).filter(n => n.at >= from), { chords } = heardIn(course([...late, ...beat.at.map((_, i) => thud(i))])).ways[0].harmony;
    const sounds = (secs: number) => chords.filter(c => c.at <= secs).at(-1)?.kind;
    expect(sounds(from * BEAT - 3)).toBe('none');
    expect(sounds(from * BEAT + 3)).toBe('maj');
  });
  it('tells the parts of a song apart, and that one comes back', () => {
    const low = (from: number, to: number) => Array.from({ length: to - from }, (_, i): Played => ({ at: from + i, long: 1, pitch: 40, loud: 0.5 }));
    expect(formOf(course([...chord(0.05, 0, 2), ...low(16, 32)]), beat)).toEqual([{ beat: 0, like: 0 }, { beat: 16, like: 1 }, { beat: 32, like: 0 }]);
    expect(formOf(course(chord(0.1, 0, 2)), beat)).toEqual([]);
  });
});
