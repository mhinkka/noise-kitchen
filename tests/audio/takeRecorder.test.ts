// Microphone takes: what comes in during the count-in is left out, and a take is placed at the beat that was heard when it was played.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFakeAudio, type FakeContext } from './fakeAudio';
import { Transport } from '../../src/audio/transport';
import type { FinishedTake, TakeRecorder as TakeRecorderType } from '../../src/audio/takeRecorder';
import { setTempo, songEnginePatch, songFromPatch } from '../../src/core/song';
import { voicePatch } from '../fixtures';

let TakeRecorder: typeof TakeRecorderType, Context: new () => FakeContext;
beforeAll(async () => {
  installFakeAudio();
  Context = (globalThis as unknown as { AudioContext: new () => FakeContext }).AudioContext;
  (globalThis.navigator as unknown as Record<string, unknown>).mediaDevices = {
    getUserMedia: async () => ({ active: true, getAudioTracks: () => [{ getSettings: () => ({ latency: 0.02 }) }], getTracks: () => [] }),
  };
  ({ TakeRecorder } = await import('../../src/audio/takeRecorder'));
});

describe('TakeRecorder', () => {
  const CHUNK = 2400; // 50 ms at 48 kHz
  let now: number, ctx: FakeContext, transport: Transport, takes: TakeRecorderType, done: FinishedTake[];
  const run = (t: number) => { for (; now < t - 1e-9; now += 0.025) transport.advance(now); };
  /** Hands the recorder a chunk whose first frame came in at audio time t. */
  const chunk = (t: number, value = 0.5) => {
    const node = ctx.nodes.filter(n => n.constructor.name !== 'FakeNode').find(n => (n.port as { onmessage: unknown }).onmessage) as unknown as { port: { onmessage(e: { data: unknown }): void } };
    node.port.onmessage({ data: { t, data: new Float32Array(CHUNK).fill(value) } });
  };

  beforeEach(() => {
    now = 0;
    done = [];
    ctx = new Context();
    transport = new Transport({ now: () => now, receiver: () => undefined });
    const s = setTempo(songFromPatch(voicePatch()), 60);
    transport.setSong(s, songEnginePatch(s));
    // 80 ms late to the speakers, 20 ms from the microphone: a sound comes in 100 ms after the beat it was played to
    takes = new TakeRecorder({ ctx: () => ctx as unknown as AudioContext, outputDelay: () => 0.08, correction: () => 0 }, transport);
    takes.onTake(t => done.push(t));
  });

  it('leaves out the count-in, and places the take at the beat it was played on', async () => {
    await takes.open();
    transport.seek(2);
    takes.begin('track');
    transport.play(1); // one beat counted in: the song starts at 1.05
    run(1.2);
    chunk(1.10); // heard at 1.00, before the song: left out
    chunk(1.15); // heard at 1.05 to 1.10: the song's first beat
    chunk(1.20);
    takes.stop();
    await new Promise(r => setTimeout(r, 0));
    expect(done).toHaveLength(1);
    expect(done[0].beat).toBeCloseTo(2, 6);
    expect(done[0].secs).toBeCloseTo(0.1, 6);
  });

  it('starts a take of a passage at its start, not in the count-in before it', async () => {
    await takes.open();
    transport.seek(4);
    takes.begin('track', { from: 4, to: 8 });
    transport.play(1);
    run(1.2);
    chunk(1.00); // heard at 0.90 to 0.95: before the song starts
    chunk(1.15);
    takes.stop();
    await new Promise(r => setTimeout(r, 0));
    expect({ ...done[0], wav: undefined }).toMatchObject({ beat: 4, until: 8 });
  });
});
