import { describe, expect, it } from 'vitest';
import { makeModule } from '../../src/core/patch';
import { songFromPatch, type Song } from '../../src/core/song';
import { keepOriginal, originalName } from '../../src/ui/midiImport/keepOriginal';
import type { SavedItem } from '../../src/core/savings';
import { MAX_SAVED_NAME } from '../../src/ui/savedStore';

const song = (name: string): Song => ({ ...songFromPatch({ modules: [makeModule('keys', 'k')], cables: [] }), name });

/** A list of saved songs in memory; full: it takes no more. */
function store(full = false) {
  const items: SavedItem<Song>[] = [];
  return { items, read: () => items, save: (name: string, value: Song) => { if (!full) items.push({ name, saved: '', value }); return !full; } };
}

describe('saving the original of a song from a MIDI file', () => {
  it('saves it under a free name of its own, never over another, also when names are long', () => {
    for (const name of ['Tune', 'x'.repeat(MAX_SAVED_NAME)]) {
      const s = store(), one = keepOriginal(song(name), s)!, two = keepOriginal(song(name), s)!;
      expect(one).toMatch(/ \(original\)$/);
      expect(two).toMatch(/ \(original\) \(2\)$/);
      expect(Math.max(one.length, two.length)).toBeLessThanOrEqual(MAX_SAVED_NAME);
      expect(s.items.map(x => x.value.name)).toEqual([one, two]);
    }
  });

  it('names a song without a name, and says when there is no room', () => {
    expect(originalName('  ', [])).toBe('Untitled song (original)');
    expect(keepOriginal(song('Tune'), store(true))).toBeNull();
  });
});
