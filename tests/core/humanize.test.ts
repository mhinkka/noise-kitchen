// Humanizing notes: how far they move, what stays together, and what must not change.
import { describe, expect, it } from 'vitest';
import { humanized, humanizeNotes, humanTargets, putTargets, tidyHumanizing, DEFAULT_HUMAN, MOST_HUMAN } from '../../src/core/humanize';
import { makeClip, putClip, songFromPatch, type Note } from '../../src/core/song';
import { voicePatch } from '../fixtures';

const note = (start: number, pitch = 60, length = 0.25, vel = 0.7): Note => ({ pitch, start, length, vel });
const at = { bpm: 120, end: 16 };
/** 20 ms at 120 BPM, in beats. */
const FAR = 0.04;

describe('humanizeNotes', () => {
  const line = Array.from({ length: 60 }, (_, i) => note(i * 0.25, 60 + (i % 5), 0.2));

  it('moves notes no further than asked, both ways, and the same way for the same seed', () => {
    const out = humanizeNotes(line, { ms: 20, vel: 0.1 }, 7, at), moves = out.map((n, i) => n.start - line[i].start), louder = out.map(n => n.vel - 0.7);
    expect(Math.max(...moves.map(Math.abs))).toBeLessThanOrEqual(FAR + 1e-9);
    expect(Math.max(...louder.map(Math.abs))).toBeLessThanOrEqual(0.1 + 1e-9);
    for (const list of [moves, louder]) { expect(list.some(x => x > 0)).toBe(true); expect(list.some(x => x < 0)).toBe(true); }
    expect(humanizeNotes(line, { ms: 20, vel: 0.1 }, 7, at)).toEqual(out);
    expect(humanizeNotes(line, { ms: 20, vel: 0.1 }, 8, at)).not.toEqual(out);
    // Another amount of one leaves the other
    expect(humanizeNotes(line, { ms: 0, vel: 0.1 }, 7, at).map(n => n.vel)).toEqual(out.map(n => n.vel));
  });

  it('changes nothing for amounts of 0', () => {
    expect(humanizeNotes(line, { ms: 0, vel: 0 }, 3, at)).toEqual(line);
  });

  it('keeps the notes of a chord nearly together', () => {
    const chords = Array.from({ length: 20 }, (_, i) => [note(i * 0.5, 60), note(i * 0.5, 64), note(i * 0.5, 67)]).flat();
    const out = humanizeNotes(chords, { ms: 20, vel: 0 }, 1, at);
    for (let i = 0; i < out.length; i += 3) {
      const starts = out.slice(i, i + 3).map(n => n.start);
      expect(Math.max(...starts) - Math.min(...starts)).toBeLessThanOrEqual(FAR / 2 + 1e-9);
    }
  });

  it('leaves joined notes joined, and makes none overlap the next', () => {
    const joined = Array.from({ length: 30 }, (_, i) => note(i * 0.5, 60 + i % 3, 0.5)), out = humanizeNotes(joined, { ms: 50, vel: 0 }, 5, at);
    for (let i = 0; i + 1 < out.length; i++) expect(out[i].start + out[i].length).toBeCloseTo(out[i + 1].start, 9);
    const close = Array.from({ length: 30 }, (_, i) => note(i * 0.5, 60, 0.49)), apart = humanizeNotes(close, { ms: 50, vel: 0 }, 5, at);
    for (let i = 0; i + 1 < apart.length; i++) expect(apart[i].start + apart[i].length).toBeLessThanOrEqual(apart[i + 1].start + 1e-9);
  });

  it('keeps notes inside the clip, leaves those it does not play, and goes by the notes around those chosen', () => {
    const out = humanizeNotes([note(0), note(15.99), note(-1), note(17)], { ms: 50, vel: 0 }, 2, at);
    expect(out[0].start).toBeGreaterThanOrEqual(0);
    expect(out[1].start).toBeLessThan(16);
    expect([out[2].start, out[3].start]).toEqual([-1, 17]);
    const next = note(1.5), long = note(1, 60, 0.5);
    for (let seed = 0; seed < 8; seed++) {
      const [m] = humanizeNotes([long], { ms: 50, vel: 0 }, seed, { ...at, all: [long, next] });
      expect(m.start + m.length).toBeCloseTo(1.5, 9);
    }
  });
});

describe('humanizing clips', () => {
  it('starts from how the notes were each time, and changes only the notes chosen', () => {
    let s = songFromPatch(voicePatch());
    const clip = makeClip(0, 4, [note(0.5), note(1), note(2)]);
    s = putClip(s, s.tracks[0].id, clip);
    const targets = humanTargets(s, [clip.id], [clip.notes[1]]), once = putTargets(s, targets, humanized(targets, { ms: 40, vel: 0.2 }, 1));
    expect(once.tracks[0].clips[0].notes[0]).toBe(clip.notes[0]);
    expect(once.tracks[0].clips[0].notes[1]).not.toEqual(clip.notes[1]);
    expect(putTargets(once, targets, humanized(targets, { ms: 0, vel: 0 }, 1))).toEqual(s);
    expect(humanTargets(s, [clip.id])[0].notes).toHaveLength(3);
    expect(humanTargets(s, [])).toEqual([]);
  });

  it('reads amounts back within their limits', () => {
    expect(tidyHumanizing({ ms: 900, vel: -1 })).toEqual({ ms: MOST_HUMAN.ms, vel: 0 });
    expect(tidyHumanizing('x')).toEqual(DEFAULT_HUMAN);
  });
});
