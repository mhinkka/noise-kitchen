// Hearing the drums and the bass of music, with sounds made here.
import { describe, expect, it } from 'vitest';
import { musicCourse } from '../../../src/core/analysis/course';
import { heardIn } from '../../../src/core/analysis/musicHeard';
import { bassPart, drumPart, drumsFound, wayAt } from '../../../src/core/analysis/partsHeard';

const RATE = 22050, BEAT = 0.5, BEATS = 32, LINE = [40, 40, 43, 47, 45, 45, 38, 38];
let seed = 7;
const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741824 - 1; };
type Sound = (add: (at: number, secs: number, f: (t: number) => number) => void) => void;
function made(...parts: Sound[]): Float32Array {
  const x = new Float32Array(BEATS * BEAT * RATE);
  for (const part of parts) part((at, secs, f) => { const a = Math.round(at * RATE); for (let i = 0; i < secs * RATE && a + i < x.length; i++) x[a + i] += f(i / RATE); });
  return x;
}
const beats = Array.from({ length: BEATS }, (_, b) => b), sine = (hz: number, t: number) => Math.sin(2 * Math.PI * hz * t);
/** Kick on one and three, snare on two and four, hi-hat on every half beat. */
const drums: Sound = add => {
  for (const b of beats) {
    if (b % 2) add(b * BEAT, 0.18, t => 0.35 * noise() * Math.exp(-t * 14));
    else add(b * BEAT, 0.25, t => 0.8 * Math.sin(2 * Math.PI * (52 * t + 2.5 * (1 - Math.exp(-t * 45)))) * Math.exp(-t * 14));
    for (const half of [0, 0.5]) { let was = 0; add((b + half) * BEAT, 0.05, t => { const v = noise(), d = v - was; was = v; return 0.08 * d * Math.exp(-t * 90); }); }
  }
};
const bass: Sound = add => { for (const b of beats) { const hz = 440 * 2 ** ((LINE[b % 8] - 69) / 12); add(b * BEAT, 0.45, t => [0.25, 0.12, 0.06].reduce((v, a, h) => v + a * sine(hz * (h + 1), t), 0) * Math.min(1, t * 150) * Math.exp(-t * 2)); } };
const flute: Sound = add => { for (const b of beats) { const hz = 440 * 2 ** ((72 + [0, 4, 7, 5][b % 4] - 69) / 12); add(b * BEAT, 0.42, t => 0.3 * sine(hz, t) * Math.min(1, t * 80, (0.42 - t) * 40)); } };

const listen = (x: Float32Array) => { const heard = heardIn(musicCourse(x, RATE)), beat = heard.ways[0].beat; return { heard, beat, drums: drumPart(drumsFound({ drums: true, channels: [x], rate: RATE }).hits, beat), bass: bassPart(heard.course, beat).notes }; };
const near = (times: number[], want: number[]) => want.filter(w => times.some(t => Math.abs(t - w) < 0.04)).length;

describe('the parts of music', () => {
  const all = listen(made(drums, bass)), notes = (pitch: number) => all.drums.notes.filter(n => n.pitch === pitch).map(n => n.at);
  it('tells kick, snare and hi-hat apart', () => {
    const odd = beats.filter(b => b % 2).map(b => b * BEAT), even = beats.filter(b => b && b % 2 === 0).map(b => b * BEAT);
    expect(all.drums.rows.map(r => [r.row, r.sure])).toEqual([['kick', true], ['snare', true], ['hat', true]]);
    expect(near(notes(36), even)).toBeGreaterThanOrEqual(even.length - 2);
    expect(near(notes(36), odd)).toBe(0);
    expect(near(notes(38), odd)).toBeGreaterThanOrEqual(odd.length - 2);
    expect(near(notes(38), even)).toBe(0);
    expect(notes(42).length).toBeGreaterThan(50);
  });
  it('reads the bass line in its own octave', () => {
    const right = beats.filter(b => all.bass.some(n => n.at <= b * BEAT + 0.25 && n.at + n.secs > b * BEAT + 0.25 && n.pitch === LINE[b % 8])).length;
    expect(right).toBeGreaterThanOrEqual(BEATS * 0.85);
  });
  it('writes neither where there is none, and leaves out a drum that does not come back', () => {
    const alone = listen(made(flute));
    expect(alone.drums.notes).toEqual([]);
    expect(alone.bass).toEqual([]);
    const once = drumPart([{ at: 1, drum: 'snare', vel: 1, by: 3 }, { at: 5.2, drum: 'snare', vel: 1, by: 3 }], all.beat);
    expect(once).toMatchObject({ rows: [{ row: 'snare', sure: false }], notes: [] });
  });
  it('hears no drums in a quiet voice before they begin, but the quiet bass under it', () => {
    const from = 12, later = (part: Sound): Sound => add => part((at, secs, f) => { if (at >= from * BEAT) add(at, secs, f); });
    const voice: Sound = add => { for (const b of beats.filter(b => b < from)) add(b * BEAT, 0.16, t => 0.06 * noise() * Math.exp(-t * 14)); };
    const swells: Sound = add => bass((at, secs, f) => add(at, secs, t => (at < from * BEAT ? 0.15 : 1) * f(t)));
    const song = listen(made(later(drums), voice, swells)), start = from * BEAT - 0.05;
    expect(song.drums.notes.filter(n => n.at < start - BEAT)).toEqual([]);
    expect(song.drums.notes.filter(n => n.pitch === 38 && n.at > start).length).toBeGreaterThan(6);
    expect(beats.slice(1, from).filter(b => song.bass.some(n => n.at <= (b + 0.5) * BEAT && n.at + n.secs > (b + 0.5) * BEAT && n.pitch === LINE[b % 8])).length).toBeGreaterThanOrEqual(8);
  });
  it('hears the kick in a quiet break of drums alone', () => {
    const from = 16, to = 28, loud = (at: number) => at < from * BEAT || at >= to * BEAT;
    const under: Sound = add => bass((at, secs, f) => { if (loud(at)) add(at, secs, t => 1.6 * f(t)); });
    const softer: Sound = add => drums((at, secs, f) => add(at, secs, t => (loud(at) ? 1 : 0.2) * f(t)));
    const kicks = listen(made(softer, under)).drums.notes.filter(n => n.pitch === 36 && n.at > (from - 0.5) * BEAT && n.at < (to - 0.5) * BEAT);
    expect(kicks.map(n => Math.round(n.at / BEAT))).toEqual([16, 18, 20, 22, 24, 26]);
  });
  it('keeps a kick whose figure takes two bars, with one left out now and then', () => {
    const beat = { ...all.beat, at: Array.from({ length: 129 }, (_, i) => i / 2), perBar: 4, first: 0 };
    const hits = Array.from({ length: 16 }, (_, i) => i).filter(i => i % 4 !== 3).map(i => ({ at: i * 4 + 0.25, drum: 'kick' as const, vel: 0.8, by: 3 }));
    expect(drumPart(hits, beat)).toMatchObject({ rows: [{ row: 'kick', sure: true, hits }] });
  });
  it('takes no ringing of drums for a bass before it begins', () => {
    const from = 12, later: Sound = add => bass((at, secs, f) => { if (at >= from * BEAT) add(at, secs, f); });
    const ringing: Sound = add => { for (const b of beats.filter(b => b < from)) { const hz = 440 * 2 ** (([42, 49, 41, 44, 53, 38][b % 6] - 69) / 12); add(b * BEAT, 0.45, t => [0.012, 0.006, 0.006].reduce((v, by, h) => v + by * sine(hz * (h + 1), t), 0) * Math.min(1, t * 150) * Math.exp(-t * 2)); } };
    const { bass: line } = listen(made(later, ringing));
    // Not the very first sound, before which there is nothing to compare it with
    expect(line.filter(n => n.at > 0.5 * BEAT && n.at < (from - 1) * BEAT)).toEqual([]);
    expect(line.length).toBeGreaterThan(12);
  });
  it('writes soft taps of the snare softer than its strokes', () => {
    const taps: Sound = add => { for (const b of beats) if (b % 2 === 0) add((b + 0.5) * BEAT, 0.12, t => 0.13 * noise() * Math.exp(-t * 18)); };
    const snares = listen(made(drums, bass, taps)).drums.notes.filter(n => n.pitch === 38), mean = (soft: boolean) => { const v = snares.filter(n => ((n.at / BEAT) % 1 > 0.3 && (n.at / BEAT) % 1 < 0.7) === soft).map(n => n.vel); expect(v.length).toBeGreaterThan(6); return v.reduce((a, x) => a + x, 0) / v.length; };
    expect(mean(true)).toBeLessThan(0.65 * mean(false));
  });
  it('takes the lower note of a guitar’s fifth for the bass', () => {
    const fifths: Sound = add => { for (const b of beats) for (const [up, by] of [[0, 0.2], [7, 0.24]]) { const hz = 440 * 2 ** ((38 + up - 69) / 12); add(b * BEAT, 0.45, t => by * (sine(hz, t) + 0.4 * sine(2 * hz, t) + 0.2 * sine(3 * hz, t)) * Math.min(1, t * 150)); } };
    const { bass: line } = listen(made(fifths, drums)), of = (pitch: number) => line.filter(n => n.pitch === pitch).reduce((v, n) => v + n.secs, 0);
    expect(of(38)).toBeGreaterThan(4 * of(45));
  });
  it('counts as the clip does', () => {
    const [first] = all.heard.ways, other = { ...first, beat: { ...first.beat, bpm: 60 } }, two = { ...all.heard, ways: [first, other] };
    expect(wayAt(two, 60.5)).toBe(other);
    expect(wayAt(two)).toBe(first);
  });
});
