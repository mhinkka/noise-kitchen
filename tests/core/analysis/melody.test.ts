// Finding the notes of a tune hummed over noise and rumble, and nothing where nobody sings.
import { describe, expect, it } from 'vitest';
import { melodyOf } from '../../../src/core/analysis/melody';
import { breath, hummed, noise, saw, sound, swooped, type Room, type Tune } from './sounds';

const RATE = 16000;
const TUNE: Tune = [[57, 0.45], [57, 0.2], [60, 0.2], [62, 0.6], [60, 0.35], [57, 0.3], [55, 0.45], [64, 0.4], [62, 0.4], [60, 0.25], [59, 0.25], [57, 0.9]];
const pitches = (x: Float32Array) => melodyOf(x, RATE)?.notes.map(n => n.pitch);
const up = (by: number): Tune => TUNE.map(([p, secs]) => [p + by, secs]);

describe('the melody of a recording', () => {
  it('has every note, those struck again too, and neither slides nor vibrato, for low and high voices', () => {
    for (const by of [-12, 0, 12]) expect(pitches(hummed(up(by), {}, RATE)), `${by} semitones up`).toEqual(up(by).map(n => n[0]));
  });
  it('has them where they are sung', () => {
    const { notes } = melodyOf(hummed(TUNE, {}, RATE), RATE)!;
    let at = 0;
    TUNE.forEach(([, secs], i) => { expect(Math.abs(notes[i].at - at), `note ${i + 1}`).toBeLessThan(0.08); expect(Math.abs(notes[i].secs - secs), `length ${i + 1}`).toBeLessThan(0.13); at += secs; });
  });
  it('is found under a rumble louder than the voice, and noise', () => {
    const room: Room = { noise: 0.25, rumble: 0.3 };
    expect(pitches(hummed(TUNE, room, RATE))).toEqual(TUNE.map(n => n[0]));
    expect(pitches(hummed(up(12), { noise: 0.45, rumble: 0.3 }, RATE)), 'a high voice in strong noise').toEqual(up(12).map(n => n[0]));
  });
  it('has no notes for the breath between those that are sung', () => {
    const low = up(-12), sung = (from: number, to: number) => [...hummed(low.slice(from, to), {}, RATE)], ringing = [...breath(0.2, 1480, RATE)], pause = Array<number>(RATE / 20).fill(0);
    const sample = Float32Array.from([...sung(0, 5), ...pause, ...ringing, ...pause, ...sung(5, 9), ...pause, ...ringing, ...pause, ...sung(9, 12)]);
    expect(pitches(sample)).toEqual(low.map(n => n[0]));
  });
  it('is brought to the keyboard when all of it is sung out of tune', () => {
    const m = melodyOf(hummed(TUNE, { off: 0.35 }, RATE), RATE)!;
    expect(m.notes.map(n => n.pitch)).toEqual(TUNE.map(n => n[0]));
    expect(m.tuning).toBeCloseTo(0.35, 1);
  });
  it('has only the notes held or turned at, and no tuning, where a voice swoops', () => {
    const calls: Tune = [[58, 0.12], [69.4, 0.1], [59.2, 0.15], [82.6, 0.12], [70.8, 0.1], [57.5, 0.15]];
    const m = melodyOf(swooped(calls, RATE), RATE)!;
    expect(m.notes).toHaveLength(calls.length);
    m.notes.forEach((n, i) => expect(Math.abs(n.pitch - calls[i][0]), `note ${i + 1}`).toBeLessThanOrEqual(0.6));
    expect(m.tuning).toBeNull();
    expect(m.slides).toBeGreaterThan(0.35);
    expect(melodyOf(hummed(TUNE, {}, RATE), RATE)!.slides).toBeLessThan(0.15);
  });
  it('is not there in noise, drums, chords, one held tone, or silence', () => {
    const hiss = noise();
    const none: Record<string, Float32Array> = {
      noise: sound(2, () => hiss() * 0.5, RATE),
      drums: sound(3, t => { const b = t % 0.5; return Math.floor(t * 2) % 2 ? hiss() * Math.exp(-b * 20) * 0.6 : Math.sin(2 * Math.PI * (50 * b + 8 * (1 - Math.exp(-b * 30)))) * Math.exp(-b * 9); }, RATE),
      chords: sound(3, t => [[60, 64, 67], [57, 60, 64], [65, 69, 72]][Math.floor(t) % 3].reduce((v, p) => v + saw(440 * 2 ** ((p - 69) / 12), 0.15)(t), 0), RATE),
      tone: sound(2, saw(220), RATE), silence: new Float32Array(RATE), nothing: new Float32Array(0),
    };
    for (const [name, x] of Object.entries(none)) expect(melodyOf(x, RATE), name).toBeNull();
  });
});
