// What a controller's faders and main knob go through.
import { describe, expect, it } from 'vitest';
import { addTrack, songFromPatch, type Song } from '../../src/core/song';
import { TapTempo } from '../../src/core/tapTempo';
import { groupFrom } from '../../src/ui/controller/instrumentBrowser';
import { slideOf } from '../../src/ui/controller/faders';
import { voicePatch } from '../fixtures';

const song = (n: number): Song => { let s = songFromPatch(voicePatch()); for (let i = 1; i < n; i++) s = addTrack(s, voicePatch()); return s; };

describe('faders', () => {
  it('move the four tracks around the one on show', () => {
    const s = song(6), moved = (shown: number) => [0, 1, 2, 3].map(i => slideOf('tracks', s, s.tracks[shown], i)?.id);
    expect(moved(2)).toEqual([0, 1, 2, 3].map(i => `vol/${s.tracks[i].id}`));
    expect(moved(5)).toEqual([`vol/${s.tracks[4].id}`, `vol/${s.tracks[5].id}`, undefined, undefined]);
  });
  it('or the track on show and the master volume', () => {
    const s = song(2), [vol, pan, none, master] = [0, 1, 2, 3].map(i => slideOf('shown', s, s.tracks[1], i));
    expect(none).toBeUndefined();
    const after = master!.write(pan!.write(vol!.write(s, 0.25), 0), 0.75);
    expect([after.tracks[1].vol, after.tracks[1].pan, after.vol, after.tracks[0].vol]).toEqual([0.5, -1, 1.5, s.tracks[0].vol]);
    expect([vol!.text(0.5), pan!.text(0.5), pan!.text(0.25)]).toEqual(['100%', 'centre', '50% left']);
    expect(slideOf('shown', after, after.tracks[1], 0)!.at).toBe(0.25);
  });
});

it('the main knob with Shift goes to the start of a group', () => {
  const items = ['a', 'a', 'b', 'c', 'c'].map(group => ({ group }));
  expect([groupFrom(items, 1, 1), groupFrom(items, 4, -1), groupFrom(items, 4, 1), groupFrom(items, 0, -1)]).toEqual([2, 2, 3, 0]);
});

it('taps give a tempo from the fourth on, and a pause starts over', () => {
  const t = new TapTempo();
  expect([0, 500, 1000, 1500].map(x => t.tap(x))).toEqual([undefined, undefined, undefined, 120]);
  expect(t.tap(10_000)).toBeUndefined();
});
