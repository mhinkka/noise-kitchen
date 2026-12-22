// The sections of a song, such as Verse and Chorus: named parts that lie end to end from its first beat, so each is only a name and a length.
// Naming them and moving their edges changes no music; moving, copying and deleting them takes along all that is in them, on all tracks.
// Their edges are on bar lines. See decisions 64 and 65.
import { SECTION_COLORS } from './cableColors';
import { deleteBeats, insertBeats, rearranged } from './rearrange';
import { lastBarEnd, MAX_SECTION_NAME, MAX_SECTIONS, sectionsEnd, type Song, type SongSection } from './song';
import { snapDown } from './timeline';

/** The names on offer, in the order a song often has them. */
export const SECTION_NAMES = ['Intro', 'Verse', 'Pre-chorus', 'Chorus', 'Bridge', 'Break', 'Solo', 'Outro'] as const;

/** A name without its number at the end: Verse 2 is a Verse. */
const plain = (name: string) => name.trim().replace(/\s*\d+$/, '').toLowerCase();

/** The colour a name gives a section, out of a palette, so that all verses look alike: those of SECTION_NAMES in order, any for other names. */
export function colorOfName(name: string, palette: readonly string[] = SECTION_COLORS): string {
  const own = plain(name), known = SECTION_NAMES.findIndex(n => n.toLowerCase() === own);
  if (known >= 0) return palette[known % palette.length];
  let sum = 0;
  for (const c of own) sum = (sum * 31 + c.charCodeAt(0)) % 9973;
  return palette[sum % palette.length];
}

/** The colour a section shows: its own, or that of its name. */
export const sectionColor = (x: Pick<SongSection, 'name' | 'color'>, palette?: readonly string[]): string => x.color ?? colorOfName(x.name, palette);

/** A section in its place, in beats. index: which of the song's sections it is. */
export interface PlacedSection extends SongSection { index: number; start: number; end: number }

/** The song's sections in their places. */
export function placedSections({ sections = [] }: Pick<Song, 'sections'>): PlacedSection[] {
  let at = 0;
  return sections.map((x, index) => ({ ...x, index, start: at, end: (at += x.length) }));
}

/** A placed section without its place, as a song keeps it. */
const unplaced = ({ index: _index, start: _start, end: _end, ...x }: PlacedSection): SongSection => x;

/** The section a beat is in, if any. */
export const sectionAt = (s: Song, beat: number): PlacedSection | undefined => placedSections(s).find(x => beat >= x.start && beat < x.end);

/** The song with other sections; without any, the field is left out. */
function withSections({ sections: _old, ...s }: Song, sections: readonly SongSection[]): Song {
  const left = sections.filter(x => x.length > 1e-6);
  return left.length ? { ...s, sections: left } : s;
}

/** A name as it is, or with the next number if other sections have it: Verse, Verse 2, Verse 3. except: a section that does not count, as it is the one named. */
export function freeName(s: Pick<Song, 'sections'>, name: string, except?: number): string {
  const taken = new Set((s.sections ?? []).filter((_, i) => i !== except).map(x => x.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  const own = name.replace(/\s*\d+$/, '') || name;
  let n = 2;
  while (taken.has(`${own} ${n}`.toLowerCase())) n++;
  return `${own} ${n}`;
}

/**
 * Sections from where they start, in beats, with one to a start: each goes on to the next, and the last to `end`, for `least` beats at the least.
 * If the first starts later than the song, an Intro comes before it. Names that repeat are numbered.
 */
export function sectionsFrom(starts: readonly { start: number; name: string }[], end: number, least = 0): SongSection[] {
  const inOrder = [...starts].sort((a, b) => a.start - b.start);
  if (inOrder.length && inOrder[0].start > 0) inOrder.unshift({ start: 0, name: 'Intro' });
  return inOrder.slice(0, MAX_SECTIONS).reduce<SongSection[]>((sections, { start, name }, i) =>
    [...sections, { name: freeName({ sections }, name.trim().slice(0, MAX_SECTION_NAME)), length: Math.max(least, (inOrder[i + 1]?.start ?? end) - start) }], []);
}

/**
 * The song with a section starting at the bar a beat is in. It goes on to the end of the section it cuts in two, or else to the end of the song.
 * The one before it goes on to where it starts; without one, the start of the song becomes an Intro. Where a section starts already, that one gets the name.
 */
export function startSection(s: Song, beat: number, name: string): Song {
  const at = snapDown(beat, s.beatsPerBar), here = sectionAt(s, at), sections = [...s.sections ?? []];
  if (here && at === here.start) return renameSection(s, here.index, name);
  if (here) sections.splice(here.index, 1, { ...unplaced(here), length: at - here.start }, { name, length: here.end - at });
  else {
    const gap = at - sectionsEnd(s), last = sections.pop();
    if (last) sections.push({ ...last, length: last.length + gap });
    else if (gap > 0) sections.push({ name: freeName({ ...s, sections: [{ name, length: 1 }] }, 'Intro'), length: gap });
    sections.push({ name, length: Math.max(s.beatsPerBar, (lastBarEnd(s) ?? 0) - at) });
  }
  return withSections(s, sections);
}

/** The song with a section named otherwise. */
export const renameSection = (s: Song, index: number, name: string): Song =>
  (!s.sections?.[index] || s.sections[index].name === name ? s : { ...s, sections: s.sections.map((x, i) => (i === index ? { ...x, name } : x)) });

/** The song with a section in a colour of its own, or, without one, in that of its name. */
export const colorSection = (s: Song, index: number, color?: string): Song =>
  (!s.sections?.[index] || s.sections[index].color === color ? s
    : { ...s, sections: s.sections.map(({ color: old, ...x }, i) => (i === index ? { ...x, ...(color ? { color } : {}) } : { ...x, ...(old ? { color: old } : {}) })) });

/** The song without a section's name: the one before it goes on over its bars, or, for the first, the one after starts earlier. The music stays. */
export function removeSection(s: Song, index: number): Song {
  const gone = s.sections?.[index];
  if (!gone) return s;
  const takes = index ? index - 1 : 1;
  return withSections(s, s.sections!.map((x, i) => (i === takes ? { ...x, length: x.length + gone.length } : x)).filter((_, i) => i !== index));
}

/** The song with the end of a section on another beat, on a bar line. The section after it starts there; each keeps a bar at least. The music stays. */
export function moveSectionEnd(s: Song, index: number, beat: number): Song {
  const all = placedSections(s), it = all[index], next = all[index + 1], bar = s.beatsPerBar;
  if (!it) return s;
  const low = it.start + Math.min(bar, it.length), high = next ? next.end - Math.min(bar, next.length) : Infinity;
  const end = Math.max(low, Math.min(high, Math.round(beat / bar) * bar));
  if (Math.abs(end - it.end) < 1e-6) return s;
  return withSections(s, s.sections!.map((x, i) => (i === index ? { ...x, length: end - it.start } : i === index + 1 ? { ...x, length: next.end - end } : x)));
}

/** The song with its sections, and all that is in them, in another order; one can come twice. What comes after the last stays last. */
function reordered(s: Song, order: readonly PlacedSection[]): Song {
  return withSections(rearranged(s, [...order.map(x => ({ from: x.start, to: x.end })), { from: sectionsEnd(s), to: Infinity }]), order.map(unplaced));
}

/** Where a section dropped on a beat goes: before the section with this index, or after the last one, whichever edge is nearer. */
export function dropPlace(s: Song, beat: number): number {
  const all = placedSections(s), i = all.findIndex(x => beat < (x.start + x.end) / 2);
  return i < 0 ? all.length : i;
}

/** Where a section comes to stand when it is moved before the one with the index `to`. */
export const placeAfterMove = (index: number, to: number) => (to > index ? to - 1 : to);

/** The song with a section, and all that is in it, moved before the one with the index `to`, or after the last. */
export function moveSection(s: Song, index: number, to: number): Song {
  const all = placedSections(s), it = all[index];
  if (!it || to < 0 || to > all.length || placeAfterMove(index, to) === index) return s;
  const order = all.filter(x => x !== it);
  order.splice(placeAfterMove(index, to), 0, it);
  return reordered(s, order);
}

/** The song with a copy of a section, and of all that is in it, before the one with the index `to`, or after the last. The copy gets the next number. */
export function copySection(s: Song, index: number, to: number): Song {
  const order = placedSections(s), it = order[index];
  if (!it || to < 0 || to > order.length) return s;
  order.splice(to, 0, { ...it, name: freeName(s, it.name) });
  return reordered(s, order);
}

/** The song without a section and its bars, for all tracks. What comes after moves up. */
export function deleteSection(s: Song, index: number): Song {
  const it = placedSections(s)[index];
  return it ? deleteTime(s, it.start, it.end) : s;
}

/** The song with empty beats put in at a beat, for all tracks. The section they come into grows, or the one before where another starts. */
export function insertTime(s: Song, at: number, beats: number): Song {
  const all = placedSections(s), grows = at < sectionsEnd(s) ? all.filter(x => x.start < at).pop()?.index ?? 0 : -1;
  return withSections(insertBeats(s, at, beats), all.map((x, i) => ({ ...unplaced(x), length: x.length + (i === grows ? beats : 0) })));
}

/** The song without the beats from one up to another, for all tracks. Sections get shorter by what they lose, and go if nothing is left of them. */
export function deleteTime(s: Song, from: number, to: number): Song {
  return withSections(deleteBeats(s, from, to), placedSections(s).map(x => ({ ...unplaced(x), length: x.length - Math.max(0, Math.min(x.end, to) - Math.max(x.start, from)) })));
}
