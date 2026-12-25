// The sound of recordings for drawing, where the browser empties the arrays it gave as a recording plays, as Firefox does.
import { beforeAll, expect, it } from 'vitest';
import { waveSounds } from '../../src/ui/recording/waveSounds';
import { FakeBuffer, FakeContext, installFakeAudio } from '../audio/fakeAudio';

const given: Float32Array[] = [];
/** What Firefox does as a buffer starts to play. */
const plays = () => { for (const a of given.splice(0)) structuredClone(a.buffer, { transfer: [a.buffer as ArrayBuffer] }); };
beforeAll(() => {
  installFakeAudio();
  (globalThis as Record<string, unknown>).OfflineAudioContext = FakeContext;
  const real = FakeBuffer.prototype.getChannelData;
  FakeBuffer.prototype.getChannelData = function (c: number) { const copy = real.call(this, c).slice(); given.push(copy); return copy; };
});

it('still has the sound of a recording after it was played', async () => {
  waveSounds.get('builtin:drums');
  await new Promise<void>(done => { waveSounds.subscribe(done); });
  const before = waveSounds.get('builtin:drums')!, { length } = before.channels[0];
  expect(length).toBeGreaterThan(1000);
  plays();
  expect(before.channels[0]).toHaveLength(0);
  expect(waveSounds.get('builtin:drums')!.channels[0]).toHaveLength(length);
});
