// Sounds whose frequencies are known, for the tests of what measures sound.

/** Samples in a second, where a test does not say otherwise. */
export const RATE = 48000;
/** secs seconds of a function of the time. */
export const sound = (secs: number, f: (t: number, i: number) => number, rate = RATE) => Float32Array.from({ length: Math.round(secs * rate) }, (_, i) => f(i / rate, i));
/** A sine, and a saw of up to 39 partials. */
export const sine = (hz: number, amp = 0.5) => (t: number) => amp * Math.sin(2 * Math.PI * hz * t);
export const saw = (hz: number, amp = 0.5) => (t: number) => { let v = 0; for (let n = 1; n * hz < 16000 && n < 40; n++) v += Math.sin(2 * Math.PI * hz * n * t) / n; return v * amp; };
/** Noise that is the same at every run. */
export const noise = () => { let s = 1; return () => { s = (s * 16807) % 2147483647; return s / 1073741823.5 - 1; }; };

/** A tune: MIDI notes with their lengths in seconds. */
export type Tune = readonly (readonly [pitch: number, secs: number])[];
/** What a tune is hummed over: noise and a low rumble, as gains beside a voice that peaks near 0.4; off: how far from the keyboard it is sung, in semitones. */
export interface Room { noise?: number; rumble?: number; off?: number; seed?: number }

/** A voice that swoops through some pitches, holding each for so many seconds and sliding to the next in 0.12 s, as people call and cats mew. */
export function swooped(held: Tune, rate = 24000): Float32Array {
  const SLIDE = 0.12, course = held.flatMap(([pitch, secs], i) => [...Array<number>(Math.round(secs * rate)).fill(pitch),
    ...(i + 1 < held.length ? Array.from({ length: Math.round(SLIDE * rate) }, (_, k) => pitch + ((held[i + 1][0] - pitch) * k) / (SLIDE * rate)) : [])]);
  let round = 0;
  return Float32Array.from(course, p => { round += (440 * 2 ** ((p - 69) / 12)) / rate; return [0.5, 0.3, 0.15].reduce((v, a, k) => v + a * Math.sin(2 * Math.PI * (k + 1) * round), 0) * 0.4; });
}

/** Breath through the mouth, as after a k or a t: noise that rings at a frequency, for so many seconds. */
export function breath(secs: number, hz: number, rate = 24000): Float32Array {
  const hiss = noise(), near = 0.94, turn = 2 * near * Math.cos((2 * Math.PI * hz) / rate);
  let a = 0, b = 0;
  return sound(secs, t => { const v = hiss() + turn * a - near * near * b; b = a; a = v; return 0.02 * v * Math.sin((Math.PI * t) / secs); }, rate);
}

/** A tune hummed by a voice with overtones, that slides from note to note, has vibrato and drifts, as people do. */
export function hummed(tune: Tune, { noise: hiss = 0, rumble = 0, off = 0, seed = 1 }: Room = {}, rate = 24000): Float32Array {
  const out: number[] = [];
  let s = seed, round = 0, now = tune[0][0] - 1, low = 0;
  const next = () => { s = (s * 16807) % 2147483647; return s / 1073741823.5 - 1; };
  for (const [pitch, secs] of tune) {
    for (let i = 0; i < secs * rate; i++) {
      const t = i / rate, all = out.length / rate;
      now += (pitch - now) * (42 / rate);
      const sung = now + off + 0.25 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t * 4) + 0.15 * Math.sin(all * 1.7);
      round += (440 * 2 ** ((sung - 69) / 12)) / rate;
      const loud = Math.min(1, t / 0.03, (secs - t) / 0.05) * (0.6 + 0.4 * Math.exp(-2 * t));
      const voice = [0.5, 0.6, 0.35, 0.2, 0.12, 0.06].reduce((v, a, k) => v + a * Math.sin(2 * Math.PI * (k + 1) * round), 0);
      low += (next() - low) * 0.3;
      out.push(0.3 * loud * voice + hiss * low + rumble * Math.sin(2 * Math.PI * 37 * all));
    }
  }
  return Float32Array.from(out);
}
