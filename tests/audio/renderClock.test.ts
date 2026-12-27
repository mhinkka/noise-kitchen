import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithClock } from '../../src/audio/renderClock';

const BLOCK = 0.01, LENGTH = 1;

/** An offline context that can pause, as in Chrome and Safari. */
function pausingContext() {
  const pauses: { t: number; go(): void }[] = [];
  let carryOn = () => {};
  return {
    sampleRate: 1000, length: LENGTH * 1000,
    suspend: (t: number) => new Promise<void>(go => { pauses.push({ t, go }); }),
    resume: () => { carryOn(); return Promise.resolve(); },
    startRendering: async () => {
      for (let p = pauses.shift(); p; p = pauses.shift()) { const on = new Promise<void>(r => { carryOn = r; }); p.go(); await on; }
      return 'sound';
    },
  } as unknown as OfflineAudioContext;
}

/** One that cannot, as in Firefox, with the worklet that asks for the ticks. */
function runningContext(told: number[]) {
  const port = { onmessage: null as ((e: { data: number }) => void) | null, postMessage: (m: { may: number }) => { told.push(m.may); }, close: () => {} };
  vi.stubGlobal('AudioWorkletNode', class { port = port; connect() {} disconnect() {} });
  return {
    sampleRate: 1000, length: LENGTH * 1000, currentTime: 0, audioWorklet: { addModule: () => Promise.resolve() },
    startRendering: async () => { for (let t = 0; t < LENGTH - 1e-9; t += BLOCK * 10) port.onmessage?.({ data: t }); return 'sound'; },
  } as unknown as OfflineAudioContext;
}

afterEach(() => vi.unstubAllGlobals());

describe('renderWithClock', () => {
  for (const [name, make] of [['pauses', pausingContext], ['is held back', () => runningContext([])]] as const) {
    it(`ticks from the start to the end while the renderer ${name}`, async () => {
      const ticks: number[] = [];
      expect(await renderWithClock(make(), 0.1, t => { ticks.push(+t.toFixed(3)); return true; })).toBe('sound');
      expect(ticks).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]);
    });

    it(`stops ticking when told to, and passes an error on, while the renderer ${name}`, async () => {
      let n = 0;
      await renderWithClock(make(), 0.1, () => ++n < 3);
      expect(n).toBe(3);
      await expect(renderWithClock(make(), 0.1, t => { if (t > 0.15) throw new Error('no such module'); return true; })).rejects.toThrow('no such module');
    });
  }

  it('lets the renderer run only a little past the last tick, shows the time of the tick, and lets it go in the end', async () => {
    const told: number[] = [], ctx = runningContext(told), seen: number[] = [];
    await renderWithClock(ctx, 0.1, t => { seen.push(ctx.currentTime - t); return t < 0.25; });
    expect(told.map(x => +x.toFixed(3))).toEqual([0.2, 0.3, 0.4, Infinity]);
    expect(seen).toEqual([0, 0, 0, 0]);
  });
});
