// A recording that starts by itself: what was heard before the song began is in the take, at the beat the metronome had then.
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { installFakeAudio, type FakeContext } from './fakeAudio';
import { Metronome } from '../../src/audio/metronome';
import { Transport } from '../../src/audio/transport';
import type { AudioHost } from '../../src/audio/AudioModule';
import type { FinishedTake } from '../../src/audio/takeRecorder';
import { setTempo, songEnginePatch, songFromPatch } from '../../src/core/song';
import { voicePatch } from '../fixtures';

beforeAll(() => {
  installFakeAudio();
  (globalThis.navigator as unknown as Record<string, unknown>).mediaDevices = {
    getUserMedia: async () => ({ active: true, getAudioTracks: () => [{ getSettings: () => ({ latency: 0.02 }) }], getTracks: () => [] }),
    enumerateDevices: async () => [],
  };
});
afterEach(() => { vi.useRealTimers(); });

const CHUNK = 4096, RATE = 48000;

it.each([
  { how: 'from the bar line on, in time with the metronome', clicks: true, zero: 4.1 },
  { how: 'as the first beat of a bar, without the metronome', clicks: false, zero: 4.6 },
])('records what was heard $how', async ({ clicks, zero }) => {
  const { TakeRecorder } = await import('../../src/audio/takeRecorder'), { SoundListener } = await import('../../src/audio/soundListener');
  vi.useFakeTimers();
  let now = 0;
  const done: FinishedTake[] = [], ctx = new (globalThis as unknown as { AudioContext: new () => FakeContext }).AudioContext();
  const transport = new Transport({ now: () => now, receiver: () => undefined, recording: () => true });
  const s = setTempo(songFromPatch(voicePatch()), 120);
  transport.setSong(s, songEnginePatch(s));
  const metronome = new Metronome({ ctx, speakers: ctx.destination } as unknown as Pick<AudioHost, 'ctx' | 'speakers'>, transport);
  const takes = new TakeRecorder({ ctx: () => ctx as unknown as AudioContext, outputDelay: () => 0.08, correction: () => 0 }, transport); // 0.1 s late in all
  takes.onTake(t => done.push(t));
  await takes.open();
  let froms = -1;
  new SoundListener({ takes, metronome, transport, output: () => ctx.destination as unknown as AudioNode }).listen(0.5, ({ heard, join }) => {
    froms = join!.from;
    takes.begin('track', undefined, heard);
    transport.playAlong(join!.beatAt);
    return true;
  });
  // The microphone's processor is the first, that of the app's own sound the second
  const port = ctx.nodes.map(n => n.port as unknown as { onmessage: ((e: { data: unknown }) => void) | null }).find(p => p.onmessage)!;
  // The metronome, if on, starts at 0.1, so its third bar at 4.1; someone plays from its second beat on, at 4.6, which comes in at 4.7
  for (let n = 0; now < 7; now += 0.025) {
    transport.advance(now);
    metronome.advance(now, clicks, clicks);
    for (; (n + 1) * CHUNK / RATE <= now; n++) {
      const data = Float32Array.from({ length: CHUNK }, (_, i) => ((n * CHUNK + i) / RATE >= 4.7 ? 0.3 : 0.001) * (i % 2 ? 1 : -1));
      port.onmessage?.({ data: { t: n * CHUNK / RATE, data } });
    }
  }
  expect(froms).toBe(0);
  // With the metronome the song goes on where that was: beat 2 of its bar at 5.1
  expect(transport.beatOf(now)).toBeCloseTo((now - zero) * 2, 1);
  takes.stop();
  await vi.advanceTimersByTimeAsync(1000);
  vi.useRealTimers();
  await vi.waitFor(() => expect(done).toHaveLength(1)); // the file is made meanwhile
  expect(done[0].beat).toBe(0);
  // With the metronome the first loud sample lies at the second beat, half a second in
  const wav = new DataView(done[0].wav);
  let first = 0;
  while (Math.abs(wav.getInt16(44 + first * 2, true)) < 3000) first++;
  expect(first / RATE).toBeCloseTo(4.6 - zero, 1);
});
