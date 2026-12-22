// Which notes are held by hand on each track, for the keys of the piano roll.
import { describe, expect, it } from 'vitest';
import { HeldNotes } from '../../src/audio/heldNotes';

const held = (h: HeldNotes, track: string) => [...h.of(track)].sort((a, b) => a - b);

describe('the notes held on a track', () => {
  it('are those of its own modules, until they are let go', () => {
    const h = new HeldNotes();
    h.played('a|keys1', 60, 0.8);
    h.played('a|keys1', 64, 0.8);
    h.played('b|keys1', 67, 0.8);
    expect([held(h, 'a'), held(h, 'b')]).toEqual([[60, 64], [67]]);
    h.played('a|keys1', 60, 0);
    expect(held(h, 'a')).toEqual([64]);
  });

  it('stay while any module that heard the key holds it', () => {
    const h = new HeldNotes();
    h.played('a|keys1', 60, 0.8);
    h.played('a|midi1', 60, 0.8);
    h.played('a|keys1', 60, 0);
    expect(held(h, 'a')).toEqual([60]);
    h.gone('a|midi1');
    expect(held(h, 'a')).toEqual([]);
  });

  it('are the same object, and tell nobody, while nothing changes', () => {
    const h = new HeldNotes();
    let told = 0;
    const stop = h.subscribe(() => told++);
    h.played('a|keys1', 60, 0.8);
    const before = h.of('a');
    h.played('a|keys1', 60, 0.5); // struck again
    h.played('a|keys1', 62, 0); // never held
    expect([h.of('a') === before, told]).toEqual([true, 1]);
    h.contextLost();
    expect([held(h, 'a'), told]).toEqual([[], 2]);
    stop();
    h.played('a|keys1', 60, 0.8);
    expect(told).toBe(2);
  });
});
