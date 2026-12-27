// Matching an instrument to a sound: which knobs count, how the search gets near, and the notes of a recording to choose from. The sound of an instrument is
// made up here from where its knobs stand.
import { describe, expect, it } from 'vitest';
import type { SoundPrint } from '../../src/core/analysis/likeness';
import { KnobSearch, KnobWalk, type Seeker } from '../../src/core/knobSearch';
import { matched, placeOf, shapingKnobs, songOfNote, songOfNotes, type PlayNotes, withKnobs, type MatchStart, type TryNote } from '../../src/core/soundMatch';
import { firstPart, partBeside, partsOf } from '../../src/core/soundParts';
import type { Patch } from '../../src/core/types';
import { presetNamed, PRESETS } from '../../src/presets';
import { playableIn } from '../../src/presets/playable';

const random = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const basic = presetNamed('Basic voice')!.patch;

/** A sound whose bands are louder or softer by where the knobs of an instrument stand. */
const printOf = (p: Patch, only?: string): SoundPrint => {
  const whole = new Float32Array(26).fill(-30);
  shapingKnobs(p).forEach((k, i) => { if (!only || k.module === only) whole[(i * 7) % 26] += 20 * placeOf(p, k); });
  return { whole, moments: [whole], course: [0], attack: 0.01, noise: 0.1, secs: 1, ended: false };
};
const play: PlayNotes = async notes => notes.map(n => printOf(n.instrument));
const turned = (p: Patch, seed: number) => { const rnd = random(seed), knobs = shapingKnobs(p); return withKnobs(p, knobs, knobs.map(() => rnd())); };

describe('the search for knobs', () => {
  const off = (x: readonly number[]) => [0.8, 0.3, 0.55, 0.1].reduce((s, t, i) => s + (i + 2) * Math.abs(x[i] - t), 0) + 8 * Math.abs(x[0] + x[1] - 1.1);
  const run = (s: Seeker, tries: number) => { for (let n = 0; n < tries && !s.settled;) { const at = s.ask(); expect(at.flat().every(v => v >= 0 && v <= 1)).toBe(true); s.tell(at.map(off)); n += at.length; } return s.best; };
  it('gets near by one knob at a time, and closer with a cloud from there', () => {
    const start = [0.1, 0.9, 0.9, 0.9], walked = run(new KnobWalk(start, off(start), random(5)), 60), found = run(new KnobSearch(walked.at, walked.off, 0.1, random(5)), 400);
    expect(walked.off).toBeLessThan(off(start) / 2);
    expect(found.off).toBeLessThan(0.15);
    expect(off(found.at)).toBeCloseTo(found.off, 6);
  });
});

describe('matching an instrument', () => {
  it('turns what shapes the sound, and never its tuning, its switches or how it is played', () => {
    for (const { name, patch } of PRESETS) for (const k of shapingKnobs(patch)) {
      const m = k.at.in(patch)!.modules.find(x => x.id === k.module)!;
      expect(['keys', 'trackin', 'audio', 'scope'].includes(m.type) || ['freq', 'fine', 'model'].includes(k.param.id), `${name}: ${m.type}.${k.param.id}`).toBe(false);
    }
    const knobs = shapingKnobs(basic).map(k => k.param.id);
    expect(knobs).toContain('cutoff');
    // Nothing is patched into the jack that this knob is for
    expect(knobs).not.toContain('fm');
  });
  it('sets knobs and reads them back, also inside sub-patches', () => {
    for (const p of [basic, PRESETS.find(x => shapingKnobs(x.patch).some(k => !k.at.isRoot))!.patch]) {
      const knobs = shapingKnobs(p), out = withKnobs(p, knobs, knobs.map(() => 0.25));
      for (const k of knobs) if (!k.param.step) expect(placeOf(out, k)).toBeCloseTo(0.25, 3);
      expect(out.cables).toEqual(p.cables);
    }
  });
  it('plays a note of the length asked for', () => {
    const s = songOfNote(basic, { pitch: 45, vel: 0.8, hold: 0.5, secs: 2 });
    expect(s.tracks[0].clips[0]).toMatchObject({ start: 0, length: 4, notes: [{ pitch: 45, length: 1 }] });
    expect(s.tracks[0].instrument.modules.some(m => m.type === 'scope')).toBe(false);
    const both = songOfNotes([45, 52].map(pitch => ({ instrument: basic, note: { pitch, vel: 0.8, hold: 0.5, secs: 2 } })));
    expect(both.tracks.map(t => t.clips[0].notes[0].pitch)).toEqual([45, 52]);
    expect(new Set(both.tracks.map(t => t.id)).size).toBe(2);
  });
  it('comes near to a sound, and tells what it turned', async () => {
    const start: MatchStart = { name: 'It', patch: turned(basic, 3) }, seen: number[] = [], notes: TryNote[] = [];
    const m = (await matched({ to: printOf(basic), pitch: 50, starts: [start], tries: 400 }, { together: 2, rnd: random(9), play: async some => some.map(({ instrument, note }) => { notes.push(note); return printOf(instrument); }), progress: d => seen.push(d) }))!;
    expect(m.now.score).toBeGreaterThan(92);
    expect(m.now.score).toBeGreaterThan(m.before.score + 10);
    expect(m.turned.length).toBeGreaterThan(0);
    expect(m.turned.every(k => placeOf(m.patch, k) !== placeOf(start.patch, k))).toBe(true);
    // It was cut off, so the key is held all along
    expect(notes.every(n => n.pitch === 50 && n.hold === 1)).toBe(true);
    expect(seen.at(-1)).toBeGreaterThan(0.5);
    expect(notes.length).toBeLessThan(450);
  });
  it('leaves alone the knobs it may not turn', async () => {
    const filter = basic.modules.find(m => m.type === 'vcf')!.id, m = (await matched({ to: printOf(turned(basic, 4)), pitch: 50, starts: [{ name: 'It', patch: basic }], tries: 150, only: k => k.module === filter }, { together: 1, rnd: random(9), play }))!;
    expect(m.turned.length).toBeGreaterThan(0);
    expect(m.turned.every(k => k.module === filter)).toBe(true);
  });
  it('takes the best of several instruments, stops when told, and finds nothing in silence', async () => {
    const bass = playableIn('Bass', []), goal = bass[3], starts = bass.slice(0, 8), task = { to: printOf(goal.patch), pitch: 40, starts, tries: 300 };
    expect((await matched(task, { together: 3, beside: 2, rnd: random(2), play }))!.from).toBe(goal);
    let played = 0;
    await matched(task, { together: 1, play: some => { played += some.length; return play(some); }, stopped: () => played >= 20 });
    expect(played).toBeLessThan(25);
    expect(await matched(task, { together: 1, play: async some => some.map(() => null) })).toBeNull();
  });
  it('knows the instruments of a kind, the user’s own among them', () => {
    const own = [{ name: 'Mine', patch: { ...basic, category: 'Bass' } }, { name: 'Empty', patch: { modules: [], cables: [], category: 'Bass' } }], names = playableIn('Bass', own).map(s => s.name);
    expect(names).toContain('Mine');
    expect(names).not.toContain('Empty');
    expect(names.length).toBeGreaterThan(5);
  });
});

describe('the notes of a recording', () => {
  it('go from one attack to the next', () => {
    const parts = partsOf([0.5, 1, 3, 3.05].map(at => ({ at })), 9);
    expect(parts.map(p => [+p.from.toFixed(2), +p.to.toFixed(2)])).toEqual([[0.49, 0.99], [0.99, 2.99], [3.04, 6.05]]);
    expect(firstPart(parts)).toBe(parts[2]);
    expect(partBeside(parts, parts[1], 1)).toBe(parts[2]);
    expect(partBeside(parts, parts[0], -1)).toBeUndefined();
  });
  it('are the whole of a short sound', () => {
    expect(partsOf([{ at: 0.02 }], 1.2)).toEqual([{ from: 0, to: 1.2 }]);
    expect(partsOf([], 60)).toEqual([{ from: 0, to: 3 }]);
  });
});
