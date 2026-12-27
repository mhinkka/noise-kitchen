// Giving everything in a song the colours chosen in Settings: its cables, its tracks, and its sections with the scenes, which share theirs. Pure rules; the
// buttons are in ui/paletteEditor.tsx. Modules need none of this, as their colours are not kept in the song (moduleGroups.ts). See decision 168.
import { COLORED_GROUPS, ownGroupColor } from './moduleGroups';
import type { Song } from './song';
import { mapLevels } from './subPath';
import { PLAIN_PALETTES, type ThemePalettes } from './themePalettes';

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

/** The song with the colours of all its cables, or all its tracks, changed. of: gives the colour of one from its own and its place: among the tracks, or among the cables of its instrument. */
function painted(s: Song, what: 'cables' | 'tracks', of: (color: string, i: number) => string): Song {
  if (what === 'tracks') return { ...s, tracks: s.tracks.map((t, i) => ({ ...t, color: of(t.color, i) })) };
  return { ...s, tracks: s.tracks.map(t => { let i = 0; return { ...t, instrument: mapLevels(t.instrument, p => ({ ...p, cables: p.cables.map(c => ({ ...c, color: of(c.color, i++) })) })) }; }) };
}

/**
 * The song with everything of a kind in the colours of a palette; the same song if nothing changes. Where all have the same colour, the palette is dealt out to
 * them in turn: otherwise what was once given a single colour could never get several again. again: also where all have colours of the palette already.
 * Sections and scenes lose the colours given to them one by one, and take those of their names.
 */
export function withPalette(s: Song, what: Colored, palette: readonly string[], again = false): Song {
  if (what === 'sections') {
    const plain = <T extends { color?: string }>(list: readonly T[]) => list.map(x => { if (!x.color) return x; const { color: _, ...rest } = x; return rest as T; });
    if (![...(s.sections ?? []), ...(s.scenes ?? [])].some(x => x.color)) return s;
    return { ...s, ...(s.sections ? { sections: plain(s.sections) } : {}), ...(s.scenes ? { scenes: plain(s.scenes) } : {}) };
  }
  const colors = (x: Song) => (what === 'tracks' ? x.tracks.map(t => t.color) : cableColors(x)), now = colors(s), to = colorsFor(now, palette);
  const deal = now.length > 1 && (to.size < 2 || (again && [...to].every(([a, b]) => a === b)));
  const next = painted(s, what, deal ? (_, i) => palette[i % palette.length] : c => to.get(c)!);
  return colors(next).every((c, i) => c === now[i]) ? s : next;
}

/** The song with its cables, tracks and sections in the colours a theme suggests; the same song if nothing changes. */
export const withTheme = (s: Song, { cables, sections }: ThemePalettes): Song =>
  withPalette(withPalette(withPalette(s, 'cables', cables), 'tracks', cables), 'sections', sections);

/** A colour as a place: opposite hues lie far apart, greys in the middle, and how light it is counts less. */
function placeOf(color: string): readonly number[] {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255);
  return [r - (g + b) / 2, (g - b) * Math.sqrt(3) / 2, (r + g + b) / 6];
}

/**
 * Colours of a theme for the families of modules, by their ids: for each the one nearest to its own that no other family has, so that what makes sound stays
 * reddish and what shapes it bluish where the theme can. Themes suggest none of these themselves. None for the plain ones, whose families have their own.
 */
export function familyColorsOf(p: ThemePalettes): Record<string, string> {
  if (p === PLAIN_PALETTES) return {};
  const pairs = COLORED_GROUPS.flatMap(g => {
    const own = placeOf(ownGroupColor(g));
    return [...new Set([...p.cables, ...p.sections])].map(color => ({ id: g.id, color, far: Math.hypot(...placeOf(color).map((x, i) => x - own[i])) }));
  }).sort((a, b) => a.far - b.far);
  const out: Record<string, string> = {}, taken = new Set<string>();
  for (const { id, color } of pairs) if (!out[id] && !taken.has(color)) { out[id] = color; taken.add(color); }
  return out;
}
