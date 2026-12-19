import { describe, expect, it } from 'vitest';
import { Resampler } from '../../src/audio/resampler';
import { encodeBuffer } from '../../src/audio/Recorder';

/** A sine of freq Hz at rate, n samples long. */
const sine = (freq: number, rate: number, n: number) => Float32Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * freq * i / rate));

/** Runs input through r in blocks of size, flushing at the end, and joins the output of channel 0. */
function run(r: Resampler, input: Float32Array, size = 4096) {
  const parts: Float32Array[] = [];
  for (let i = 0; i < input.length; i += size) parts.push(r.process([input.subarray(i, i + size)])[0]);
  parts.push(r.flush()[0]);
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** The level of freq Hz in x at rate, by correlation (1 for a full-scale sine). */
function level(x: Float32Array, freq: number, rate: number) {
  let s = 0, c = 0;
  for (let i = 0; i < x.length; i++) { const a = 2 * Math.PI * freq * i / rate; s += x[i] * Math.sin(a); c += x[i] * Math.cos(a); }
  return 2 * Math.hypot(s, c) / x.length;
}

describe('Resampler', () => {
  it('keeps the length in time: 1 s at 47.8 kHz becomes 1 s at 48 kHz', () => {
    const out = run(new Resampler(47800, 48000, 1), sine(1000, 47800, 47800));
    expect(Math.abs(out.length - 48000)).toBeLessThanOrEqual(2);
  });

  it('keeps a tone at its pitch and level', () => {
    const out = run(new Resampler(47800, 48000, 1), sine(1000, 47800, 47800));
    const mid = out.subarray(1000, out.length - 1000);
    expect(level(mid, 1000, 48000)).toBeCloseTo(1, 2);
    expect(level(mid, 1004, 48000)).toBeLessThan(0.3); // the pitch is not shifted by the rate change
  });

  it('gives the same result whatever the block size', () => {
    const input = sine(440, 44200, 20000);
    const a = run(new Resampler(44200, 48000, 1), input, 4096), b = run(new Resampler(44200, 48000, 1), input, 333);
    expect(b.length).toBe(a.length);
    let worst = 0;
    for (let i = 0; i < a.length; i++) worst = Math.max(worst, Math.abs(a[i] - b[i]));
    expect(worst).toBeLessThan(1e-6);
  });

  it('going down in rate, removes what the lower rate cannot hold', () => {
    const out = run(new Resampler(96000, 48000, 1), sine(30000, 96000, 96000));
    let peak = 0;
    for (let i = 1000; i < out.length - 1000; i++) peak = Math.max(peak, Math.abs(out[i]));
    expect(peak).toBeLessThan(0.01); // 30 kHz would fold back to 18 kHz
  });

  it('converts every channel the same way', () => {
    const r = new Resampler(47800, 48000, 2), x = sine(500, 47800, 4096);
    const [l, rr] = r.process([x, x]);
    expect(Array.from(rr)).toEqual(Array.from(l));
  });
});

describe('MP3 at a rate MP3 cannot store', () => {
  it('is converted to 48 kHz', async () => {
    const rate = 47800, l = sine(440, rate, rate);
    const buf = { sampleRate: rate, numberOfChannels: 2, length: l.length, getChannelData: () => l } as unknown as AudioBuffer;
    const bytes = new Uint8Array(await encodeBuffer(buf, { format: 'mp3', kbps: 192, mono: false, waitForSound: false } as never).arrayBuffer());
    const at = bytes.findIndex((b, i) => b === 0xff && (bytes[i + 1] & 0xe0) === 0xe0);
    expect(at).toBeGreaterThanOrEqual(0);
    expect((bytes[at + 1] >> 3) & 3).toBe(3); // MPEG-1
    expect((bytes[at + 2] >> 2) & 3).toBe(1); // 48 kHz
    expect(bytes.length).toBeGreaterThan(192000 / 8 * 0.9); // about a second of sound at 192 kb/s
  });
});
