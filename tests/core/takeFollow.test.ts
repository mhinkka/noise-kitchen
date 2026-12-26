// Recordings that follow the chords: what they remember of their notes, how these are bent elsewhere in the song, and that moving, splitting, storing and stopping keep that right.
import { describe, expect, it } from 'vitest';
import type { Melody } from '../../src/core/analysis/melody';
import { melodyOf } from '../../src/core/analysis/melody';
import { audioStarting, goesOn, songFitted, type AudioClip, type AudioTake } from '../../src/core/audioClips';
import { withBack, withSemis } from '../../src/core/audioTurn';
import { parseChord, type ChordChange } from '../../src/core/chords';
import { splitClips } from '../../src/core/clipCut';
import { followClips, followWay } from '../../src/core/followClips';
import { asSlot } from '../../src/core/launchGrid';
import { makeTake } from '../../src/core/madeTake';
import { clipOverRecording } from '../../src/core/melodyBeats';
import { withParts } from '../../src/core/sampleParts';
import { putClip, sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { transposeSong } from '../../src/core/songKey';
import { evenMap } from '../../src/core/stretch';
import { heardTake, sameFollow, sanitizeTakeFollow } from '../../src/core/takeFollow';
import { lineValue } from '../../src/core/takeLines';
import { firstSound } from '../../src/core/takeRounds';
import { tuned } from '../../src/core/takeTuning';
import { voicePatch } from '../fixtures';
import { hummed } from './analysis/sounds';

const chords = (...list: [number, string][]): ChordChange[] => list.map(([beat, name]) => ({ ...parseChord(name)!, beat }));
const clip = (start: number, length: number, audio: Partial<AudioTake> = {}): AudioClip => ({ id: 'c', kind: 'audio', start, length, notes: [], audio: { sample: 'smp-a', at: 0, secs: 4, ...audio } });
/** At 60 bpm a beat is a second. C major, then what is given. */
const songOf = (c: AudioClip, row: ChordChange[] = chords([0, 'C'])): Song => { const s: Song = { ...songFromPatch(voicePatch()), bpm: 60, key: { root: 0, scale: 'major' }, chords: row }; return putClip(s, s.tracks[0].id, c); };
/** C, E, G and A, a second each. */
const sung = (...pitches: number[]): Melody => ({ tuning: 0, slides: 0, heard: 4, notes: pitches.map((p, i) => ({ at: i, secs: 0.9, pitch: Math.round(p), sung: p, vel: 1, sure: true })) });
const melody = sung(60, 64, 67, 69), follow = (s: Song, way: 'shape' | 'near' | null = 'shape', m: Melody | null = melody) => followClips(s, s.tracks[0].clips.map(c => c.id), way, () => m);
const own = (s: Song, i = 0) => s.tracks[0].clips[i] as AudioClip;
/** How far the notes of a clip are bent, at some seconds of its sample, where it lies in the song. */
const bent = (s: Song, c = own(s), secs = [0.5, 1.5, 2.5, 3.5]) => { const { bends } = heardTake(c.audio, s, firstSound(s, c.start, c.audio), s); return secs.map(x => (bends ? +lineValue(bends, x).toFixed(2) || 0 : 0)); };
const moved = (s: Song, start: number, c = own(s)) => putClip(s, s.tracks[0].id, { ...c, start });

describe('a recording that follows the chords', () => {
  it('sounds as before where it was sung, and is bent to other chords, in either way', () => {
    const row = chords([0, 'C'], [8, 'F'], [12, 'Am'], [16, 'Cm']);
    const s = follow(songOf(clip(0, 4), row));
    expect(followWay(own(s))).toBe('shape');
    expect(bent(s)).toEqual([0, 0, 0, 0]);
    expect(audioStarting(s.tracks[0].clips, 0, 1, s, true, s)[0].fitted).toBeUndefined();
    expect(bent(moved(s, 8))).toEqual([5, 5, 5, 5]);
    expect(bent(moved(s, 16)).slice(0, 3)).toEqual([0, -1, 0]);
    const near = follow(s, 'near');
    // C stays, E goes to F, and A, which F has too, stays
    expect(bent(moved(near, 8)).filter((_, i) => i !== 2)).toEqual([0, 1, 0]);
    for (const by of bent(moved(near, 8))) expect(Math.abs(by)).toBeLessThanOrEqual(2);
    // Changed back, it is as it was
    expect(bent({ ...moved(s, 8), chords: chords([0, 'C']) })).toEqual([0, 0, 0, 0]);
  });

  it('bends a held phrase over several chords note by note, and each round of a repeating clip to its own', () => {
    const s = { ...follow(songOf(clip(0, 4))), chords: chords([0, 'C'], [2, 'G']) };
    expect(bent(s)).toEqual([0, 0, -5, -5]);
    const loop = { ...follow(songOf(clip(0, 12, {}), chords([0, 'C'], [4, 'D'], [8, 'C']))) }, round = putClip(loop, loop.tracks[0].id, { ...own(loop), loop: 4 });
    expect(songFitted(round)).toHaveLength(1);
    const keys = audioStarting(round.tracks[0].clips, 0, 12, round, true, round).map(p => p.fitted?.key);
    expect(keys[0]).toBeUndefined();
    expect(keys[1]).toBe(songFitted(round)[0].key);
    expect(keys[2]).toBeUndefined();
  });

  it('keeps its notes through splitting, turning round and transposing', () => {
    const s = follow(songOf(clip(0, 4))), cut = splitClips(s, ['c'], 2).song, [a, b] = cut.tracks[0].clips as AudioClip[];
    expect(goesOn(a, b, cut)).toBe(true);
    const g = chords([0, 'C'], [2, 'G']);
    expect(bent({ ...cut, chords: g }, b)).toEqual([0, 0, -5, -5]);
    const back = withBack(own(s), true, s) as AudioClip;
    expect(bent({ ...s, chords: g }, back)).toEqual([-5, -5, 0, 0]);
    expect(bent({ ...s, chords: g }, withSemis(own(s), 3) as AudioClip)).toEqual([0, 0, -5, -5]);
    // One transposed before follows as it is heard: E♭ is no note of C major, so F minor is its chord
    const low = follow(songOf(clip(0, 4, { semis: 5 }), chords([0, 'F'], [8, 'G'])));
    expect(own(low).audio.follow!.notes.map(n => n[2])).toEqual([65, 69, 72, 74]);
    expect(bent(moved(low, 8)).slice(0, 3)).toEqual([2, 2, 2]);
  });

  it('adds to what is painted, and is put in tune by the chords it was sung over', () => {
    const painted = follow(songOf(clip(0, 4, { bends: [[1, 0], [1, 0.4], [1.9, 0.4], [1.9, 0]] })));
    expect(bent({ ...painted, chords: chords([0, 'D']) }).map(x => +x.toFixed(1))).toEqual([2, 2.4, 2, 2]);
    const off = sung(60.3, 64.2, 66.7, 69.1), away = { ...follow(songOf(clip(0, 4)), 'shape', off), chords: chords([0, 'D']) };
    const right = tuned(away, ['c'], () => off, { to: 'chords', strength: 1 }).song;
    expect(own(right).audio.bends!.length).toBeGreaterThan(3);
    // A over C is sixth: the nearest note of C major's chord is G, and it is remembered as that
    expect(own(right).audio.follow!.notes.map(n => n[2])).toEqual([60, 64, 67, 67]);
    expect(bent(right).map((x, i) => +(off.notes[i].sung + x).toFixed(1))).toEqual([62, 66, 69, 69]);
    expect(tuned(right, ['c'], () => off, { to: 'chords', strength: 1 }).same).toBe(true);
  });

  it('stops as it is heard: with the bends painted, or a clip for each round where they differ', () => {
    const s = { ...follow(songOf(clip(0, 4))), chords: chords([0, 'D']) }, plain = follow(s, null);
    expect(own(plain).audio.follow).toBeUndefined();
    expect(bent(plain)).toEqual(bent(s));
    const same = songOf(clip(0, 4));
    expect(own(follow(follow(same), null))).toEqual(own(same));
    const row = chords([0, 'C'], [4, 'D']), loop = putClip(s, s.tracks[0].id, { ...own(s), length: 8, loop: 4, audio: { ...own(s).audio, fadeIn: 1, fadeOut: 1 } }), two = follow({ ...loop, chords: row }, null);
    expect(two.tracks[0].clips.map(c => [c.start, c.length, c.loop, c.audio!.fadeIn, c.audio!.fadeOut])).toEqual([[0, 4, undefined, 1, undefined], [4, 4, undefined, undefined, 1]]);
    expect([bent(two, own(two)), bent(two, own(two, 1))]).toEqual([[0, 0, 0, 0], [2, 2, 2, 2]]);
    const slot = asSlot(s, own(s)) as AudioClip;
    expect([slot.audio.follow, lineValue(slot.audio.bends, 0.5)]).toEqual([undefined, 2]);
  });

  it('goes on where nothing can be followed, or no chord is, as it was', () => {
    const s = songOf(clip(0, 4));
    expect(follow(s, 'near', null)).toBe(s);
    const none = songOf(clip(0, 4), chords([8, 'C']));
    expect(follow(none)).toBe(none);
    const late = follow(songOf(clip(0, 4), chords([2, 'C'])));
    expect(bent({ ...late, chords: chords([0, 'D']) })).toEqual([0, 0, 2, 2]);
  });

  it('is kept by storage, by files with only the parts needed, and by a song transposed', () => {
    const s = follow(songOf(clip(0, 4))), read = sanitizeSong(JSON.parse(JSON.stringify(s)))!;
    expect(sameFollow(own(read).audio.follow, own(s).audio.follow)).toBe(true);
    expect(sanitizeTakeFollow({ way: 'shape', over: [{ root: 0, kind: 'maj' }], notes: [[0, 1, 60, 1], [0, -1, 60, 0], 'x', [1, 1, 200, 0]] })).toBeUndefined();
    const part = withParts(putClip(s, s.tracks[0].id, { ...own(s), start: 0, length: 2, audio: { ...own(s).audio, at: -2 } }), new Map([['smp-a', [{ id: 'smp-b', from: 1.5, to: 4 }]]]));
    expect(own(part).audio.follow!.notes.map(n => [n[0], n[2]])).toEqual([[0, 64], [0.5, 67], [1.5, 69]]);
    expect(bent(transposeSong(s, 2))).toEqual([2, 2, 2, 2]);
  });

  it('gives the melody as it is heard, also from the sound that is made', () => {
    const RATE = 24000, x = hummed([[60, 0.7], [64, 0.7], [67, 0.8]], {}, RATE), secs = x.length / RATE, first = melodyOf(x, RATE)!;
    const s = { ...follow(songOf(clip(0, 4, { secs })), 'shape', first), chords: chords([0, 'Dm']) };
    expect(clipOverRecording(own(s), first, s)!.notes.map(n => n.pitch)).toEqual([62, 65, 69]);
    const { bends } = heardTake(own(s).audio, s, 0, s), [y] = makeTake({ channels: [x], rate: RATE, map: evenMap(secs, 1), secs, bends });
    expect(melodyOf(y, RATE)!.notes.map(n => n.pitch)).toEqual([62, 65, 69]);
  });
});
