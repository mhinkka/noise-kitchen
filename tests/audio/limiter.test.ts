import { afterEach, describe, expect, it, vi } from 'vitest';
import { limited } from '../../src/audio/limiter';
import { FakeBuffer } from './fakeAudio';

/** Offline rendering that only puts the sources where they start: the limiter itself is the browser's. */
function offline() {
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
      const out = new FakeBuffer(this.o), at = Math.round(starts[0] * this.o.sampleRate);
      for (let c = 0; c < this.o.numberOfChannels; c++) out.copyToChannel(mix.getChannelData(c).subarray(0, this.o.length - at), c, at);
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
      expect([...out.getChannelData(0)]).toEqual(Array.from({ length: 20 }, (_, i) => i + 10));
      expect(out.getChannelData(1)[0]).toBe(11);
    }
  });
});
