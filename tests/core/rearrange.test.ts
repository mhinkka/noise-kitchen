// Rearranging: whatever is done to a song, each stretch of it must play as it did before, in its new place.
import { describe, expect, it } from 'vitest';
import { lineAt, type Line } from '../../src/core/automation';
import { audioStarting } from '../../src/core/audioClips';
import { chordAt, type ChordChange } from '../../src/core/chords';
import { followClips } from '../../src/core/followClips';
import { laneAt } from '../../src/core/lanes';
import { deleteBeats, insertBeats, loopBars, overLimit, rearranged, rearrangedLine, type Stretch } from '../../src/core/rearrange';
import { barCount, makeClip, MIX_PARAMS, sanitizeSong, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';
import { playsDrums, trackNotes } from '../../src/core/songPlayback';
import { beatsBack, secondsBetween, tempoAt } from '../../src/core/songTime';
import { linesOfTrack } from '../../src/core/trackLines';
import { EXAMPLE_SONGS } from '../../src/songs';

const round = (x: number) => Math.round(x * 1e4) / 1e4;
const note = (pitch: number, start: number, length = 1): Note => ({ pitch, start, length, vel: 0.8 });
const songOf = (clips: Clip[], more: Partial<Song> = {}): Song => {
  const s = songFromPatch({ modules: [], cables: [] });
  return { ...s, ...more, tracks: [{ ...s.tracks[0], clips }] };
};
type Heard = { pitch: number; start: number; end: number };
const text = (notes: readonly Heard[]) => notes.map(n => `${n.pitch}@${round(n.start)}-${round(n.end)}`).sort();

/** What a track must play when a song is made of the stretches, worked out from the notes of the old song alone. */
function expected(s: Song, track: number, stretches: readonly { from: number; to: number; seam: boolean; end: boolean }[]): Heard[] {
  const t = s.tracks[track], all = trackNotes(s, t), drums = playsDrums(t.instrument), out: Heard[] = [];
  let at = 0;
  for (const { from, to, seam, end } of stretches) {
    const by = at - from, stop = end ? to : Infinity;
    for (const n of all) {
      if (n.start >= from - 1e-6 && n.start < to - 1e-6) out.push({ pitch: n.pitch, start: n.start + by, end: Math.min(n.end, stop) + by });
      else if (seam && !drums && n.start < from && n.end >= from + 1 - 1e-6 && !all.some(x => x.pitch === n.pitch && Math.abs(x.start - from) < 1e-6)) out.push({ pitch: n.pitch, start: at, end: Math.min(n.end, stop) + by });
    }
    at += to - from;
  }
  return out;
}

const SONGS = EXAMPLE_SONGS.map(s => [s.name, s.make()] as const);

describe('rearranging the example songs', () => {
  it.each(SONGS)('%s plays every stretch as before when two parts change places', (_, s) => {
    const bars = barCount(s), b = s.beatsPerBar;
    for (const [x, y, z] of [[3, 7, 12], [bars >> 2, bars >> 1, (bars * 3) >> 2], [0, 5, bars - 3]]) {
      const [p, q, r, end] = [x * b, y * b, z * b, bars * b];
      const now = rearranged(s, [{ from: 0, to: p }, { from: q, to: r }, { from: p, to: q }, { from: r, to: Infinity }]);
      expect(overLimit(now)).toBeUndefined();
      expect(sanitizeSong(JSON.parse(JSON.stringify(now)))).toEqual(now);
      const parts = [{ from: 0, to: p }, { from: q, to: r }, { from: p, to: q }, { from: r, to: end }].map(o => ({ ...o, seam: o.from > 0, end: o.to < end }));
      s.tracks.forEach((t, i) => expect(text(trackNotes(now, now.tracks[i])), `${t.name} ${x} ${y} ${z}`).toEqual(text(expected(s, i, parts))));
      let at = 0;
      for (const { from, to } of parts) {
        for (let beat = from; beat < to; beat += 0.5) {
          const then = at + beat - from;
          expect(tempoAt(now, then)).toBe(tempoAt(s, beat));
          const [was, is] = [chordAt(s.chords, beat), chordAt(now.chords, then)];
          expect([is?.root ?? 0, is?.kind ?? 'none', is?.bass]).toEqual([was?.root ?? 0, was?.kind ?? 'none', was?.bass]);
          s.tracks.forEach((t, i) => linesOfTrack(t).forEach((l, k) => expect(lineAt(linesOfTrack(now.tracks[i])[k].points, l.pd, then + 1e-5) / lineAt(l.points, l.pd, beat + 1e-5)).toBeCloseTo(1, 4)));
        }
        at += to - from;
      }
    }
  });

  it.each(SONGS)('%s starts the same notes after a part was moved and moved back', (_, s) => {
    const b = s.beatsPerBar, there = rearranged(s, [{ from: 0, to: 4 * b }, { from: 9 * b, to: 14 * b }, { from: 4 * b, to: 9 * b }, { from: 14 * b, to: Infinity }]);
    const back = rearranged(there, [{ from: 0, to: 4 * b }, { from: 9 * b, to: 14 * b }, { from: 4 * b, to: 9 * b }, { from: 14 * b, to: Infinity }]);
    const starts = (x: Song, i: number) => new Set(trackNotes(x, x.tracks[i]).map(n => `${n.pitch}@${round(n.start)}`));
    // Notes that were held over a cut start once more there, so there may be more, never fewer
    s.tracks.forEach((_t, i) => { const has = starts(back, i); for (const n of starts(s, i)) expect(has.has(n), n).toBe(true); });
    expect(back.bpm).toBe(s.bpm);
    expect(back.tempos).toEqual(s.tempos);
  });
});

describe('clips', () => {
  const all: Stretch = { from: 0, to: Infinity };

  it('stay the very same where nothing is cut or moved, also over stretches that follow each other', () => {
    const c = makeClip(0, 16, [note(60, 0)]), s = songOf([c]);
    expect(rearranged(s, [all]).tracks[0].clips[0]).toBe(c);
    expect(rearranged(s, [{ from: 0, to: 8 }, { from: 8, to: Infinity }]).tracks[0].clips[0]).toBe(c);
    expect(insertBeats(s, 16, 4).tracks[0].clips).toEqual([c]);
  });

  it('keep their id once, and get others for copies', () => {
    const c = makeClip(4, 4, [note(60, 0)]), now = rearranged(songOf([c]), [{ from: 0, to: 8 }, { from: 4, to: 8 }]);
    expect(now.tracks[0].clips.map(x => x.start)).toEqual([4, 8]);
    expect(now.tracks[0].clips[0].id).toBe(c.id);
    expect(now.tracks[0].clips[1].id).not.toBe(c.id);
  });

  it('start a held note again after a cut, if a beat of it is left', () => {
    const s = songOf([makeClip(0, 8, [note(60, 0, 8), note(64, 3, 1.5), note(67, 5)])]), now = insertBeats(s, 4, 4);
    expect(text(trackNotes(now, now.tracks[0]))).toEqual(['60@0-4', '60@8-12', '64@3-4', '67@9-10']);
  });

  it('stay repeating, with one round of their own where a note sounds across the cut', () => {
    const plain = { ...makeClip(0, 32, [note(60, 0), note(62, 4)]), loop: 8 }, held = { ...makeClip(0, 32, [note(60, 0, 6)]), loop: 8 };
    expect(deleteBeats(songOf([plain]), 0, 4).tracks[0].clips).toMatchObject([{ start: 0, length: 28, loop: 8 }]);
    const cut = deleteBeats(songOf([held]), 0, 4);
    expect(cut.tracks[0].clips).toMatchObject([{ start: 0, length: 4 }, { start: 4, length: 24, loop: 8 }]);
    expect(text(trackNotes(cut, cut.tracks[0]))).toEqual(['60@0-2', '60@12-18', '60@20-26', '60@4-10']);
  });

  it('keep their lanes', () => {
    const c: Clip = { ...makeClip(0, 16, [note(60, 0)]), lanes: { bend: [[1, 0.5], [6, -0.5], [10, 0]], vol: [[2, 0.3], [9, 0.8]] } };
    for (const clip of [c, { ...c, loop: 12, length: 24 }]) {
      const s = songOf([clip]), now = rearranged(s, [{ from: 8, to: clip.length }, { from: 0, to: 8 }]), rest = clip.length - 8;
      for (let b = 0; b < clip.length; b += 0.5) {
        const then = b < 8 ? b + rest : b - 8;
        for (const k of ['bend', 'vol'] as const) expect(laneAt(now.tracks[0].clips, k, then), `${k} ${b}`).toBe(laneAt([clip], k, b));
      }
    }
  });

  it('that follow the chords sound the same, a held note too', () => {
    const chords: ChordChange[] = [{ beat: 0, root: 0, kind: 'maj' }, { beat: 4, root: 5, kind: 'maj' }, { beat: 8, root: 7, kind: 'maj' }];
    const c = { ...makeClip(0, 12, [note(60, 0), note(60, 3.5, 6)]) }, wrote = followClips(songOf([c], { chords: [chords[0]] }), [c.id], 'shape');
    const s = { ...wrote, chords: [chords[1], chords[2], chords[0]].map((x, i) => ({ ...x, beat: i * 4 })) };
    const now = rearranged(s, [{ from: 4, to: 12 }, { from: 0, to: 4 }]), before = trackNotes(s, s.tracks[0]), after = trackNotes(now, now.tracks[0]);
    expect(before[1].pitch).not.toBe(60);
    expect(after[0]).toMatchObject({ pitch: before[1].pitch, start: 0 });
    expect(after.slice(1).map(n => [n.pitch, n.start - 8])).toEqual(before.map(n => [n.pitch, n.start]));
  });
});

describe('recordings', () => {
  const take = (start: number, length: number, at = 0, loop?: number): Clip => ({ ...makeClip(start, length), kind: 'audio', audio: { sample: 'smp-a', at, secs: 60 }, ...(loop ? { loop } : {}) });
  /** The seconds into the recording that play at beats of a song. */
  const offsets = (s: Song, beats: readonly number[]) => beats.map(b => { const [p] = audioStarting(s.tracks[0].clips, b, b + 0.01, s, true); return p && round(p.offset + secondsBetween(s, p.start, b)); });

  it('go on from the same sound at another tempo', () => {
    const s = songOf([take(0, 16)], { bpm: 120, tempos: [{ beat: 4, bpm: 60 }, { beat: 8, bpm: 90 }] });
    const now = rearranged(s, [{ from: 8, to: 16 }, { from: 0, to: 8 }]);
    expect(offsets(now, [0, 5, 8, 13])).toEqual(offsets(s, [8, 13, 0, 5]));
  });

  it('that repeat are cut within a round without turning it', () => {
    const s = songOf([take(0, 24, 1, 8)]), now = deleteBeats(s, 4, 8);
    expect(offsets(deleteBeats(s, 0, 4), [0, 3, 6, 13])).toEqual(offsets(s, [4, 7, 10, 17]));
    expect(offsets(now, [2, 6])).toEqual(offsets(s, [2, 10]));
  });

  it('beatsBack undoes secondsBetween', () => {
    const t = { bpm: 120, tempos: [{ beat: 4, bpm: 60 }, { beat: 8, bpm: 90 }] };
    for (const from of [-6, 0, 2, 4, 6, 9]) expect(beatsBack(t, 10, secondsBetween(t, from, 10))).toBeCloseTo(10 - from, 9);
  });
});

describe('lines', () => {
  const pd = MIX_PARAMS.vol, at = (points: Line, stretches: readonly Stretch[]) => rearranged({ ...songOf([]), auto: { vol: points } }, stretches).auto!.vol!;

  it('jump at a seam and nowhere else', () => {
    expect(at([[0, 0], [8, 1]], [{ from: 4, to: 8 }, { from: 0, to: 4 }])).toEqual([[0, 0.5], [4, 1], [4, 0], [8, 0.5]].map(([b, v]) => [b, expect.closeTo(v, 5)]));
  });
  it('get no points where they are level, and never lose their last', () => {
    expect(at([[0, 1]], [{ from: 4, to: 8 }, { from: 0, to: 4 }])).toHaveLength(1);
    expect(at([[4, 0.5], [6, 1], [8, 0.5]], [{ from: 0, to: 12 }, { empty: 4 }, { from: 12, to: Infinity }])).toEqual([[4, 0.5], [6, 1], [8, 0.5]]);
  });
  it('stay where they were over empty beats', () => {
    const now = at([[0, 0], [8, 1]], [{ from: 0, to: 4 }, { empty: 4 }, { from: 4, to: Infinity }]);
    expect(lineAt(now, pd, 4)).toBeCloseTo(0.5, 4);
    expect(lineAt(now, pd, 7)).toBeCloseTo(0.5, 4);
    expect(lineAt(now, pd, 10)).toBeCloseTo(0.75, 4);
  });
  it('keep a jump that is on a seam on its own side', () => {
    const points: Line = [[0, 0.2], [4, 0.2], [4, 0.9], [8, 0.9]], now = at(points, [{ from: 0, to: 4 }, { from: 8, to: 12 }, { from: 4, to: 8 }]);
    expect(lineAt(now, pd, 3.99)).toBeCloseTo(0.2, 4);
    expect(lineAt(now, pd, 4)).toBeCloseTo(0.9, 4);
  });
  it('of switches only get points where they change', () => {
    const toggle = { ...pd, step: 1 };
    expect(rearrangedLine([[0, 0], [4, 1]], toggle, [{ at: 0, end: 4, from: 4, to: 8 }, { at: 4, end: 8, from: 0, to: 4 }])).toEqual([[0, 1], [4, 0]]);
  });
});

describe('the loop', () => {
  const s = (start: number, end: number) => ({ ...songOf([makeClip(0, 32)]), loop: { start, end } });
  const A = { from: 0, to: 8 }, B = { from: 8, to: 16 }, C = { from: 16, to: 32 };
  it('goes with its stretch, once', () => {
    expect(rearranged(s(8, 16), [A, C, B]).loop).toEqual({ start: 24, end: 32 });
    expect(rearranged(s(8, 16), [A, B, B, C]).loop).toEqual({ start: 8, end: 16 });
    expect(rearranged({ ...s(8, 16), loop: { start: 8, end: 16, off: true } }, [B, A]).loop).toEqual({ start: 0, end: 8, off: true });
  });
  it('grows and shrinks with bars put in or taken out inside it', () => {
    expect(insertBeats(s(4, 12), 8, 4).loop).toEqual({ start: 4, end: 16 });
    expect(deleteBeats(s(4, 12), 8, 16).loop).toEqual({ start: 4, end: 8 });
    expect(deleteBeats(s(0, 24), 8, 16).loop).toEqual({ start: 0, end: 16 });
  });
  it('is gone when what it held is, or is torn apart', () => {
    expect(deleteBeats(s(8, 16), 8, 16).loop).toBeUndefined();
    expect(rearranged(s(4, 12), [A, C, B]).loop).toBeUndefined();
    expect(rearranged(s(4, 12), [B, A, C]).loop).toBeUndefined();
  });
  it('gives the bars nearest to it', () => {
    expect(loopBars(s(5, 15))).toEqual({ from: 4, to: 16 });
    expect(loopBars(s(4, 5))).toBeUndefined();
  });
});

it('empty bars at the start keep the tempo and leave the chord row empty there', () => {
  const now = insertBeats(songOf([makeClip(0, 8, [note(60, 0)])], { bpm: 100, chords: [{ beat: 0, root: 0, kind: 'maj' }] }), 0, 8);
  expect(now).toMatchObject({ bpm: 100, chords: [{ beat: 8 }] });
  expect(now.tempos).toBeUndefined();
  expect(now.tracks[0].clips[0].start).toBe(8);
});

it('says when a song would become too long', () => {
  expect(overLimit(insertBeats(songOf([makeClip(0, 8)]), 0, 100_000))).toMatch(/too long/);
});
