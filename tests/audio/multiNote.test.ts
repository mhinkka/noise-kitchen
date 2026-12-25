// What a note of MULTI tells of itself: whether it is heard now, and where in its sample it is.
import { beforeAll, describe, expect, it } from 'vitest';
import { MultiNote } from '../../src/audio/multiNote';
import type { ZoneSound } from '../../src/audio/zoneSounds';
import type { Loop } from '../../src/core/wavFile';
import { FakeBuffer, FakeContext, FakeNode, installFakeAudio } from './fakeAudio';

/** A player that keeps the rate it was given, which the position is worked out from. */
class Source extends FakeNode {
  readonly playbackRate: { value: number };
  /** When it was started, and the values its detune was given. */
  begun = NaN;
  readonly tuned: [number, number][] = [];
  readonly detune = { setValueAtTime: (v: number, t: number) => { this.tuned.push([v, t]); } };
  constructor(ctx: FakeContext, o: { playbackRate: number }) { super(ctx); this.playbackRate = { value: o.playbackRate }; }
  start(t?: number) { super.start(); this.begun = t!; }
}
beforeAll(() => { installFakeAudio(); (globalThis as Record<string, unknown>).AudioBufferSourceNode = Source; });

const RATE = 8000;
/** The sound of a sample of 2 seconds. */
const soundOf = (source?: Loop, buffer = new FakeBuffer({ length: 2 * RATE, sampleRate: RATE })) =>
  ({ buffer, secs: 2, ...(source ? { source, loop: { from: source.from / RATE, to: source.to / RATE } } : {}) }) as unknown as ZoneSound;
/** A note at its root from time 1 on; at gives where it is at a time. */
function note(sound: ZoneSound) {
  const ctx = new FakeContext(), base = ctx as unknown as BaseAudioContext, node = new FakeNode(ctx) as unknown as AudioNode;
  const n = new MultiNote({ ctx: base, out: node, voct: node, zone: { sample: 'a', low: 0, high: 127, root: 60, cents: 0, gain: 1, pan: 0 }, sound, transpose: 0, skip: 0, cents: 0, onEnd() { /* nothing */ } }, 1);
  const to = (t: number) => { ctx.currentTime = t; return n; };
  return { n, to, at: (t: number, volts = 0) => to(t).position(volts) };
}

describe('a note of MULTI', () => {
  it('starts on a whole frame, at its own pitch from the first moment, and follows V/Oct after that', () => {
    const ctx = new FakeContext(), node = new FakeNode(ctx) as unknown as AudioNode, at = 1 + 0.4 / ctx.sampleRate;
    new MultiNote({ ctx: ctx as unknown as BaseAudioContext, out: node, voct: node, zone: { sample: 'a', low: 0, high: 127, root: 36, cents: 0, gain: 1, pan: 0 }, sound: soundOf(), transpose: 0, skip: 0, cents: -2400, onEnd() { /* nothing */ } }, at);
    const source = ctx.nodes.find((n): n is Source => n instanceof Source)!;
    expect(source.begun).toBe(1);
    expect(source.tuned.map(([v]) => v)).toEqual([-2400, 0]);
    expect(source.tuned[1][1]).toBeGreaterThan(1 + 128 / 44100); // longer than a block, in which the detune is read once
  });

  it('is heard from its start, not from when it is made, until it is cut off', () => {
    const { n, to } = note(soundOf());
    expect([0.9, 1, 1.5].map(t => to(t).sounding)).toEqual([false, true, true]);
    n.cut(1.6);
    expect([1.59, 1.7].map(t => to(t).sounding)).toEqual([true, false]);
  });

  it('goes through its sample, faster at a higher pitch, and round its loop', () => {
    const { at } = note(soundOf());
    expect([at(0.9), at(1.5), at(1.75, 1)]).toEqual([0, 0.25, 0.5]);
    const loop = note(soundOf({ from: RATE, to: 1.5 * RATE, kind: 'forward' }));
    expect([loop.at(1.8), loop.at(2.75)].map(x => Math.round(x! * 1000))).toEqual([400, 625]);
  });

  it('has no place while it goes round a loop too short to follow', () => {
    const { at } = note(soundOf({ from: RATE, to: RATE + 64, kind: 'forward' }));
    expect([at(1.5), at(2.5)]).toEqual([0.25, null]);
  });

  it('goes on from where it is when its loop is moved', () => {
    const buffer = new FakeBuffer({ length: 2 * RATE, sampleRate: RATE }), { n, at } = note(soundOf({ from: 0, to: RATE, kind: 'forward' }, buffer));
    expect(at(3.5)).toBe(0.25);
    n.moveLoop(soundOf({ from: 0, to: 1.5 * RATE, kind: 'forward' }, buffer));
    expect(at(3.75)).toBe(0.375);
  });

  it('tells where in its envelopes it is, held and let go', () => {
    const ctx = new FakeContext(), node = new FakeNode(ctx) as unknown as AudioNode, vol = { points: [[0, 1], [0.5, 0.5], [1.5, 0]], hold: 1 } as const;
    const n = new MultiNote({ ctx: ctx as unknown as BaseAudioContext, out: node, voct: node, vol, zone: { sample: 'a', low: 0, high: 127, root: 60, cents: 0, gain: 1, pan: 0 },
      sound: soundOf({ from: 0, to: RATE, kind: 'forward' }), transpose: 0, skip: 0, cents: 0, onEnd() { /* nothing */ } }, 1);
    const at = (t: number) => { ctx.currentTime = t; return n.envelopePlace('vol'); };
    expect([at(1.25), at(3)]).toEqual([0.25, 0.5]);
    n.letGo(4, undefined); // told a little ahead
    expect([at(3.5), at(4.25)]).toEqual([0.5, 0.75]);
    expect(n.envelopePlace('pan')).toBeUndefined();
  });
});
