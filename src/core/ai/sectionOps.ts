// The assistant's operations on the sections of a song and on its bars (part of edit_song): naming the parts, moving, copying and deleting
// them with all that is in them, and putting bars in or taking them out. The rules are in core/sections.ts.
import { barAt, beatOfBar } from '../bars';
import { emptyBars, overLimit } from '../rearrange';
import { colorSection, copySection, deleteSection, deleteTime, insertTime, moveSection, placedSections, sectionsFrom, type PlacedSection } from '../sections';
import { barCount, lastBarEnd, MAX_SECTION_NAME, MAX_SECTIONS, type Song } from '../song';
import { Fields } from './opFields';
import { ToolInputError } from './toolInput';

/** The names of these operations. */
export const SECTION_OPS = ['setSections', 'moveSection', 'copySection', 'deleteSection', 'insertBars', 'deleteBars'] as const;
/** One of them. */
export type SectionOp = typeof SECTION_OPS[number];
/** Whether an operation is one of them. */
export const isSectionOp = (op: string): op is SectionOp => (SECTION_OPS as readonly string[]).includes(op);

/** The last bar a place can be given in, and the most bars put in at once. */
const MAX_BAR = 10_000, MOST_BARS = 999;
/** What stands for the place after the last section. */
const AT_END = 'end';

const quoted = (name: string) => `“${name}”`;
const barsText = (bars: number) => (bars === 1 ? 'a bar' : `${bars} bars`);

/** The section of a name, its capitals ignored. */
function sectionNamed(s: Song, name: string): PlacedSection {
  const all = placedSections(s), found = all.find(x => x.name.toLowerCase() === name.trim().toLowerCase());
  if (!found) throw new ToolInputError(all.length ? `There is no section ${quoted(name)}. The sections: ${all.map(x => x.name).join(', ')}.` : 'The song has no sections. Name them with setSections first.');
  return found;
}

/** The sections of setSections: each with its name and the bar it starts at. */
function sectionsGiven(s: Song, list: unknown[]) {
  if (list.length > MAX_SECTIONS) throw new ToolInputError(`A song can have ${MAX_SECTIONS} sections.`);
  const starts = list.map((x, i) => {
    const f = new Fields((x && typeof x === 'object' && !Array.isArray(x) ? x : {}) as Record<string, unknown>, `setSections, section ${i + 1}`);
    const name = f.str('name').trim(), bar = f.whole('bar', 1, MAX_BAR), color = f.optStr('color')?.toLowerCase();
    f.done();
    if (color && !/^#[0-9a-f]{6}$/.test(color)) throw new ToolInputError(`setSections, section ${i + 1}: “color” must be a colour as #rrggbb.`);
    if (!name || name.length > MAX_SECTION_NAME) throw new ToolInputError(`setSections, section ${i + 1}: “name” must have 1 to ${MAX_SECTION_NAME} characters.`);
    return { name, start: beatOfBar(s, bar), color };
  });
  if (new Set(starts.map(x => x.start)).size < starts.length) throw new ToolInputError('setSections: two sections cannot start at the same bar.');
  const own = new Map(placedSections(s).map(x => [x.name.toLowerCase(), x.color]));
  const made: Song = { ...s, sections: sectionsFrom(starts, Math.max(lastBarEnd(s) ?? 0, ...starts.map(x => barAt(s, x.start).end))) };
  // A section keeps the colour the user gave it, by its name, unless another is given
  return placedSections(made).reduce((x, p) => colorSection(x, p.index, starts.find(g => g.start === p.start)?.color ?? own.get(p.name.toLowerCase())), made).sections ?? [];
}

/** Applies one of these operations: the song after it, and what it did, in the user's words. */
export function applySectionOp(s: Song, op: SectionOp, f: Fields): { song: Song; text: string } {
  const done = run(s, op, f), problem = overLimit(done.song);
  if (problem) throw new ToolInputError(`${op}: ${problem}`);
  return done;
}

function run(s: Song, op: SectionOp, f: Fields): { song: Song; text: string } {
  /** Where `before` says: the place among the sections, and the words for it. */
  const place = () => {
    const name = f.str('before');
    if (name.trim().toLowerCase() === AT_END && !placedSections(s).some(x => x.name.toLowerCase() === AT_END)) return { to: s.sections?.length ?? 0, words: 'to the end' };
    const x = sectionNamed(s, name);
    return { to: x.index, words: `before ${quoted(x.name)}` };
  };
  switch (op) {
    case 'setSections': {
      const { sections: _old, ...plain } = s, sections = sectionsGiven(s, f.list('sections'));
      return sections.length ? { song: { ...plain, sections }, text: `Named the sections: ${sections.map(x => x.name).join(', ')}` } : { song: plain, text: 'Removed the names of the sections' };
    }
    case 'moveSection': {
      const it = sectionNamed(s, f.str('section')), { to, words } = place(), song = moveSection(s, it.index, to);
      if (song === s) throw new ToolInputError(`${quoted(it.name)} is there already.`);
      return { song, text: `Moved ${quoted(it.name)} ${words}` };
    }
    case 'copySection': {
      const it = sectionNamed(s, f.str('section')), { to, words } = f.has('before') ? place() : { to: it.index + 1, words: 'right after it' }, song = copySection(s, it.index, to);
      return { song, text: `Copied ${quoted(it.name)} ${words}, as ${quoted(song.sections?.[to]?.name ?? it.name)}` };
    }
    case 'deleteSection': {
      const it = sectionNamed(s, f.str('section'));
      return { song: deleteSection(s, it.index), text: `Deleted ${quoted(it.name)} and its bars` };
    }
    case 'insertBars': {
      const bar = f.whole('bar', 1, MAX_BAR), bars = f.whole('bars', 1, MOST_BARS), last = barCount(s);
      if (bar > last) throw new ToolInputError(`The song ends at bar ${last}, so there is nothing to move later: clips can be added after it as it is.`);
      return { song: insertTime(s, beatOfBar(s, bar), emptyBars(s, beatOfBar(s, bar), bars)), text: `Inserted ${bars === 1 ? 'an empty bar' : `${bars} empty bars`} before bar ${bar}` };
    }
    case 'deleteBars': {
      const bar = f.whole('bar', 1, MAX_BAR), bars = f.whole('bars', 1, MAX_BAR), last = barCount(s);
      if (bar + bars - 1 > last) throw new ToolInputError(`The song has bars 1 to ${last}.`);
      return { song: deleteTime(s, beatOfBar(s, bar), beatOfBar(s, bar + bars)), text: `Deleted ${barsText(bars)} from bar ${bar} on` };
    }
  }
}
