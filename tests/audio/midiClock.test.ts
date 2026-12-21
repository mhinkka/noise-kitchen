import { describe, expect, it } from 'vitest';
import { MidiClock } from '../../src/audio/midiClock';
import type { Span } from '../../src/core/songTime';

/** A clock on a transport moved by hand, and what it sent: the message's first byte and the time in ms. */
function setup() {
  const t = { playing: false, startsAt: undefined as number | undefined, spans: [] as Span[], serial: 0, bpm: 120 };
  let now = 0;
  // The page's clock is five seconds ahead of the audio clock
  const clock = new MidiClock(t, () => now * 1000 + 5000), sent: [kind: number, at: number][] = [];
  clock.sendTo(([k], at) => sent.push([k, at]));
  const tick = (at: number) => { now = at; clock.advance(at); };
  return { t, sent, tick };
}
const TICK = 1000 / 48; // 24 in a beat of half a second

describe('MIDI clock', () => {
  it('ticks at the tempo while the song is stopped, on the page’s clock', () => {
    const { sent, tick } = setup();
    for (let i = 0; i < 40; i++) tick(1 + i * 0.025);
    expect(sent[0]).toEqual([0xf8, 6000]);
    const gaps = sent.slice(1).map((s, i) => s[1] - sent[i][1]);
    expect(Math.max(...gaps.map(g => Math.abs(g - TICK)))).toBeLessThan(1e-6);
  });
  it('sends Start with the first beat, then a tick for each 24th of a beat', () => {
    const { t, sent, tick } = setup();
    tick(1);
    t.playing = true; t.startsAt = 1.1; t.serial++; t.spans = [{ from: 0, to: 0.25, time: 1.1, spb: 0.5, jump: true }];
    tick(1.025);
    const start = sent.findIndex(s => s[0] === 0xfa);
    expect(sent[start][1]).toBeCloseTo(6100);
    expect(sent.slice(0, start).every(s => s[1] < 6100)).toBe(true);
    expect(sent.slice(start + 1).map(s => Math.round(s[1] * 100))).toEqual([0, 1, 2, 3, 4, 5].map(i => Math.round((6100 + i * TICK) * 100)));
    const n = sent.length;
    tick(1.05); // the same stretch again
    expect(sent).toHaveLength(n);
  });
  it('says where it goes on from in the middle of the song, and when it stops', () => {
    const { t, sent, tick } = setup();
    tick(1);
    t.playing = true; t.startsAt = 1.05; t.serial++; t.spans = [{ from: 8, to: 8.1, time: 1.05, spb: 0.5, jump: true }];
    tick(1.01);
    expect(sent.map(s => s[0]).filter(k => k !== 0xf8)).toEqual([0xf2, 0xfb]);
    t.playing = false; t.serial++; t.spans = [];
    tick(1.03);
    const stop = sent.findIndex(s => s[0] === 0xfc);
    expect(stop).toBeGreaterThan(0);
    expect(sent.slice(0, stop).every(s => s[1] <= sent[stop][1])).toBe(true);
  });
  it('goes on after a hold-up without catching up', () => {
    const { sent, tick } = setup();
    tick(1); const n = sent.length;
    tick(60);
    expect(sent.length - n).toBeLessThan(4);
    tick(0.5); // a new audio clock
    expect(sent[sent.length - 1][1]).toBeLessThan(5600);
  });
});
