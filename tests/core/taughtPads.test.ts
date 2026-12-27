// The pads of a device the app does not know, taught by striking them.
import { describe, expect, it } from 'vitest';
import { deviceFor } from '../../src/core/midiDevices';
import { tidyTaught, withStruckPad, type TaughtPad } from '../../src/core/midiDevices/taughtPads';
import { PadPlaces } from '../../src/ui/padPlaces';

const struck = (...messages: number[][]) => messages.reduce<readonly TaughtPad[]>(withStruckPad, []);

describe('pads that are taught', () => {
  it('are counted in the order they are struck, each once, and not when let go', () => {
    expect(struck([0x90, 60, 9], [0x80, 60, 0], [0x90, 48, 9], [0x90, 48, 0], [0x90, 60, 5], [0x99, 36, 9])).toEqual([{ ch: 1, note: 60 }, { ch: 1, note: 48 }, { ch: 10, note: 36 }]);
  });
  it('are pads of the device on any channel, and only they, beside those on channel 10', () => {
    const d = deviceFor('Grid', struck([0x90, 60, 9], [0x90, 48, 9]));
    expect([d.isPad([0x90, 48, 9]), d.isPad([0x80, 60, 0]), d.isPad([0x90, 50, 9]), d.isPad([0x91, 48, 9]), d.isPad([0x99, 50, 9]), d.isPad([0xd0, 9])]).toEqual([true, true, false, false, true, false]);
    expect([d.padNotes, d.padPlace(48), d.padPlace(36), d.hasPads, deviceFor('Grid').hasPads]).toEqual([[60, 48], 1, -1, true, false]);
  });
  it('do not change a device the app knows', () => {
    expect(deviceFor('Minilab3 MIDI', struck([0x90, 60, 9])).padPlace(36)).toBe(0);
  });
  it('are kept for each device, and forgotten', () => {
    const kept = new Map<string, string>(), storage = () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
    const pads = struck([0x90, 60, 9]), places = new PadPlaces(storage);
    let told = 0;
    places.subscribe(() => told++);
    places.teach('Grid', pads);
    expect([new PadPlaces(storage).of('Grid'), new PadPlaces(storage).of('Other')]).toEqual([pads, undefined]);
    places.teach('Grid');
    expect([new PadPlaces(storage).of('Grid'), told]).toEqual([undefined, 2]);
    for (const bad of ['{', '3', 'null', '{"Grid":[{"ch":0,"note":4}, 7, null]}']) { kept.set('modsynth.padPlaces.v1', bad); expect(new PadPlaces(storage).of('Grid')).toBeUndefined(); }
    expect(tidyTaught([{ ch: 1, note: 5 }, { ch: 2, note: 5 }])).toEqual([{ ch: 1, note: 5 }]);
  });
});
