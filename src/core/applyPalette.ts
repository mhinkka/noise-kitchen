// Giving everything in a song the colours chosen in Settings: its cables, its tracks, and its sections with the scenes, which share theirs. Pure rules; the
// buttons are in ui/paletteEditor.tsx. Modules need none of this, as their colours are not kept in the song (moduleGroups.ts). See decision 168.
import type { Song } from './song';
import { mapLevels } from './subPath';

/** What can be given the colours of a palette. */
export type Colored = 'cables' | 'tracks' | 'sections';

/**
 * Which colour of a palette stands for each of those in use, in the order they were first met. A colour that is in the palette stays; the others take the
 * colours nobody has yet, in the palette's order, and then all of them in turn. So what had the same colour still has.
 */
export function colorsFor(used: Iterable<string>, palette: readonly string[]): Map<string, string> {
  const seen = [...new Set(used)], free = palette.filter(c => !seen.includes(c));
  let next = 0;
  return new Map(seen.map(c => [c, palette.includes(c) ? c : next < free.length ? free[next++] : palette[(next++ - free.length) % palette.length]]));
}

/** The colours of all cables of a song, those in sub-patches too. */
function cableColors(s: Song): string[] {
  const out: string[] = [];
  for (const t of s.tracks) mapLevels(t.instrument, p => { out.push(...p.cables.map(c => c.color)); return p; });
  return out;
}

/** The song with everything of a kind in the colours of a palette; the same song if nothing changes. Sections and scenes lose the colours given to them one by one, and take those of their names. */
export function withPalette(s: Song, what: Colored, palette: readonly string[]): Song {
  if (what === 'sections') {
    const plain = <T extends { color?: string }>(list: readonly T[]) => list.map(x => { if (!x.color) return x; const { color: _, ...rest } = x; return rest as T; });
    if (![...(s.sections ?? []), ...(s.scenes ?? [])].some(x => x.color)) return s;
    return { ...s, ...(s.sections ? { sections: plain(s.sections) } : {}), ...(s.scenes ? { scenes: plain(s.scenes) } : {}) };
  }
  const to = colorsFor(what === 'tracks' ? s.tracks.map(t => t.color) : cableColors(s), palette);
  if ([...to].every(([a, b]) => a === b)) return s;
  if (what === 'tracks') return { ...s, tracks: s.tracks.map(t => ({ ...t, color: to.get(t.color)! })) };
  return { ...s, tracks: s.tracks.map(t => ({ ...t, instrument: mapLevels(t.instrument, p => ({ ...p, cables: p.cables.map(c => ({ ...c, color: to.get(c.color)! })) })) })) };
}
