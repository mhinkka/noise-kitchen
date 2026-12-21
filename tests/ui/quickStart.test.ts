// Starting with a MIDI keyboard: the song it opens, and offering help with each device once.
import { describe, expect, it } from 'vitest';
import { CONTROLLER_KNOBS, controllerKnobs } from '../../src/core/controllerKnobs';
import { padTrack } from '../../src/core/padRoute';
import { noteRoute } from '../../src/core/songPlayback';
import { quickStartSong } from '../../src/ui/controller/quickStart';
import { SeenDevices } from '../../src/ui/controller/seenDevices';

describe('the quick start with a MIDI keyboard', () => {
  it('opens a track to play and record, and another for the pads', () => {
    const s = quickStartSong(), [keys, drums] = s.tracks;
    expect(s.tracks).toHaveLength(2);
    expect(noteRoute(keys.instrument).names.length).toBeGreaterThan(0);
    expect(padTrack(s, keys.id)).toBe(drums.id);
  });
  it('gives every knob of a controller something to move', () => {
    expect(controllerKnobs(quickStartSong().tracks[0].instrument).filter(Boolean)).toHaveLength(CONTROLLER_KNOBS);
  });
});

describe('devices seen', () => {
  it('are remembered between visits', () => {
    const kept = new Map<string, string>(), storage = () => ({ getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } });
    new SeenDevices(storage).add('MiniLab 3');
    const next = new SeenDevices(storage);
    expect([next.has('MiniLab 3'), next.has('Other')]).toEqual([true, false]);
    for (const broken of ['{', '5', '[1]']) { kept.set('modsynth.devices.v1', broken); expect(new SeenDevices(storage).has('MiniLab 3')).toBe(false); }
  });
  it('are remembered for the visit when the browser stores nothing', () => {
    const seen = new SeenDevices(() => { throw new Error('blocked'); });
    seen.add('MiniLab 3');
    expect(seen.has('MiniLab 3')).toBe(true);
  });
});
