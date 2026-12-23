// Which tracks can be frozen, what their recording depends on, and what of it is kept.
import { describe, expect, it } from 'vitest';
import { freezeTrack, frozenNeed, frozenPart, isFrozen, soundPieces, whyNotFreeze } from '../../src/core/freeze';
import { audioClip } from '../../src/core/audioClips';
import { makeModule } from '../../src/core/patch';
import { followTrack, makeClip, mixTrack, putClip, renameTrack, sanitizeSong, setTempo, songEnginePatch, songFromPatch, updateInstrument, type Song } from '../../src/core/song';
import { expandSong, compactSong, freshSong } from '../../src/core/songShare';
import { voicePatch } from '../fixtures';

const made = (): Song => { const s = songFromPatch(voicePatch()); return putClip(s, s.tracks[0].id, makeClip(0, 4, [{ pitch: 60, start: 0, length: 1, vel: 1 }])); };
const keyOf = (s: Song) => frozenNeed(frozenPart(s, s.tracks[0])!, 'v1').key;

describe('freezing a track', () => {
  it('is kept with the song, in links too, and takes its instrument out of what the engine plays', () => {
    const s = freezeTrack(made(), made().tracks[0].id, true), id = s.tracks[0].id, on = freezeTrack(s, id, true);
    expect(isFrozen(on.tracks[0])).toBe(true);
    expect(sanitizeSong(JSON.parse(JSON.stringify(on)))!.tracks[0].frozen).toBe(true);
    expect(expandSong(JSON.parse(JSON.stringify(compactSong(on))))!.tracks[0].frozen).toBe(true);
    expect(songEnginePatch(on, new Set([id])).modules).toEqual([]);
    expect(freezeTrack(on, id, false).tracks[0]).not.toHaveProperty('frozen');
  });

  it('is refused where the sound cannot be recorded ahead', () => {
    const s = made(), id = s.tracks[0].id, holding = (type: 'input' | 'looper' | 'return') => updateInstrument(s, id, p => ({ ...p, modules: [...p.modules, makeModule(type)] })).tracks[0];
    expect(whyNotFreeze(s.tracks[0])).toBeNull();
    expect(whyNotFreeze(holding('input'))).toContain('INPUT');
    expect(whyNotFreeze(holding('looper'))).toContain('LOOPER');
    expect(whyNotFreeze(holding('return'))).toContain('effect track');
    expect(whyNotFreeze(followTrack(s, id, false).tracks[0])).toContain('Follow');
  });

  it('needs another recording when what is heard of the instrument changes, and not for its place in the mix', () => {
    const s = made(), id = s.tracks[0].id, key = keyOf(s), knob = s.tracks[0].instrument.modules.find(m => Object.keys(m.params).length)!, k = Object.keys(knob.params)[0];
    const same = [
      mixTrack(s, id, { vol: 0.3, pan: 1, mute: true }), renameTrack(s, id, 'Other'), freshSong(s), { ...s, vol: 0.5, loop: { start: 0, end: 2 }, sections: [{ name: 'A', length: 4 }] },
      putClip(s, id, audioClip(s, 0, { sample: 'smp-1', secs: 1 })), updateInstrument(s, id, p => ({ ...p, name: 'Other', cables: p.cables.map(c => ({ ...c, color: '#123456' })) })),
      { ...s, tracks: s.tracks.map(t => ({ ...t, clips: t.clips.map(c => ({ ...c, lanes: { vol: [[0, 0.5]] as const } })) })) },
    ];
    expect(same.map(keyOf)).toEqual(same.map(() => key));
    const other = [
      setTempo(s, 90), putClip(s, id, makeClip(4, 4)), { ...s, swing: { unit: 0.5, share: 0.6 } },
      updateInstrument(s, id, p => ({ ...p, modules: p.modules.map(m => (m.id === knob.id ? { ...m, params: { ...m.params, [k]: 0.123 } } : m)) })),
      { ...s, tracks: s.tracks.map(t => ({ ...t, clips: t.clips.map(c => ({ ...c, lanes: { bend: [[0, 0.5]] as const } })) })) },
    ];
    expect(new Set([key, ...other.map(keyOf)]).size).toBe(other.length + 1);
  });

  it('has nothing to record in a song without clips, or one too long to keep', () => {
    const s = made();
    expect(frozenPart(songFromPatch(voicePatch()), s.tracks[0])).toBeNull();
    const long = putClip(s, s.tracks[0].id, makeClip(4000, 4));
    expect(frozenPart(long, long.tracks[0])).toBeNull();
  });
});

describe('soundPieces', () => {
  const RATE = 1000, sound = (length: number, ...on: [number, number][]) => { const x = new Float32Array(length); for (const [a, b] of on) x.fill(0.5, a, b); return x; };
  it('leaves out long silence and a second side that is the same, and keeps short rests', () => {
    const x = sound(20_000, [600, 700], [1500, 1600], [9000, 9100]), pieces = soundPieces([x, x.slice()], RATE);
    expect(pieces.map(p => p.channels.length)).toEqual([1, 1]);
    const back = new Float32Array(20_000);
    for (const p of pieces) back.set(p.channels[0], Math.round(p.at * RATE));
    expect(back).toEqual(x);
    expect(soundPieces([x, sound(20_000)], RATE)[0].channels.length).toBe(2);
    expect(soundPieces([sound(5000)], RATE)).toEqual([]);
  });
  it('fades what still sounds at the end', () => {
    const [p] = soundPieces([sound(3000, [0, 3000])], RATE), c = p.channels[0];
    expect([c[2000], c[2750], c[2999]].map(v => +v.toFixed(2))).toEqual([0.5, 0.25, 0]);
  });
});
