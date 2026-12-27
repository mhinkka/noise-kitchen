// Which drum each pad of a controller plays, and playing them.
import { describe, expect, it } from 'vitest';
import { PadPlayer } from '../../src/audio/padPlayer';
import { deviceFor } from '../../src/core/midiDevices';
import { drumOfPad, drumsOnPads, layOnPads, padPlays, padsOf, putOnPad, takeOffPads, type Pads } from '../../src/core/padMap';

const KICK = 36, SNARE = 38, HAT = 42, BELL = 56;
const NOTES = [KICK, 37, SNARE, HAT]; // what four pads send
const plays = (pads?: Pads) => NOTES.map((n, i) => drumOfPad(pads, i, n));

describe('the drums on the pads', () => {
  it('are told in words', () => {
    expect([padPlays(KICK, true), padPlays(KICK, false), padPlays(null, true)]).toEqual(['Bass Drum 1', 'C2', 'No drum']);
  });
  it('are those the pads send, until others are chosen', () => {
    expect(plays()).toEqual(NOTES);
    expect(plays({ 1: BELL, 3: null })).toEqual([KICK, BELL, SNARE, null]);
    expect(drumOfPad({ 0: BELL }, -1, 70)).toBe(70);
  });
  it('go on from the lowest drum, and silence the pads left over', () => {
    expect(plays(layOnPads([BELL, KICK], 4))).toEqual([KICK, BELL, null, null]);
    expect(plays(layOnPads([1, 2, 3, 4, 5], 4))).toEqual([1, 2, 3, 4]);
  });
  it('change places when one is moved, and a drum without a pad takes one', () => {
    expect(plays(putOnPad(undefined, 0, HAT, NOTES))).toEqual([HAT, 37, SNARE, KICK]);
    expect(plays(putOnPad(undefined, 1, BELL, NOTES))).toEqual([KICK, BELL, SNARE, HAT]);
  });
  it('may be on two pads, until one of them is chosen again or both are taken away', () => {
    const two = putOnPad(undefined, 1, KICK, NOTES, true);
    expect(padsOf(two, KICK, NOTES)).toEqual([0, 1]);
    expect(plays(putOnPad(two, 1, KICK, NOTES))).toEqual([null, KICK, SNARE, HAT]);
    expect(plays(takeOffPads(two, KICK, NOTES))).toEqual([null, null, SNARE, HAT]);
    expect(drumsOnPads(two, NOTES)).toEqual([KICK, SNARE, HAT]);
    expect(drumsOnPads({ 0: BELL, 3: null }, NOTES)).toEqual([37, SNARE, BELL]);
  });
  it('are on pads named as on the device: by bank on a MiniLab 3, or else by number', () => {
    const mini = deviceFor('Minilab3 MIDI'), other = deviceFor('Some pads');
    expect([0, 7, 8, 15].map(mini.padName)).toEqual(['A1', 'A8', 'B1', 'B8']);
    expect([other.padPlace(36), other.padPlace(51), other.padPlace(52), other.padName(8)]).toEqual([0, 15, -1, '9']);
    expect(mini.padPlace(44)).toBe(8);
  });
});

describe('playing the pads', () => {
  const made = () => {
    const did: string[] = [];
    return { did, pads: new PadPlayer({ on: (_t, p) => did.push(`+${p}`), off: p => { did.push(`-${p}`); return true; }, allOff: () => did.push('off') }) };
  };
  it('ends the drum that was started, whatever is on the pad since', () => {
    const { did, pads } = made();
    pads.strike('a', 't', BELL, 1);
    pads.strike('b', 't', KICK, 1);
    expect([pads.letGo('a'), pads.letGo('a'), pads.letGo('b')]).toEqual([true, false, true]);
    expect(did).toEqual(['+56', '+36', '-56', '-36']);
  });
  it('is silent for a pad without a drum, and holds a drum while any pad has it', () => {
    const { did, pads } = made();
    pads.strike('a', 't', null, 1);
    expect(pads.letGo('a')).toBe(true);
    pads.strike('a', 't', KICK, 1); pads.strike('b', 't', KICK, 1);
    pads.letGo('a'); did.push('|'); pads.letGo('b');
    expect(did).toEqual(['+36', '+36', '|', '-36']);
  });
});
