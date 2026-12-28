// Playing a song as pure rules: beats to time, loops, the notes and steps in a stretch, and who plays the notes.
import { describe, expect, it } from 'vitest';
import { enginePatch } from '../../src/core/bypass';
import { noteRoute, notesStarting, noteTargets, runsOnNotes, songNoteTargets, soundingAt } from '../../src/core/songPlayback';
import { barBeat, barBeatsIn, beatAt, beatsIn, nextSpans, placeInSong, secondsBetween, stepsIn, tempoAt, type Cursor } from '../../src/core/songTime';
import { makeModule } from '../../src/core/patch';
import { addTrack, songEnginePatch, songFromPatch, type Clip } from '../../src/core/song';
import { makeSub } from '../../src/core/subpatch';
import type { ModType, Patch } from '../../src/core/types';
import { build } from '../../src/presetKit';
import { voicePatch } from '../fixtures';

const start = (beat = 0, time = 10): Cursor => ({ beat, time, jump: true });
/** One tempo throughout. */
const at = (bpm: number) => ({ bpm });

describe('nextSpans', () => {
  it('turns time into beats at the tempo', () => {
    const { spans, cursor } = nextSpans(start(), 11, at(120));
    expect(spans).toEqual([{ from: 0, to: 2, time: 10, spb: 0.5, jump: true }]);
    expect(cursor).toEqual({ beat: 2, time: 11, jump: false });
  });

  it('goes on exactly where it stopped, at a new tempo from there', () => {
    const a = nextSpans(start(), 11, at(120)), b = nextSpans(a.cursor, 12, at(60));
    expect(b.spans).toEqual([{ from: 2, to: 3, time: 11, spb: 1, jump: false }]);
  });

  it('goes round the loop, as often as fits', () => {
    const { spans, cursor } = nextSpans(start(3.5), 12, at(60), { start: 3, end: 4 });
    expect(spans.map(s => [s.from, s.to, s.time, s.jump])).toEqual([[3.5, 4, 10, true], [3, 4, 10.5, true], [3, 3.5, 11.5, true]]);
    expect(cursor).toEqual({ beat: 3.5, time: 12, jump: false });
  });

  it('plays into a loop from before it, and on when past it', () => {
    expect(nextSpans(start(0), 11, at(60), { start: 4, end: 8 }).spans).toHaveLength(1);
    expect(nextSpans(start(9), 12, at(60), { start: 4, end: 8 }).cursor.beat).toBe(11);
  });

  it('has nothing to play when already scheduled far enough', () => {
    expect(nextSpans(start(1), 10, at(60))).toEqual({ spans: [], cursor: start(1) });
  });
});

describe('tempo changes', () => {
  const map = { bpm: 60, tempos: [{ beat: 2, bpm: 120 }, { beat: 4, bpm: 30 }] };

  it('cut the time into stretches of one speed, without a jump between them', () => {
    const { spans, cursor } = nextSpans(start(), 15, map);
    expect(spans.map(s => [s.from, s.to, s.time, s.spb, s.jump])).toEqual([[0, 2, 10, 1, true], [2, 4, 12, 0.5, false], [4, 5, 13, 2, false]]);
    expect(cursor).toEqual({ beat: 5, time: 15, jump: false });
  });

  it('go round with the loop', () => {
    const { spans } = nextSpans(start(1), 14, map, { start: 1, end: 3 });
    expect(spans.map(s => [s.from, s.to, s.time, s.jump])).toEqual([[1, 2, 10, true], [2, 3, 11, false], [1, 2, 11.5, true], [2, 3, 12.5, false], [1, 2, 13, true]]);
  });

  it('count in how long a stretch lasts, and how many beats fit in some seconds', () => {
    expect([0, 1.99, 2, 3, 4, 99].map(b => tempoAt(map, b))).toEqual([60, 60, 120, 120, 30, 30]);
    expect([secondsBetween(map, 0, 5), secondsBetween(map, 1, 3), secondsBetween(map, 4, 4)]).toEqual([5, 1.5, 0]);
    expect([beatsIn(map, 0, 5), beatsIn(map, 1, 1.5), beatsIn(map, 0, 0)]).toEqual([5, 2, 0]);
  });
});

describe('barBeatsIn', () => {
  it('counts the beats from the start of each bar, also when bars are not whole', () => {
    const { spans } = nextSpans(start(), 17, at(60));
    expect(barBeatsIn(spans[0], { beatsPerBar: 3.5 }).map(b => [b.t - 10, b.first])).toEqual([[0, true], [1, false], [2, false], [3, false], [3.5, true], [4.5, false], [5.5, false], [6.5, false]]);
  });
});

describe('beatAt', () => {
  const { spans } = nextSpans(start(3.5), 12, at(60), { start: 3, end: 4 });
  it('finds the playhead, before the start and round the loop', () => {
    expect([9, 10, 10.25, 10.75, 11.75].map(t => beatAt(spans, t))).toEqual([3.5, 3.5, 3.75, 3.25, 3.25]);
    expect(beatAt([], 1)).toBeUndefined();
  });
});

describe('barBeat', () => {
  it('counts bars and beats from 1', () => {
    expect([0, 3.99, 4, 9.5].map(b => barBeat(b, { beatsPerBar: 4 }))).toEqual(['1.1', '1.4', '2.1', '3.2']);
    expect(barBeat(4, { beatsPerBar: 3 })).toBe('2.2');
    expect([3, 3.5, 7].map(b => barBeat(b, { beatsPerBar: 3.5 }))).toEqual(['1.4', '2.1', '3.1']); // bars of 7/8
  });

  it('is the last beat of a song that has ended, not a bar after it', () => {
    expect([7.9, 8, 9].map(b => placeInSong(b, { beatsPerBar: 4 }, 8))).toEqual(['2.4', '2.4', '3.2']);
    expect([placeInSong(7, { beatsPerBar: 3.5 }, 7), placeInSong(8, { beatsPerBar: 4 }), placeInSong(0, { beatsPerBar: 4 }, 0)]).toEqual(['2.4', '3.1', '1.1']);
  });
});

describe('stepsIn', () => {
  it('gives every step once, however the time is cut up', () => {
    let c = start(0, 0);
    const got: number[] = [];
    for (let t = 0.12; t < 30; t += 0.0253) {
      const r = nextSpans(c, t, at(97));
      c = r.cursor;
      for (const s of r.spans.flatMap(x => stepsIn(x, 12))) {
        got.push(s.n);
        expect(s.t).toBeCloseTo((s.n / 12) * (60 / 97), 9);
      }
    }
    expect(got).toEqual(got.map((_, i) => i));
    expect(got.length).toBeGreaterThan(500);
  });

  it('leaves the step on the end of the stretch for the next one', () => {
    const { spans } = nextSpans(start(), 10.5, at(120));
    expect(stepsIn(spans[0], 4)).toEqual([0, 1, 2, 3].map(n => ({ n, t: 10 + n / 8, dur: 0.125 })));
  });
});

describe('notesStarting', () => {
  const clip: Clip = {
    id: 'c', kind: 'notes', start: 4, length: 2,
    notes: [{ pitch: 62, start: 1, length: 4, vel: 0.5 }, { pitch: 60, start: 0, length: 0.5, vel: 1 }, { pitch: 64, start: 3, length: 1, vel: 1 }],
  };
  it('places notes in the song, cut at the end of their clip, without those past it', () => {
    expect(notesStarting([clip], 0, 100)).toEqual([{ pitch: 60, vel: 1, start: 4, end: 4.5 }, { pitch: 62, vel: 0.5, start: 5, end: 6 }]);
  });
  it('takes the first beat of a stretch and leaves its last', () => {
    expect(notesStarting([clip], 4, 5).map(n => n.pitch)).toEqual([60]);
    expect(notesStarting([clip], 5, 6).map(n => n.pitch)).toEqual([62]);
  });
});

describe('repeating clips', () => {
  const clip: Clip = {
    id: 'c', kind: 'notes', start: 4, length: 5, loop: 2,
    notes: [{ pitch: 60, start: 0, length: 1, vel: 1 }, { pitch: 62, start: 1.5, length: 4, vel: 1 }, { pitch: 64, start: 2, length: 1, vel: 1 }, { pitch: 65, start: -1, length: 1, vel: 1 }],
  };
  const all = [[60, 4, 5], [62, 5.5, 6], [60, 6, 7], [62, 7.5, 8], [60, 8, 9]];
  const flat = (from: number, to: number) => notesStarting([clip], from, to).map(n => [n.pitch, n.start, n.end]);

  it('play their first beats over and over, each note ending with its round or the clip', () => expect(flat(0, 100)).toEqual(all));
  it('play every note once however the time is cut up', () => {
    const got = [];
    for (let i = 0; i < 1000; i++) got.push(...flat(i / 100, (i + 1) / 100));
    expect(got).toEqual(all);
  });
});

describe('soundingAt', () => {
  const clip = (more: Partial<Clip>): Clip => ({ id: 'c', kind: 'notes', start: 4, length: 4, notes: [{ pitch: 60, start: 1, length: 1, vel: 1 }], ...more });
  const beats = (c: Clip) => Array.from({ length: 24 }, (_, i) => i / 2).filter(b => soundingAt([c], b).length);
  it('holds from the start of a note up to its end', () => expect(beats(clip({}))).toEqual([5, 5.5]));
  it('goes round with a clip that repeats, and ends with it', () => expect(beats(clip({ loop: 2, length: 5 }))).toEqual([5, 5.5, 7, 7.5]));
  it('ends a note with its clip', () => expect(beats(clip({ length: 1.5 }))).toEqual([5]));
});

describe('runsOnNotes', () => {
  const of = (...types: ModType[]): Patch => ({ modules: types.map(t => makeModule(t, t)), cables: [] });
  it('is for sequencers and clocks that no keyboard stands beside', () => {
    expect(runsOnNotes(of('seq'))).toBe(true);
    expect(runsOnNotes(of('seq', 'keys'))).toBe(false);
    expect(runsOnNotes(of('vco'))).toBe(false);
    const withTrack = (cable: string) => runsOnNotes(build([['trk', 'trackin'], ['seq', 'seq'], ['env', 'adsr']], cable));
    expect(withTrack('trk.voct>seq.offs')).toBe(true);
    expect(withTrack('trk.voct>seq.offs trk.gate>env.gate')).toBe(false);
  });
});

describe('noteRoute', () => {
  it('names the modules that play the notes, each once', () => {
    expect(noteRoute(build([['a', 'keys'], ['b', 'keys'], ['vco', 'vco']], 'a.voct>vco.voct'))).toEqual({ names: ['KEYS'], unpatched: false });
    expect(noteRoute({ modules: [makeModule('vco', 'vco')], cables: [] })).toEqual({ names: [], unpatched: false });
    expect(noteRoute({ modules: [makeModule('trackin', 't')], cables: [] })).toEqual({ names: [], unpatched: true });
  });
});

describe('noteTargets', () => {
  const rack = (cables: string): Patch => build([['keys', 'keys'], ['midi', 'midicv'], ['trk', 'trackin'], ['vco', 'vco'], ['tur', 'turing'], ['env', 'adsr']], cables);

  it('is every keyboard without a TRACK IN', () => expect(noteTargets(voicePatch())).toEqual(['keys']));
  it('is every keyboard while TRACK IN has no note jack patched, also when it gives the clock', () => {
    expect(noteTargets(rack('keys.voct>vco.voct'))).toEqual(['keys', 'midi']);
    expect(noteTargets(rack('trk.clk>tur.clk'))).toEqual(['keys', 'midi']);
  });
  it('counts KIT among the keyboards', () => expect(noteTargets(build([['kit', 'kit'], ['out', 'audio']], 'kit.l>out.l'))).toEqual(['kit']));
  it('is only TRACK IN once a note jack is patched', () => {
    for (const c of ['trk.voct>vco.voct', 'trk.gate>env.gate', 'trk.pv>vco.voct']) expect(noteTargets(rack(c))).toEqual(['trk']);
  });
  it('is nothing in an instrument that takes no notes', () => expect(noteTargets({ modules: [makeModule('vco', 'vco')], cables: [] })).toEqual([]));

  it('goes back to the keyboards while TRACK IN is bypassed', () => {
    const p = rack('trk.voct>vco.voct');
    expect(noteTargets(enginePatch({ ...p, modules: p.modules.map(m => (m.id === 'trk' ? { ...m, bypass: true } : m)) }))).toEqual(['keys', 'midi']);
  });

  it('finds keyboards inside sub-patches, and keeps tracks apart', () => {
    const made = makeSub(voicePatch(), ['keys'], 'Keyboard', 'box');
    const s = addTrack(songFromPatch(made), voicePatch()), [a, b] = s.tracks;
    const t = songNoteTargets(songEnginePatch(s));
    expect(t.get(a.id)?.notes).toEqual([`${a.id}|box/keys`]);
    expect(t.get(b.id)?.notes).toEqual([`${b.id}|${b.instrument.modules.find(m => m.type === 'keys')!.id}`]);
  });
});
