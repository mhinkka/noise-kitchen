// The playhead's place over a reload of the page.
import { expect, it } from 'vitest';
import { songFromPatch, type Song } from '../../src/core/song';
import { keepPlace } from '../../src/ui/keptPlace';
import { ViewMemory } from '../../src/ui/viewMemory';

it('is given back to the same song only', () => {
  let text: string | null = null;
  const storage = { getItem: () => text, setItem: (_: string, v: string) => { text = v; } };
  const song = songFromPatch({ modules: [], cables: [] }), other: Song = { ...song, tracks: song.tracks.map(t => ({ ...t, id: 'another' })) };
  /** A page that opens with a song, and where its playhead is then. */
  const page = (s: Song) => {
    const memory = new ViewMemory(() => storage), at = { restsAt: 0, seek(beat: number) { at.restsAt = beat; } };
    keepPlace(at, memory, s, () => s);
    return { at, close: () => memory.leave() };
  };
  const first = page(song);
  expect(first.at.restsAt).toBe(0);
  first.at.seek(17.5);
  first.close();
  const second = page(song);
  expect(second.at.restsAt).toBe(17.5);
  second.close();
  expect(page(other).at.restsAt).toBe(0);
});
