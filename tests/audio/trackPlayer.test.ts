// Playing a track by hand: the pedal and the wheels act where they were moved, whatever has changed since.
import { describe, expect, it } from 'vitest';
import type { NoteReceiver } from '../../src/audio/noteReceiver';
import { TrackPlayer } from '../../src/audio/trackPlayer';

function setup() {
  const log: string[] = [];
  const module = (id: string): NoteReceiver => ({
    noteOn: n => log.push(`${id} on ${n}`), noteOff: n => log.push(`${id} off ${n}`), allOff: () => log.push(`${id} all off`),
    sustain: down => log.push(`${id} pedal ${down ? 'down' : 'up'}`),
    wheels: d => { if (d[0] !== 0xe0 && !(d[0] === 0xb0 && d[1] === 1)) return false; log.push(`${id} wheel ${[...Array.from(d)].join(' ')}`); return true; },
  });
  const tracks: Record<string, NoteReceiver[]> = { a: [module('a')], b: [module('b')], drums: [{ ...module('d'), sustain: undefined, wheels: undefined }] };
  return { log, player: new TrackPlayer({ receivers: id => tracks[id] ?? [], now: () => 0, resume() { /* nothing */ } }, 'live') };
}

describe('track player', () => {
  it('lifts the pedal where it went down', () => {
    const { log, player } = setup();
    player.sustain('a', true); player.sustain('b', false); player.sustain('b', false);
    expect(log).toEqual(['a pedal down', 'a pedal up']);
  });
  it('puts everything to rest', () => {
    const { log, player } = setup();
    player.on('a', 60, 1); player.sustain('a', true);
    expect([player.wheels('a', [0xe0, 0, 100]), player.wheels('a', [0xb0, 74, 1])]).toEqual([true, false]);
    log.length = 0;
    player.rest(); player.rest();
    expect(log).toEqual(['a off 60', 'a pedal up', 'a wheel 224 0 64', 'a wheel 176 1 0']);
  });
  it('says whether it held a note, and copes with modules without pedal and wheels', () => {
    const { player } = setup();
    player.on('drums', 36, 1); player.sustain('drums', true);
    expect([player.wheels('drums', [0xe0, 0, 1]), player.off(36), player.off(36)]).toEqual([false, true, false]);
  });
});
