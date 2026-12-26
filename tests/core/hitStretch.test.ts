// Stretching recordings between their hits: the hits come to the grid, the clip stays whole, and cut pieces go on into each other.
import { describe, expect, it } from 'vitest';
import { audioStarting, isAudioClip, sanitizeTake, songFitted, type AudioClip, type AudioTake } from '../../src/core/audioClips';
import { fittedAt, paceOf, shownOf, stretchedTo, withBpm } from '../../src/core/audioTime';
import { withBack } from '../../src/core/audioTurn';
import { cutAtAll, hitPlaces, putOnBeat } from '../../src/core/hits';
import { stretchToGrid } from '../../src/core/hitStretch';
import { makeTake } from '../../src/core/madeTake';
import { findHits } from '../../src/core/onsets';
import { putClip, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { secondsBetween } from '../../src/core/songTime';
import { rejoin } from '../../src/core/takePicking';
import { firstSound } from '../../src/core/takeRounds';
import { voicePatch } from '../fixtures';

/** Hits played loosely around the beats of a song at 60 bpm. */
const AT = [0, 1.1, 1.9, 3.2, 4], HITS = AT.map(at => ({ at, strength: 1 })), known = () => HITS;
const clip = (start: number, length: number, audio: Partial<AudioTake> = {}, more: Partial<Clip> = {}): AudioClip =>
  ({ id: `a${start}`, kind: 'audio', start, length, notes: [], audio: { sample: 'smp-one', at: 0, secs: 6, ...audio }, ...more }) as AudioClip;
const songOf = (clips: readonly Clip[], more: Partial<Song> = {}): Song => { const s = { ...songFromPatch(voicePatch()), bpm: 60, ...more }; return clips.reduce((x, c) => putClip(x, s.tracks[0].id, c), s); };
const row = (s: Song) => s.tracks[0].clips.filter(isAudioClip).sort((a, b) => a.start - b.start);
const stretched = (clips: readonly Clip[], grid = 1, more: Partial<Song> = {}) => { const s = songOf(clips, more); return stretchToGrid(s, clips.map(c => c.id), known, grid); };
/** The beats where the hits of a clip are heard. */
const heard = (c: AudioClip, s: Song) => {
  const first = firstSound(s, c.start, c.audio), pace = paceOf(s, c.audio, first);
  return AT.map(at => (c.audio.back ? c.audio.secs - at : at)).map(at => { let b = first; while (secondsBetween(pace, first, b) < at - 1e-4) b += 0.001; return +b.toFixed(2); });
};

describe('stretching between hits', () => {
  it('brings each hit to the grid and leaves the ends of the clip where they are', () => {
    const s = stretched([clip(4, 6)]), [c] = row(s);
    expect([c.start, c.length]).toEqual([4, 6]);
    expect(heard(c, s)).toEqual([4, 5, 6, 7, 8]);
    expect(stretchToGrid(s, [c.id], known, 1)).toBe(s);
    expect(stretchToGrid(s, [c.id], known, 0)).toBe(s);
  });

  it('moves a clip that begins with a hit to the grid, and keeps what was trimmed away', () => {
    const s = stretched([clip(4.1, 2.9, { at: -1.1 })]), [c] = row(s);
    expect(c.start).toBe(4);
    expect(heard(c, s).slice(1, 4)).toEqual([4, 5, 6]);
    expect(c.start + c.length).toBeCloseTo(7, 6);
    expect(heard(c, s)[0]).toBeCloseTo(2.9, 1);
  });

  it('leaves out a hit that would come to the place of a stronger one', () => {
    const s = songOf([clip(0, 4)]), hits = [{ at: 0, strength: 1 }, { at: 1.8, strength: 0.3 }, { at: 2.1, strength: 1 }];
    const [c] = row(stretchToGrid(s, ['a0'], () => hits, 1));
    expect(c.audio.paces!.map(p => +p.beat.toFixed(3))).toEqual([0, 2, 4]);
  });

  it('has nothing left to do once it is done, however the hits lie', () => {
    for (let k = 1; k <= 40; k++) {
      const hits = Array.from({ length: 14 }, (_, i) => ({ at: (i * 0.41 + ((k * (i + 3) * 37) % 100) / 260) % 6, strength: ((k * (i + 1) * 13) % 10) / 10 + 0.05 })).sort((a, b) => a.at - b.at);
      const s = stretchToGrid(songOf([clip(k % 3 ? 4 : 4.1, 6)]), row(songOf([clip(k % 3 ? 4 : 4.1, 6)])).map(c => c.id), () => hits, 0.5);
      expect(stretchToGrid(s, row(s).map(c => c.id), () => hits, 0.5)).toBe(s);
    }
  });

  it('leaves nothing to do for the beat when it is split at its hits afterwards', () => {
    const s = stretched([clip(4, 6)]), [c] = row(s), cut = cutAtAll(s, [{ id: c.id, beats: hitPlaces(c, s, HITS).map(p => p.beat) }]).song, ids = row(cut).map(p => p.id);
    expect(ids).toHaveLength(5);
    expect(putOnBeat(cut, ids, 1)).toBe(cut);
    expect(stretchToGrid(cut, ids, known, 1)).toBe(cut);
  });

  it('stretches cut pieces up to each other, which then play without a gap or an edge', () => {
    const whole = clip(4, 6), cut = cutAtAll(songOf([whole]), [{ id: whole.id, beats: hitPlaces(whole, { bpm: 60 }, HITS).map(p => p.beat) }]).song;
    const s = stretchToGrid(cut, row(cut).map(c => c.id), known, 1), all = row(s);
    expect(all.map(c => [c.start, c.start + c.length].map(x => +x.toFixed(2)))).toEqual([[4, 5], [5, 6], [6, 7], [7, 8], [8, 10]]);
    const pieces = audioStarting(all, 0, 12, s, false);
    expect(pieces.slice(1).every(p => p.joinIn) && pieces.slice(0, -1).every(p => p.joinOut)).toBe(true);
  });

  it('keeps to the round of a repeating clip, and to the tempo changes of the song', () => {
    const s = stretched([clip(0, 12, {}, { loop: 6 })]), [c] = row(s);
    expect([c.length, c.loop, songFitted(s).length]).toEqual([12, 6, 1]);
    expect(heard(c, s)).toEqual([0, 1, 2, 3, 4]);
    const t = stretched([clip(0, 6)], 1, { tempos: [{ beat: 2, bpm: 90 }] }), [d] = row(t), f = fittedAt(t, 0, d.audio)!;
    const at = (secs: number) => { const i = f.map.findIndex(p => p[0] >= secs - 1e-6); return f.map[i]; };
    expect(at(1.1)[1]).toBeCloseTo(1, 5);
    expect(f.map.every((p, i) => !i || (p[0] > f.map[i - 1][0] && p[1] > f.map[i - 1][1]))).toBe(true);
  });

  it('plays the same when split, joined again, turned round twice, and read back', () => {
    const s = stretched([clip(4, 6)]), [c] = row(s), cut = row(cutAtAll(s, [{ id: c.id, beats: [6.5] }]).song);
    expect(cut.map(p => heard(p, s))).toEqual([heard(c, s), heard(c, s)]);
    expect(rejoin(cut)).toHaveLength(1);
    const back = withBack(c, true, s) as AudioClip, again = withBack(back, false, s) as AudioClip;
    expect(heard(back, s)).toEqual([10, 9, 8, 7, 6]);
    expect(heard(again, s)).toEqual(heard(c, s));
    expect(sanitizeTake(JSON.parse(JSON.stringify(c.audio)))).toEqual(c.audio);
    expect(sanitizeTake({ ...c.audio, paces: [{ beat: 1, bpm: 60 }] })!.paces).toBeUndefined();
  });

  it('goes slower or faster as a whole, and at its own speed again as it was recorded', () => {
    const s = stretched([clip(4, 6)]), [c] = row(s), half = withBpm(c, 120, s) as AudioClip;
    expect(shownOf(c, s)!.bpm).toBeCloseTo(60, 6);
    expect(half.length).toBeCloseTo(12, 5);
    expect(heard(half, s)).toEqual([4, 6, 8, 10, 12]);
    expect(heard(stretchedTo(c, 'end', 16, s, 0.1) as AudioClip, s)).toEqual([4, 6, 8, 10, 12]);
    const own = withBpm(c, undefined, s) as AudioClip;
    expect([own.audio.paces, own.audio.bpm]).toEqual([undefined, undefined]);
    expect(heard(own, s)).toEqual(AT.map(at => 4 + at));
  });

  it('has the hits in the sound made exactly there', () => {
    const rate = 16000, x = new Float32Array(rate * 6);
    for (const at of AT.slice(1)) for (let i = 0; i < 9000; i++) x[at * rate + i] += 0.7 * Math.exp(-i / 2500) * Math.sin(i * 0.15);
    const s = stretched([clip(4, 6)]), f = fittedAt(s, 4, row(s)[0].audio)!, [made] = makeTake({ channels: [x], rate, map: f.map, secs: f.secs });
    const found = findHits(made, rate).map(h => h.at);
    expect(found).toHaveLength(4);
    found.forEach((at, i) => expect(Math.abs(at - (i + 1))).toBeLessThan(0.005));
  });
});
