// ROOM: where its echoes come, how long its tail lasts, and that it stays calm whatever the knobs do.
import { describe, expect, it } from 'vitest';
import { RoomDsp } from '../../src/audio/roomDsp';

const SR = 48000, BLOCK = 128;

/** What a click of 1 V in the left channel, or both, makes of the room. */
function click(settings: Partial<RoomDsp['p']>, secs: number, both = false, cv?: number) {
  const d = new RoomDsp(SR), l: number[] = [], r: number[] = [];
  Object.assign(d.p, { lowcut: 20, ...settings });
  for (let b = 0; b * BLOCK < secs * SR; b++) {
    const L = new Float32Array(BLOCK), R = new Float32Array(BLOCK), x = new Float32Array(BLOCK), none = new Float32Array(BLOCK);
    if (!b) x[0] = 1;
    d.process([x, both ? x : none, new Float32Array(BLOCK).fill(cv ?? 0)], L, R);
    l.push(...L); r.push(...R);
  }
  return { l, r };
}
const energy = (x: readonly number[], a: number, b: number) => { let e = 0; for (let i = Math.floor(a * SR); i < b * SR; i++) e += x[i] ** 2; return e; };
/** The time a tail takes to fall by 60 dB, by how fast it falls between two moments. */
const fall = (x: readonly number[], a: number, b: number) => 60 * (b - a) / (10 * Math.log10(energy(x, a, a + 0.1) / energy(x, b, b + 0.1)));
const first = (x: readonly number[]) => x.findIndex(v => Math.abs(v) > 0.02) / SR;

describe('RoomDsp', () => {
  it('has a tail as long as Decay says, in small rooms and large ones', () => {
    for (const [size, decay] of [[4, 0.5], [9, 1], [35, 3]]) {
      const t = fall(click({ size, decay, damp: 0 }, decay * 0.9 + 0.2).l, decay * 0.25, decay * 0.75);
      expect(t / decay, `${size} m`).toBeGreaterThan(0.85);
      expect(t / decay, `${size} m`).toBeLessThan(1.15);
    }
    expect(fall(click({ decay: 0.5, damp: 0 }, 1.2, false, 2).l, 0.25, 0.75)).toBeGreaterThan(0.85); // 2 V double it
  });

  it('lets the first echo come later in a larger room, and later still with a pre-delay', () => {
    const small = first(click({ size: 4 }, 0.1).l), large = first(click({ size: 30 }, 0.1).l);
    expect(large).toBeGreaterThan(small * 3);
    expect(first(click({ size: 4, predelay: 0.05 }, 0.1).l)).toBeCloseTo(small + 0.05, 3);
  });

  it('sounds softer with damped walls, and more of a room from afar', () => {
    // How much changes from one frame to the next is the highs
    const highs = (x: readonly number[]) => energy(x.slice(1).map((v, i) => v - x[i]), 0.15, 0.4) / energy(x, 0.15, 0.4);
    expect(highs(click({ damp: 0.8 }, 0.5).l)).toBeLessThan(0.4 * highs(click({ damp: 0 }, 0.5).l));
    expect(energy(click({ dist: 1 }, 0.5).l, 0, 0.5)).toBeGreaterThan(3 * energy(click({ dist: 0 }, 0.5).l, 0, 0.5));
  });

  it('hears left at the left first, and fills both sides', () => {
    const { l, r } = click({}, 0.6);
    expect(energy(l, 0, 0.02)).toBeGreaterThan(1.2 * energy(r, 0, 0.02));
    expect(energy(l, 0.2, 0.5) / energy(r, 0.2, 0.5)).toBeGreaterThan(0.5);
    expect(energy(l, 0.2, 0.5) / energy(r, 0.2, 0.5)).toBeLessThan(2);
  });

  it('stays calm while its knobs are turned, and falls silent', () => {
    const d = new RoomDsp(SR), L = new Float32Array(BLOCK), R = new Float32Array(BLOCK);
    let peak = 0;
    for (let b = 0; b < 1500; b++) {
      Object.assign(d.p, { size: 3 + (b * 7) % 37, dist: (b % 50) / 50, damp: (b % 30) / 30, decay: b < 700 ? 8 : 0.15 });
      const x = Float32Array.from({ length: BLOCK }, (_, i) => (b < 700 ? 5 * Math.sin((b * BLOCK + i) * 0.03) : 0));
      d.process([x, x], L, R);
      peak = Math.max(peak, ...L.map(Math.abs));
    }
    expect(peak).toBeLessThan(40);
    expect(Math.max(...L.map(Math.abs))).toBeLessThan(5e-5);
  });
});
