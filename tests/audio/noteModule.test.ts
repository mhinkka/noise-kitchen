// What KEYS sends for each voice: gate voltages that rise anew for every note, and as many voices as its cable carries.
import { beforeAll, describe, expect, it } from 'vitest';
import type { AudioHost } from '../../src/audio/AudioModule';
import { KeysAudio } from '../../src/modules/keys';
import { FakeContext, installFakeAudio } from './fakeAudio';

beforeAll(() => installFakeAudio());

/** KEYS with P Gate patched, the edges it sends, and what is scheduled on the gate voltage of its first voice. */
function keys(params: Record<string, number>) {
  const edges: [voice: number | undefined, on: boolean][] = [];
  const host = { ctx: new FakeContext(), resume() { /* nothing */ }, notePlayed() { /* nothing */ },
    emitGate: (_m: string, port: string, on: boolean, _t: number, voice?: number) => { if (port === 'pg') edges.push([voice, on]); } };
  const k = new KeysAudio(host as unknown as AudioHost, 'k', { oct: 0, glide: 0, poly: 0, v8: 0, ...params });
  const volts: [value: number, t: number][] = [];
  Object.defineProperty(k.outputNode('gate')!, 'offset', { value: { setValueAtTime: (v: number, t: number) => volts.push([v, t]) } });
  k.setOutputPatched('pg', true);
  return { k, edges, volts };
}
/** The voltage at time t, from what was scheduled: of changes at one time the last counts. */
const at = (volts: [number, number][], t: number) => [...volts].sort((a, b) => a[1] - b[1]).filter(v => v[1] <= t).pop()?.[0] ?? 0;

describe('KEYS', () => {
  it('plays four notes at once, or eight, on its polyphonic cables', () => {
    for (const v8 of [0, 1]) {
      const { k, edges } = keys({ v8 });
      for (let n = 0; n < 8; n++) k.noteOn(60 + n, 0.8, 1);
      expect(new Set(edges.map(e => e[0])).size).toBe(v8 ? 8 : 4);
    }
  });

  it('lets its gate voltage rise again for a note struck while the last one sounds', () => {
    const { k, volts } = keys({});
    k.noteOn(60, 0.8, 1);
    k.noteOn(60, 0.8, 2);
    expect([1.5, 2.0005, 2.5].map(t => at(volts, t))).toEqual([10, 0, 10]);
  });

  it('does not leave the gate open after a note shorter than that gap', () => {
    const { k, volts } = keys({});
    k.noteOn(60, 0.8, 1);
    k.noteOff(60, 1.0001);
    expect(at(volts, 2)).toBe(0);
  });
});

describe('the keys that are down', () => {
  it('are those of a track and of hands alike, each from its start to its end', () => {
    const { k } = keys({ poly: 1 }), ctx = (k as unknown as { ctx: FakeContext }).ctx;
    k.noteOn(60, 0.8, 1, 'track');
    k.noteOff(60, 2, 'track');
    k.noteOn(64, 0.8, 0, 'live');
    const down = (t: number) => { ctx.currentTime = t; return k.pitchesNow(); };
    expect([0.5, 1.5, 2.5].map(down)).toEqual([[64], [60, 64], [64]]);
    k.noteOn(67, 0.8, 3, 'track');
    k.allOff(3.5, 'track'); // the song stops: what hands hold stays
    expect([3.2, 4].map(down)).toEqual([[64, 67], [64]]);
  });
});

describe('the wheels of a MIDI keyboard', () => {
  it('are told to the host, the pitch wheel in semitones, for recording', () => {
    const told: [string, number][] = [];
    const host = { ctx: new FakeContext(), resume() { /* nothing */ }, notePlayed() { /* nothing */ }, emitGate() { /* nothing */ },
      wheelMoved: (_m: string, kind: string, value: number) => told.push([kind, Math.round(value * 100) / 100]) };
    const k = new KeysAudio(host as unknown as AudioHost, 'k', { oct: 0, glide: 0, poly: 0, v8: 0 });
    k.wheels([0xe0, 0x7f, 0x7f]); // all the way up: 2 semitones on KEYS
    k.wheels([0xb0, 1, 127]);
    k.wheels([0xb0, 74, 10]); // not a wheel
    expect(told).toEqual([['bend', 2], ['mod', 1]]);
  });
});
