// The song model: making a song from a rack, changing its tracks and clips, the patch the engine plays
// for it, and checking songs read back from storage.
import { describe, expect, it } from 'vitest';
import { enginePatch } from '../../src/core/bypass';
import { freshIds } from '../../src/core/patch';
import {
  activeLoop, addTrack, barCount, colorTrack, duplicateTrack, engineId, followsSong, loopSong, makeClip, MAX_BPM, MIN_CLIP_LOOP, MIN_LENGTH, mixTrack, moveTrack, putClip,
  removeClips, removeLoop, withLoopLeft, removeTrack, renameTrack, swapInstrument, repeatClip, restoreSong, sanitizeSong, songEnd, soloOnly, songEnginePatch, songFromPatch, toggleLoop, trackLevels, trackName, trackOf, trackToShow,
  updateInstrument, updateInstruments, type Song, isOtherSong,
} from '../../src/core/song';
import { freshSong } from '../../src/core/songShare';
import { makeSub } from '../../src/core/subpatch';
import type { Patch } from '../../src/core/types';
import { PRESETS } from '../../src/presets';
import { ids, voicePatch, wires } from '../fixtures';

const named = (name: string): Patch => ({ ...voicePatch(), name });
/** A song of three tracks, named A, B and C. */
const three = () => addTrack(addTrack(songFromPatch(named('A')), named('B')), named('C'));
const names = (s: Song) => s.tracks.map(trackName);
/** A copy as it would come back from storage. */
const stored = <T>(x: T): unknown => JSON.parse(JSON.stringify(x));

describe('barCount', () => {
  it('counts to the end of the bar the last clip ends in, and is 0 without clips', () => {
    const s = songFromPatch(named('A')), at = (start: number, length: number) => putClip(s, s.tracks[0].id, makeClip(start, length));
    expect(barCount(s)).toBe(0);
    expect([barCount(at(0, 4)), barCount(at(4, 5)), barCount({ ...at(0, 6), beatsPerBar: 3 })]).toEqual([1, 3, 2]);
  });
});

describe('songFromPatch', () => {
  it('makes the rack, unchanged, the instrument of the only track, named after it', () => {
    const p = named('Mine'), s = songFromPatch(p);
    expect(s.tracks).toHaveLength(1);
    expect(s.tracks[0].instrument).toBe(p);
    expect(trackName(s.tracks[0])).toBe('Mine');
  });
});

describe('restoreSong', () => {
  it('prefers the saved song', () => {
    const s = three();
    expect(restoreSong(stored(s), stored(named('Old')))).toEqual(s);
  });

  it('makes a song of the rack saved before there were songs, keeping all of it', () => {
    const p: Patch = { ...named('Old'), desc: 'A voice.', category: 'Bass' };
    for (const missing of [null, undefined, 'broken']) expect(restoreSong(missing, stored(p))?.tracks.map(t => t.instrument)).toEqual([p]);
  });

  it('gives null when neither can be read', () => {
    expect(restoreSong(null, null)).toBeNull();
  });
});

describe('tracks', () => {
  it('are added last, each with its own copy of the instrument', () => {
    const p = named('Same'), s = addTrack(songFromPatch(p), p);
    expect(wires(s.tracks[1].instrument)).toHaveLength(wires(p).length);
    expect(ids(s.tracks[1].instrument).filter(id => ids(p).includes(id))).toEqual([]);
    expect(s.tracks[1].color).not.toBe(s.tracks[0].color);
  });

  it('are removed, renamed and reordered, leaving the song they came from untouched', () => {
    const s = three(), [a, b] = s.tracks;
    expect(names(removeTrack(s, b.id))).toEqual(['A', 'C']);
    expect(names(renameTrack(s, b.id, 'Bass'))).toEqual(['A', 'Bass', 'C']);
    expect(renameTrack(renameTrack(s, b.id, 'Bass'), b.id, ' ')).toEqual(s); // blank: its instrument's name again
    expect(names(moveTrack(s, a.id, 2))).toEqual(['B', 'C', 'A']);
    expect(names(moveTrack(s, a.id, 99))).toEqual(['B', 'C', 'A']);
    expect(names(moveTrack(s, b.id, -1))).toEqual(['B', 'A', 'C']);
    expect(names(s)).toEqual(['A', 'B', 'C']);
  });

  it('always leave one: an empty track takes the place of the last', () => {
    const s = mixTrack(songFromPatch(named('A')), 'none', {}), [a] = s.tracks, t = removeTrack(mixTrack(s, a.id, { vol: 0.2, mute: true }), a.id, ['#123456']);
    expect(t.tracks).toHaveLength(1);
    expect(t.tracks[0]).toMatchObject({ color: '#123456', instrument: { modules: [], cables: [] }, clips: [], vol: 1, pan: 0 });
    expect(t.tracks[0].id).not.toBe(a.id);
    expect(t.tracks[0].mute).toBeUndefined();
    expect(removeTrack(s, 'none')).toBe(s);
    expect(removeTrack(t, t.tracks[0].id)).toBe(t); // again and again
  });

  it('take the colours of a palette in turn', () => {
    const palette = ['#111111', '#222222'], p = named('A');
    expect(addTrack(addTrack(songFromPatch(p, palette), p, palette), p, palette).tracks.map(t => t.color)).toEqual(['#111111', '#222222', '#111111']);
  });

  it('go by the name of the instrument loaded into them, unless named', () => {
    const s = three(), [a, b] = s.tracks, loaded = (x: Song) => updateInstruments(x, p => ({ ...p, name: 'New' }));
    expect(names(loaded(renameTrack(s, b.id, 'Bass')))).toEqual(['New', 'Bass', 'New']);
    expect(updateInstruments(s, p => p)).toBe(s);
    expect(trackName(a)).toBe('A');
  });

  it('keep their place in the mix in range, with no trace of switches turned off again', () => {
    const s = three(), id = s.tracks[0].id;
    expect(mixTrack(s, id, { vol: 9, pan: -9, mute: true }).tracks[0]).toMatchObject({ vol: 2, pan: -1, mute: true });
    expect(mixTrack(mixTrack(s, id, { solo: true, off: true }), id, { solo: false, off: false })).toEqual(s);
  });

  it('have their instrument changed without touching the others', () => {
    const s = three(), b = s.tracks[1];
    const next = updateInstrument(s, b.id, p => ({ ...p, cables: [] }));
    expect(next.tracks[1].instrument.cables).toEqual([]);
    expect(next.tracks[0]).toBe(s.tracks[0]);
    expect(next.tracks[2]).toBe(s.tracks[2]);
  });

  it('give the same song back when nothing changed', () => {
    const s = three();
    expect(updateInstrument(s, s.tracks[0].id, p => p)).toBe(s);
    expect(updateInstrument(s, 'nope', () => voicePatch())).toBe(s);
    expect(moveTrack(s, 'nope', 0)).toBe(s);
  });

  it('follow the song unless switched off', () => {
    const t = three().tracks[0];
    expect([followsSong(t), followsSong({ ...t, follow: true }), followsSong({ ...t, follow: false })]).toEqual([true, true, false]);
  });
});

describe('trackToShow', () => {
  const touch = (s: Song, i: number) => updateInstrument(s, s.tracks[i].id, p => ({ ...p, cables: [] }));

  it('is the track an undo changed, when it was not the one on show', () => {
    const s = three(), [a, b] = s.tracks;
    expect(trackToShow(touch(s, 1), s, a.id)).toBe(b.id);
    expect(trackToShow(touch(s, 0), s, a.id)).toBe(a.id);
    expect(trackToShow(touch(touch(s, 0), 1), s, b.id)).toBe(b.id);
  });

  it('is a track that came back, and stays put for a change to the mix', () => {
    const s = three(), [a, b] = s.tracks;
    expect(trackToShow(removeTrack(s, b.id), s, a.id)).toBe(b.id);
    expect(trackToShow(mixTrack(s, b.id, { mute: true }), s, a.id)).toBe(a.id);
  });
});

describe('clips', () => {
  const note = { pitch: 60, start: 0, length: 1, vel: 0.5 };
  /** The three tracks, with a clip on the first. */
  const withClip = () => { const s = three(); return putClip(s, s.tracks[0].id, makeClip(4, 8, [note])); };

  it('are added in range', () => {
    const s = three(), t = putClip(s, s.tracks[0].id, makeClip(-3, 0)).tracks[0];
    expect(t.clips).toMatchObject([{ kind: 'notes', start: 0, length: MIN_LENGTH, notes: [] }]);
  });

  it('move along their track and to another, keeping their id and notes', () => {
    const s = withClip(), clip = s.tracks[0].clips[0];
    expect(putClip(s, s.tracks[0].id, { ...clip, start: 16 }).tracks[0].clips).toEqual([{ ...clip, start: 16 }]);
    const over = putClip(s, s.tracks[2].id, { ...clip, start: 2 });
    expect(over.tracks.map(t => t.clips)).toEqual([[], [], [{ ...clip, start: 2 }]]);
    expect(putClip(s, 'nope', { ...clip, start: 2 })).toBe(s);
    expect(putClip(s, s.tracks[0].id, clip)).toBe(s);
  });

  it('are removed', () => {
    const s = withClip();
    expect(removeClips(s, [s.tracks[0].clips[0].id]).tracks[0].clips).toEqual([]);
    expect(removeClips(s, ['nope'])).toBe(s);
  });

  it('repeat what they play when asked, and stop again', () => {
    const clip = makeClip(4, 8), loud = repeatClip(clip, true);
    expect(loud).toEqual({ ...clip, loop: 8 });
    expect(repeatClip(loud, false)).toEqual(clip);
    expect(repeatClip(makeClip(0, 0.1), true).loop).toBe(MIN_CLIP_LOOP);
  });

  it('say where the song ends', () => {
    expect(songEnd(three())).toBe(0);
    expect(songEnd(withClip())).toBe(12);
  });
});

describe('duplicating and colouring tracks', () => {
  it('puts an independent copy right after the track', () => {
    const s = three(), a = s.tracks[0];
    const full = mixTrack(putClip(s, a.id, makeClip(0, 4)), a.id, { mute: true, vol: 0.5 }), t = duplicateTrack(full, a.id);
    expect(names(t)).toEqual(['A', 'A', 'B', 'C']);
    const [from, copy] = t.tracks;
    expect(copy).toMatchObject({ mute: true, vol: 0.5, clips: [{ start: 0, length: 4 }] });
    expect(copy.id).not.toBe(from.id);
    expect(copy.clips[0].id).not.toBe(from.clips[0].id);
    expect(copy.instrument.modules.some(m => from.instrument.modules.some(x => x.id === m.id))).toBe(false);
    expect(duplicateTrack(s, 'nope')).toBe(s);
  });

  it('changes the colour', () => {
    const s = three(), id = s.tracks[1].id;
    expect(colorTrack(s, id, '#123456').tracks[1].color).toBe('#123456');
    expect(colorTrack(s, id, s.tracks[1].color)).toBe(s);
  });
});

describe('the loop of the song', () => {
  it('is set, and refused when it is no stretch', () => {
    const s = loopSong(three(), 4, 8);
    expect(s.loop).toEqual({ start: 4, end: 8 });
    expect(loopSong(s, 8, 8)).toBe(s);
  });

  it('keeps its stretch while it is off', () => {
    const s = loopSong(three(), 4, 8), off = toggleLoop(s);
    expect([activeLoop(s), activeLoop(off), off.loop]).toEqual([{ start: 4, end: 8 }, undefined, { start: 4, end: 8, off: true }]);
    expect(toggleLoop(off).loop).toEqual({ start: 4, end: 8 });
    expect(sanitizeSong(stored(off))).toEqual(off);
  });

  it('can be taken away', () => {
    const s = three();
    expect(removeLoop(loopSong(s, 4, 8))).toEqual(s);
    expect(removeLoop(s)).toBe(s);
    const on = loopSong(s, 4, 8), off = toggleLoop(on);
    expect([4, 6, 8].map(b => withLoopLeft(on, b))).toEqual([on, on, on]);
    expect([3, 9].map(b => withLoopLeft(on, b).loop)).toEqual([undefined, undefined]);
    expect(withLoopLeft(off, 9)).toBe(off);
  });

  it('starts as the whole song in full bars, or four bars when it is empty', () => {
    const s = three();
    expect(toggleLoop(s).loop).toEqual({ start: 0, end: 16 });
    expect(toggleLoop(putClip(s, s.tracks[0].id, makeClip(16, 5))).loop).toEqual({ start: 0, end: 24 });
  });
});

describe('songEnginePatch', () => {
  it('plays the same modules and cables as the rack did, for every example instrument', () => {
    for (const { patch } of PRESETS) {
      const s = songFromPatch(patch), got = songEnginePatch(s), want = enginePatch(patch);
      const id = (x: string) => engineId(s.tracks[0].id, x);
      expect(got.modules).toEqual(want.modules.map(m => ({ ...m, id: id(m.id) })));
      expect(got.cables).toEqual(want.cables.map(c => ({ ...c, id: id(c.id), from: { ...c.from, m: id(c.from.m) }, to: { ...c.to, m: id(c.to.m) } })));
    }
  });

  it('keeps tracks with identical instruments apart, sub-patches included', () => {
    const p = makeSub(voicePatch(), ['vcf', 'env', 'vca'], 'AMP', 'amp');
    const one = songFromPatch(p), two = { ...one, tracks: [...one.tracks, ...songFromPatch(p).tracks] };
    const e = songEnginePatch(two), all = new Set(ids(e));
    expect(all.size).toBe(voicePatch().modules.length * 2);
    expect(new Set(e.cables.map(c => c.id)).size).toBe(e.cables.length);
    for (const c of e.cables) {
      expect(all.has(c.from.m) && all.has(c.to.m)).toBe(true);
      expect(c.from.m.split('|')[0]).toBe(c.to.m.split('|')[0]);
    }
  });

  it('keeps module ids when other tracks come, go or move', () => {
    const s = three(), b = s.tracks[1];
    const ofB = (x: Song) => ids(songEnginePatch(x)).filter(id => id.startsWith(b.id));
    expect(ofB(moveTrack(removeTrack(s, s.tracks[0].id), b.id, 1))).toEqual(ofB(s));
  });

  it('uses no ":" in ids, which the engine puts between a module and its port', () => {
    expect(ids(songEnginePatch(three())).filter(id => id.includes(':'))).toEqual([]);
  });
});

describe('trackLevels', () => {
  /** The gains of tracks A, B and C with these settings. */
  const gains = (...over: Partial<Song['tracks'][number]>[]) => {
    const s = three();
    return trackLevels({ ...s, tracks: s.tracks.map((t, i) => ({ ...t, vol: 0.5, ...over[i] })) }).map(l => l.gain);
  };

  it('are the volumes, with muted tracks silent', () => {
    expect(gains()).toEqual([0.5, 0.5, 0.5]);
    expect(gains({ mute: true }, { vol: 1.5 })).toEqual([0, 1.5, 0.5]);
  });

  it('silence every track but the soloed ones, and a muted one even when soloed', () => {
    expect(gains({ solo: true })).toEqual([0.5, 0, 0]);
    expect(gains({ solo: true, mute: true }, { solo: true })).toEqual([0, 0.5, 0]);
  });

  it('solo one track in place of all others', () => {
    const s = three(), [a, b, c] = s.tracks.map(t => t.id), some = mixTrack(mixTrack(s, a, { solo: true }), b, { solo: true });
    expect(soloOnly(some, c).tracks.map(t => !!t.solo)).toEqual([false, false, true]);
    expect(soloOnly(some, b).tracks.map(t => !!t.solo)).toEqual([false, true, false]);
  });

  it('take no notice of the solo of a track switched off', () => {
    expect(gains({ solo: true, off: true })).toEqual([0.5, 0.5, 0.5]);
  });
});

describe('a track switched off', () => {
  it('leaves its modules out of the engine, and the others as they were', () => {
    const s = three(), [a, b] = s.tracks;
    const off = { ...s, tracks: s.tracks.map(t => (t === a ? { ...t, off: true } : t)) };
    const left = ids(songEnginePatch(off));
    expect(left).toEqual(ids(songEnginePatch(s)).filter(id => trackOf(id) !== a.id));
    expect(left.some(id => trackOf(id) === b.id)).toBe(true);
  });

  it('is told by the engine id, which names the track', () => {
    expect([trackOf(engineId('t1', 'sub/vco')), trackOf('vco')]).toEqual(['t1', undefined]);
  });
});

describe('sanitizeSong', () => {
  it('keeps a whole song as it was', () => {
    const base = three();
    const s: Song = {
      ...putClip(base, base.tracks[0].id, { ...makeClip(1.5, 4, [{ pitch: 64, start: -0.25, length: 0.5, vel: 0.9 }]), loop: 2 }),
      name: 'Song', bpm: 97.5, beatsPerBar: 3, loop: { start: 0, end: 12 },
    };
    s.tracks[1] = { ...s.tracks[1], mute: true, solo: true, off: true, follow: false, vol: 0.5, pan: -0.25 };
    expect(sanitizeSong(stored(s))).toEqual(s);
  });

  it('gives a song with no tracks an empty one, and refuses what is not a song', () => {
    expect(sanitizeSong({ tracks: [] })).toMatchObject({ tracks: [{ instrument: { modules: [], cables: [] }, clips: [], vol: 1 }], bpm: 120, beatsPerBar: 4 });
    for (const x of [null, 5, 'song', [], {}, { tracks: 'x' }, stored(voicePatch())]) expect(sanitizeSong(x)).toBeNull();
  });

  it('brings numbers into range and fills in missing ones', () => {
    const s = sanitizeSong({ bpm: 9999, beatsPerBar: 'x', loop: { start: 8, end: 4 }, tracks: [{ vol: -1, pan: 7, color: 'red;}', instrument: voicePatch() }] })!;
    expect([s.bpm, s.beatsPerBar, s.loop]).toEqual([MAX_BPM, 4, undefined]);
    expect(s.tracks[0]).toMatchObject({ vol: 0, pan: 1, color: expect.stringMatching(/^#[0-9a-f]{6}$/) });
  });

  it('drops bad clips and notes, and clips of an unknown kind', () => {
    const clip = (over: object) => ({ id: 'c', kind: 'notes', start: 0, length: 4, notes: [], ...over });
    const s = sanitizeSong({ tracks: [{ instrument: voicePatch(), clips: [
      clip({ notes: [{ pitch: 200, start: -1, length: 1 }, { pitch: 'C4', start: 0, length: 1 }, { pitch: 60, start: 0, length: 0 }, null] }),
      clip({ kind: 'audio' }), clip({ start: null }), clip({ length: 0 }), 7,
    ] }] })!;
    expect(s.tracks[0].clips).toEqual([clip({ notes: [{ pitch: 127, start: -1, length: 1, vel: 0.8 }] })]);
  });

  it('gives tracks and clips their own ids where they are missing, repeated or malformed', () => {
    const t = { id: 'same', instrument: voicePatch(), clips: [{ id: 'c', kind: 'notes', start: 0, length: 1 }] };
    const s = sanitizeSong({ tracks: [t, t, { ...t, id: 'a|b' }, { ...t, id: undefined }] })!;
    expect(s.tracks[0].id).toBe('same');
    expect(new Set(s.tracks.map(x => x.id)).size).toBe(4);
    expect(s.tracks.some(x => x.id.includes('|'))).toBe(false);
    expect(new Set(s.tracks.flatMap(x => x.clips.map(c => c.id))).size).toBe(4);
  });

  it('checks instruments as racks are, and keeps the clips of a track whose instrument is broken', () => {
    const p = freshIds(voicePatch());
    const bad = { ...p, cables: [...p.cables, { id: 'x', from: { m: 'nope', p: 'out' }, to: { m: 'nope', p: 'in' }, color: '#fff' }] };
    const clips = [{ id: 'c', kind: 'notes', start: 0, length: 1, notes: [] }];
    const s = sanitizeSong({ tracks: [{ instrument: bad }, { instrument: 'gone', clips }] })!;
    expect(s.tracks[0].instrument).toEqual(p);
    expect(s.tracks[1]).toMatchObject({ instrument: { modules: [], cables: [] }, clips });
  });
});

it('gives a track another instrument, and keeps a name of its own unless it was only that of the old one', () => {
  const s = songFromPatch({ modules: [], cables: [], name: 'Old' }), id = s.tracks[0].id, next = { modules: [], cables: [], name: 'New' };
  const swapped = (name: string) => swapInstrument(mixTrack(renameTrack(s, id, name), id, { vol: 0.4 }), id, next).tracks[0];
  expect([swapped('Bass line').name, swapped('Old').name, swapped('').name, swapped('Old').vol]).toEqual(['Bass line', undefined, undefined, 0.4]);
  expect(swapped('Old').instrument).toBe(next);
});

describe('isOtherSong', () => {
  const song = songFromPatch(voicePatch());
  it('tells a song opened from one edited', () => {
    expect(isOtherSong(song, song)).toBe(false);
    expect(isOtherSong(song, { ...song, bpm: 90 })).toBe(false);
    expect(isOtherSong(song, { ...song, tracks: [...freshSong(song).tracks, ...song.tracks] })).toBe(false);
    expect(isOtherSong(song, freshSong(song))).toBe(true); // also the same song opened again
  });
});
