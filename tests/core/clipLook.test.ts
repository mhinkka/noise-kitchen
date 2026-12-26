// Clips shown as notes or as waves.
import { expect, it } from 'vitest';
import { editSong, type EditWorld } from '../../src/core/ai/operations';
import { lookOf, showClips } from '../../src/core/clipLook';
import { frozenPart } from '../../src/core/freeze';
import { makeModule } from '../../src/core/patch';
import { putClip, sanitizeSong, songFromPatch, type Clip } from '../../src/core/song';
import type { Patch } from '../../src/core/types';
import { voicePatch } from '../fixtures';

const zone = { sample: 's', low: 36, high: 40, root: 36, cents: 0, gain: 1, pan: 0 };
const cable = (id: string, p: string, to: string) => ({ id, color: '#fff', from: { m: 'k', p }, to: { m: 'm', p: to } });
const kit: Patch = { modules: [makeModule('keys', 'k', {}), { ...makeModule('multi', 'm', {}), multi: { zones: [zone] } }], cables: [cable('1', 'pv', 'voct'), cable('2', 'pg', 'gate')] };
const clip = (id: string, pitch: number): Clip => ({ id, kind: 'notes', start: 0, length: 4, notes: [{ pitch, start: 0, length: 1, vel: 1 }] });
const [first, other] = [songFromPatch(kit), songFromPatch(voicePatch())];
const song = putClip(putClip(putClip({ ...first, tracks: [first.tracks[0], { ...other.tracks[0], id: 'voice' }] }, first.tracks[0].id, clip('beat', 36)), first.tracks[0].id, clip('high', 90)), 'voice', clip('tune', 36));
const looks = (s: typeof song) => s.tracks.flatMap(t => t.clips.map(c => [c.id, !!c.waves]));

it('shows notes until waves are chosen, for the clips that can look both ways', () => {
  const all = ['beat', 'high', 'tune'];
  expect([lookOf(song, all, 'tune'), lookOf(song, ['high', 'tune'], 'tune')]).toEqual(['notes', undefined]);
  const waves = showClips(song, all, 'waves');
  expect(looks(waves)).toEqual([['beat', true], ['high', false], ['tune', false]]);
  expect(lookOf(waves, all, 'beat')).toBe('waves');
  expect(looks(sanitizeSong(JSON.parse(JSON.stringify(waves)))!)).toEqual(looks(waves));
  expect(showClips(waves, all, 'notes')).toEqual(song);
  expect(showClips(song, all, 'notes')).toBe(song);
});

it('is no reason to record a frozen track anew', () => {
  const [a, b] = [song, showClips(song, ['beat'], 'waves')].map(s => frozenPart(s, s.tracks[0]));
  expect(b).toEqual(a);
});

it('can be chosen by the assistant', () => {
  const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: [], cablePalette: [] };
  expect(looks(editSong(song, [{ op: 'showClip', clip: 'beat', as: 'waves' }], world).song)[0]).toEqual(['beat', true]);
  expect(() => editSong(song, [{ op: 'showClip', clip: 'tune', as: 'waves' }], world)).toThrow(/MULTI/);
});
