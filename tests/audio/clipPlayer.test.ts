// Recordings start on whole frames of audio, and the pieces of one stay in step.
import { beforeAll, expect, it } from 'vitest';
import { ClipPlayer } from '../../src/audio/clipPlayer';
import type { AudioPiece } from '../../src/core/audioClips';
import { FakeContext, FakeNode, installFakeAudio } from './fakeAudio';

const begun: [number, number][] = [];
class Source extends FakeNode {
  start(when?: number, offset?: number) { super.start(); begun.push([when!, offset!]); }
}
beforeAll(() => { installFakeAudio(); (globalThis as Record<string, unknown>).AudioBufferSourceNode = Source; });

it('starts pieces on whole frames, as far into the recording as they are after its start', async () => {
  const ctx = new FakeContext(), { sampleRate: rate } = ctx, work: Promise<unknown>[] = [];
  const player = new ClipPlayer({ ctxOf: () => ctx as unknown as BaseAudioContext, into: () => new FakeNode(ctx) as unknown as AudioNode, track: w => { work.push(w); }, fittedReady() { /* nothing */ } });
  player.load(['builtin:drums']);
  await Promise.all(work);
  const zero = 1 + 0.3 / rate, at = [0, 0.1234567, 0.5].map(x => zero + x);
  const piece = (offset: number): AudioPiece => ({ clip: 'c', sample: 'builtin:drums', start: 0, end: 1, anchor: 0, offset, gain: 1, fades: { in: 0, out: 0 }, into: 0, left: 0, joinIn: false, joinOut: false });
  for (const when of at) player.play('t', piece(when - zero), when, when + 0.1);
  expect(begun).toHaveLength(3);
  for (const [when, offset] of begun) {
    for (const x of [when * rate, offset * rate]) expect(Math.abs(x - Math.round(x))).toBeLessThan(1e-4);
    expect(Math.round((when - offset) * rate)).toBe(rate);
  }
});
