// Microphone takes: what comes in during the count-in is left out, and a take is placed at the beat that was heard when it was played.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installFakeAudio, type FakeContext } from './fakeAudio';
import { Transport } from '../../src/audio/transport';
import type { FinishedTake, TakeRecorder as TakeRecorderType } from '../../src/audio/takeRecorder';
import { setTempo, songEnginePatch, songFromPatch } from '../../src/core/song';
import { voicePatch } from '../fixtures';

let micStopped = 0;
let TakeRecorder: typeof TakeRecorderType, Context: new () => FakeContext;
beforeAll(async () => {
  installFakeAudio();
  Context = (globalThis as unknown as { AudioContext: new () => FakeContext }).AudioContext;
  (globalThis.navigator as unknown as Record<string, unknown>).mediaDevices = {
    getUserMedia: async () => ({ active: true, getAudioTracks: () => [{ getSettings: () => ({ latency: 0.02 }) }], getTracks: () => [{ stop: () => { micStopped++; } }] }),
  };
  ({ TakeRecorder } = await import('../../src/audio/takeRecorder'));
});

/** The port of a worklet node. */
interface Port { onmessage: ((e: { data: unknown }) => void) | null; postMessage(m: unknown): void }

describe('TakeRecorder', () => {
  const CHUNK = 2400; // 50 ms at 48 kHz
  let now: number, ctx: FakeContext, transport: Transport, takes: TakeRecorderType, done: FinishedTake[];
  const run = (t: number) => { for (; now < t - 1e-9; now += 0.025) { ctx.currentTime = now; transport.advance(now); } };
  /** Hands the recorder a chunk whose first frame came in at audio time t. */
  const chunk = (t: number, value = 0.5) => {
    ports().at(-1)!.onmessage!({ data: { t, data: new Float32Array(CHUNK).fill(value) } });
  };
  /** The ports of the takes whose sound is still coming in, the latest last. */
  const ports = () => ctx.nodes.map(n => n.port as unknown as Port).filter(p => p.onmessage);
  /** Makes the latest take's processor answer 'end' as the real one does: with what it still has, and then 'ended'. */
  const answers = (left?: { t: number; data: Float32Array }) => {
    const p = ports().at(-1)!;
    p.postMessage = m => { if (m === 'end') queueMicrotask(() => { if (left) p.onmessage?.({ data: left }); p.onmessage?.({ data: 'ended' }); }); };
  };
  /** Lets the time go by that the end of a take needs. */
  const wait = (ms = 1000) => vi.advanceTimersByTimeAsync(ms);
  afterEach(() => { vi.useRealTimers(); });

  beforeEach(() => {
    vi.useFakeTimers();
    micStopped = 0;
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
    await wait();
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
    await wait();
    expect({ ...done[0], wav: undefined }).toMatchObject({ beat: 4, until: 8 });
  });

  it('starts a take of a stretch of the song where that begins, however long the song played before it', async () => {
    await takes.open();
    takes.begin('track', { from: 2, to: 4 });
    transport.play(); // beat 0 at 0.05
    for (let i = 1; i <= 45; i++) { run(i * 0.05); chunk(i * 0.05 + 0.02); } // heard 0.1 earlier: the 43rd holds the stretch's first moment
    takes.stop();
    await wait();
    expect(done[0]).toMatchObject({ beat: 2, until: 4 });
    expect(done[0].secs).toBeCloseTo(2.32 - 0.1 - 2.05, 3);
  });

  /** Plays from beat 1 round a loop of beats 0 to 2 for some seconds, handing over sound all the while; at: called at a second. */
  const goRound = async (secs: number, at?: { t: number; does(): void }) => {
    const s = { ...setTempo(songFromPatch(voicePatch()), 60), loop: { start: 0, end: 2 } };
    transport.setSong(s, songEnginePatch(s));
    await takes.open();
    transport.seek(1);
    takes.begin('track');
    transport.play(0); // from 0.05
    for (let t = 0.15; t < secs; t += 0.05) {
      if (at && Math.abs(t - at.t) < 0.02) at.does();
      run(t + 0.05);
      chunk(t);
    }
    takes.stop();
    await wait();
    return done[0];
  };

  it('tells the loop that the song went round all the while', async () => {
    expect(await goRound(6)).toMatchObject({ beat: 1, until: 2, loop: { from: 0, to: 2 } });
  });

  it('begins another take when the song was moved on the way, which goes round the loop by itself', async () => {
    await goRound(6, { t: 3.4, does: () => transport.seek(0.2) });
    // Their files are made side by side, so either may be done first
    expect(done.map(d => [+d.beat.toFixed(3), d.loop]).sort()).toEqual([[0.2, { from: 0, to: 2 }], [1, { from: 0, to: 2 }]]);
  });

  it('tells no loop when the loop changed on the way', async () => {
    const other = { ...setTempo(songFromPatch(voicePatch()), 60), loop: { start: 0, end: 3 } };
    expect((await goRound(6, { t: 3.4, does: () => transport.setSong(other, songEnginePatch(other)) })).loop).toBeUndefined();
  });

  it('goes on in another take where the song is moved to', async () => {
    await takes.open();
    takes.begin('track');
    transport.play(0); // beat 0 at 0.05
    for (let t = 0.15; t < 2.1; t += 0.05) { run(t + 0.05); chunk(t); }
    transport.seek(16); // what is handed out plays on until 2.2 or so
    const at = transport.lastJump!.at;
    expect(takes.now()).toBeUndefined();
    for (let t = 2.15; t < 4.1; t += 0.05) { run(t + 0.05); chunk(t); }
    expect(takes.now()!.beat).toBeCloseTo(16, 6);
    await wait();
    transport.stop();
    await wait();
    expect(done.map(d => Math.abs(Math.round(d.beat)))).toEqual([0, 16]);
    expect(done[1].secs).toBeCloseTo(4.15 - 0.1 - at, 1);
  });

  it('records a take begun right after the song stopped, and keeps the one before', async () => {
    await takes.open();
    takes.begin('first');
    transport.play(0);
    run(0.4);
    chunk(0.3);
    transport.stop();
    // As recording a passage does while a take of the song runs: the passage plays before its take begins
    transport.playPassage({ from: 4, to: 8, loop: true });
    takes.begin('second', { from: 4, to: 8 });
    await wait(); // the first take ends meanwhile, and leaves the second alone
    run(1.0);
    chunk(0.9);
    takes.stop();
    await wait();
    expect(done.map(t => t.trackId)).toEqual(['first', 'second']);
    expect(done[0].until).toBeUndefined(); // not the end of the passage played after it
    expect(done[1]).toMatchObject({ until: 8 });
  });

  it('gives a take that had no sound yet no place in what plays next', async () => {
    await takes.open();
    takes.begin('first');
    transport.play(0);
    transport.stop();
    const [first] = ports();
    transport.play(0);
    run(0.4);
    first.onmessage!({ data: { t: 0.3, data: new Float32Array(CHUNK) } });
    await wait();
    expect(done).toEqual([]);
  });

  it('waits for the sound on its way and the last chunk when stopped by hand', async () => {
    await takes.open();
    takes.begin('track');
    answers({ t: 0.4, data: new Float32Array(480) });
    transport.play(0);
    run(0.4);
    chunk(0.3);
    takes.stop();
    await wait(90);
    expect(done).toEqual([]); // the sound is 100 ms late
    chunk(0.35);
    await wait(20);
    expect(done[0].secs).toBeCloseTo(0.11, 6);
  });

  it('lets go of the microphone once the take is in', async () => {
    await takes.open();
    takes.begin('track');
    answers();
    transport.play(0);
    run(0.4);
    chunk(0.3);
    takes.close();
    expect(micStopped).toBe(0);
    await wait(110);
    expect(micStopped).toBe(1);
    expect(done).toHaveLength(1);
    await takes.open();
    takes.close();
    expect(micStopped).toBe(2);
  });
});
