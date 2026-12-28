import { afterEach, describe, expect, it, vi } from 'vitest';
import { limited } from '../../src/audio/limiter';
import { FakeBuffer } from './fakeAudio';

/** Offline rendering that puts the sources where they start, and later and louder as a limiter at rest does. bent: it also changes the shape of the sound. */
function offline({ gain, delay, bent }: { gain: number; delay: number; bent?: boolean } = { gain: 1, delay: 0 }) {
  const starts: number[] = [];
  let mix: FakeBuffer;
  class Node { connect(to: unknown) { return to; } }
  vi.stubGlobal('AudioBuffer', FakeBuffer);
  vi.stubGlobal('DynamicsCompressorNode', Node);
  vi.stubGlobal('AudioBufferSourceNode', class extends Node {
    constructor(_: unknown, o: { buffer: FakeBuffer }) { super(); mix = o.buffer; }
    start(t: number) { starts.push(t); }
  });
  vi.stubGlobal('OfflineAudioContext', class {
    constructor(private readonly o: { numberOfChannels: number; length: number; sampleRate: number }) {}
    async startRendering() {
      const out = new FakeBuffer(this.o), at = Math.round(starts.at(-1)! * this.o.sampleRate) + delay;
      for (let c = 0; c < this.o.numberOfChannels; c++) out.copyToChannel(mix.getChannelData(c).slice(0, this.o.length - at).map(v => v * gain * (bent ? 1 + Math.abs(v) : 1)), c, at);
      return out;
    }
  });
  return starts;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('limited', () => {
  it('lets the limiter run first, from a whole block, and cuts that off again', async () => {
    for (const sampleRate of [44100, 48000]) {
      const starts = offline(), mix = new FakeBuffer({ numberOfChannels: 2, length: 1000, sampleRate });
      for (let c = 0; c < 2; c++) mix.getChannelData(c).forEach((_, i, d) => { d[i] = i + c; });
      const out = await limited(mix as unknown as AudioBuffer, 10, 20);
      expect(starts[0]).toBeGreaterThan(0.4);
      expect(Math.round(starts[0] * sampleRate) % 128).toBe(0);
      expect([...out.channels[0]]).toEqual(Array.from({ length: 20 }, (_, i) => i + 10));
      expect(out.channels[1][0]).toBe(11);
    }
  });

  it('changes a quiet mix in its place, as the limiter would, once it knows what that does', async () => {
    const quiet = (limiter: { gain: number; delay: number; bent?: boolean }, sampleRate: number) => {
      const starts = offline(limiter), mix = new FakeBuffer({ numberOfChannels: 2, length: 1000, sampleRate });
      for (let c = 0; c < 2; c++) mix.getChannelData(c).forEach((_, i, d) => { d[i] = (i + c) / 2000; });
      return { starts, limit: (skip: number, length: number) => limited(mix as unknown as AudioBuffer, skip, length) };
    };
    // Each rate is measured once, so every case has a rate of its own
    const a = quiet({ gain: 1.25, delay: 6 }, 32000), out = await a.limit(10, 20);
    expect(a.starts).toHaveLength(1); // only to find out about the limiter
    out.channels.forEach((x, c) => x.forEach((v, i) => { expect(v).toBeCloseTo((i + 4 + c) / 2000 * 1.25, 6); }));
    const early = await quiet({ gain: 1.25, delay: 6 }, 32000).limit(0, 1000);
    expect([...early.channels[0].subarray(0, 6)]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(early.channels[0][7]).toBeCloseTo(1 / 2000 * 1.25, 6);
    // One that does more than that is asked every time
    const b = quiet({ gain: 1.25, delay: 6, bent: true }, 22050);
    await b.limit(10, 20);
    expect(b.starts).toHaveLength(2);
  });
});
