// One drawn wave of a wavetable, a frame: either points joined by straight lines, or the strengths of its overtones. Here is how it is checked,
// turned from one into the other, and into the overtones that are played. Pure rules; waveEdits.ts changes frames. See decision 143.
import { clamp } from './params';
import { lineValue, type TakePoint } from './takeLines';
import { pointsKept } from './thinLine';
import { noPartials, waveOf, type Partials } from './wavetableBands';

/** A place in a drawn wave: how far through the round, from 0 to 1, and how high, from -1 to 1. */
export type WavePoint = TakePoint;

/**
 * A frame. points: in order, joined by straight lines; two at one place make a jump, as there is from the last to the first. tones: the strength of
 * each overtone from the first, 0 to 1; phases: where in its own round each begins, 0 to 1, left out where all are 0, which is a sine.
 */
export type Frame = { points: readonly WavePoint[] } | { tones: readonly number[]; phases?: readonly number[] };

/** The most points and overtones a frame keeps, and the most frames that a drawn table has. */
export const MAX_WAVE_POINTS = 256, MAX_TONES = 256, MAX_FRAMES = 16;

const TAU = Math.PI * 2;
const num = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && Number.isFinite(x) ? clamp(x, lo, hi) : null);
const round = (x: number, by: number) => Math.round(x * by) / by + 0;
/** Tells where in its round an overtone begins: 1 is the same as 0. */
export const tidyPhase = (turns: number) => round(turns - Math.floor(turns), 1000) % 1;
export const tidyStrength = (a: number) => round(clamp(a, 0, 1), 1e5);

/** A frame of overtones, without what is not needed: weak ones at the end, and phases that are all 0. */
export function toneFrame(tones: readonly number[], phases?: readonly number[]): Frame {
  let n = Math.min(MAX_TONES, tones.length);
  while (n > 1 && tones[n - 1] < 5e-5) n--;
  const strengths = Array.from({ length: n }, (_, i) => tidyStrength(tones[i])), turns = strengths.map((a, i) => (a ? tidyPhase(phases?.[i] ?? 0) : 0));
  return turns.some(Boolean) ? { tones: strengths, phases: turns } : { tones: strengths };
}

/** What is read back from storage, a file or a link as a frame, checked; null if it is none. */
export function sanitizeFrame(x: unknown): Frame | null {
  const { points, tones, phases } = (x ?? {}) as Record<string, unknown>;
  if (Array.isArray(points)) {
    const all = points.slice(0, MAX_WAVE_POINTS).flatMap((p): WavePoint[] => {
      const at = num(p?.[0], 0, 1), v = num(p?.[1], -1, 1);
      return at === null || v === null ? [] : [[at, v]];
    });
    return all.length ? { points: all.sort((a, b) => a[0] - b[0]) } : null;
  }
  if (!Array.isArray(tones) || !tones.length) return null;
  return toneFrame(tones.map(a => num(a, 0, 1) ?? 0), Array.isArray(phases) ? phases.map(p => num(p, 0, 1) ?? 0) : undefined);
}

/** The overtones of straight lines, exactly: each slope and each jump adds its own to all of them. */
function partialsOfLines(points: readonly WavePoint[]): Partials {
  const out = noPartials(), first = points[0], last = points[points.length - 1];
  // Outside its points a wave keeps the height of its ends, and from the end of the round it jumps to the start
  const line: WavePoint[] = [[0, first[1]], ...points, [1, last[1]], [1, first[1]]];
  for (let k = 1; k < out.cos.length; k++) {
    const w = TAU * k;
    let re = 0, im = 0, [x0, v0] = line[0], c0 = 1, s0 = 0;
    for (let i = 1; i < line.length; i++) {
      const [x1, v1] = line[i], c1 = x1 === x0 ? c0 : Math.cos(w * x1), s1 = x1 === x0 ? s0 : Math.sin(w * x1);
      if (x1 === x0) { const j = (v1 - v0) / w; re -= j * s0; im -= j * c0; } else {
        const m = (v1 - v0) / (x1 - x0) / (w * w);
        re += m * (c1 - c0); im -= m * (s1 - s0);
      }
      x0 = x1; v0 = v1; c0 = c1; s0 = s1;
    }
    out.cos[k] = 2 * re; out.sin[k] = -2 * im;
  }
  return out;
}

const partials = new WeakMap<Frame, Partials>();

/** The overtones a frame is played with. */
export function framePartials(f: Frame): Partials {
  let p = partials.get(f);
  if (!p) {
    if ('points' in f) p = partialsOfLines(f.points); else {
      p = noPartials();
      f.tones.forEach((a, i) => { const turn = TAU * (f.phases?.[i] ?? 0); p!.cos[i + 1] = a * Math.sin(turn); p!.sin[i + 1] = a * Math.cos(turn); });
    }
    partials.set(f, p);
  }
  return p;
}

/** A frame with these overtones, whose strengths are kept as they are unless one is above 1. */
export function frameOfPartials(p: Partials): Frame {
  const n = Math.min(MAX_TONES, p.cos.length - 1), strengths = Array.from({ length: n }, (_, i) => Math.hypot(p.cos[i + 1], p.sin[i + 1])), most = Math.max(1, ...strengths);
  return toneFrame(strengths.map(a => a / most), strengths.map((_, i) => Math.atan2(p.cos[i + 1], p.sin[i + 1]) / TAU));
}

/** A frame as overtones. */
export const asTones = (f: Frame) => ('tones' in f ? f : frameOfPartials(framePartials(f)) as Extract<Frame, { tones: unknown }>);

/** How finely a wave is written out to be drawn on, and how far a point may be from the line without it, in heights of 1. */
const DRAWN = 1024, NEAR = 0.003;

/** The points of a line that matter, no more than a frame keeps. */
export function thinnedWave(points: readonly WavePoint[]): readonly WavePoint[] {
  for (let near = NEAR; ; near *= 1.6) {
    const keep = pointsKept(points, near);
    if (keep.length <= MAX_WAVE_POINTS) return keep.length === points.length ? points : keep.map(i => points[i]);
  }
}

const shapes = new WeakMap<Frame, readonly WavePoint[]>();

/** The shape of a frame as points, no higher than 1. */
export function shapeOf(f: Frame): readonly WavePoint[] {
  if ('points' in f) return f.points;
  let s = shapes.get(f);
  if (!s) {
    const wave = waveOf(framePartials(f), DRAWN), peak = Math.max(1, wave.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
    s = thinnedWave(Array.from({ length: DRAWN + 1 }, (_, i): WavePoint => [round(i / DRAWN, 1e5), round(wave[i % DRAWN] / peak, 1e4)]));
    shapes.set(f, s);
  }
  return s;
}

/** How high a shape is at a place in the round. */
export const heightAt = (points: readonly WavePoint[], x: number) => lineValue(points, x);
