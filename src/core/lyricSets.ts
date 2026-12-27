// Several lyrics in one song, such as the words in two languages, of which one shows. Song.lyrics are always the ones that show, so that whatever
// deals with lyrics needs not know of others; Song.lyricSets names them all in order and holds the lines of the others. Pure rules. See decision 179.
import { isSung, sanitizeLyrics, withLyrics, type LyricLine } from './lyrics';
import type { Song } from './song';

/** One of the lyrics of a song that has several. lines: its words while others show; missing for the ones that show, which are Song.lyrics. */
export interface LyricSet { name: string; lines?: readonly LyricLine[] }

/** The most lyrics a song can have, and the longest name of them. */
export const MAX_LYRIC_SETS = 12, MAX_LYRICS_NAME = 40;
/** What the lyrics are called that were there before others were added. */
export const FIRST_LYRICS = 'Lyrics';

/** The names of all lyrics of a song that has several, in order; none if it has only one, or no words at all. */
export const lyricNames = (s: Song): string[] => (s.lyricSets ?? []).map(x => x.name);
/** Which of the lyrics show, as an index of lyricNames; −1 for a song without several. */
export const shownLyrics = (s: Song): number => (s.lyricSets ?? []).findIndex(x => !x.lines);

const tidyName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, MAX_LYRICS_NAME).trim();
/** A name that no other lyrics have, by a number after it where it is taken. */
function freeName(name: string, taken: readonly string[]): string {
  const base = tidyName(name) || FIRST_LYRICS, has = (n: string) => taken.some(t => t.toLowerCase() === n.toLowerCase());
  if (!has(base)) return base;
  for (let i = 2; ; i++) { const n = `${base.slice(0, MAX_LYRICS_NAME - 4)} ${i}`; if (!has(n)) return n; }
}

/** The song with these lyrics, the one at an index showing. A single one needs no name. */
function withSets(s: Song, sets: readonly { name: string; lines: readonly LyricLine[] }[], shown: number): Song {
  const { lyricSets: _old, ...rest } = withLyrics(s, sets[shown]?.lines ?? []);
  return sets.length < 2 ? rest : { ...rest, lyricSets: sets.map(({ name, lines }, i) => (i === shown ? { name } : { name, lines })) };
}
/** All lyrics of a song with their lines; one without a name of its own yet, if it has only that. */
const allSets = (s: Song) => (s.lyricSets ?? (s.lyrics ? [{ name: FIRST_LYRICS }] : [])).map(({ name, lines }: LyricSet) => ({ name, lines: lines ?? s.lyrics ?? [] }));

/** The song with others of its lyrics showing. */
export const showLyrics = (s: Song, index: number): Song => (s.lyricSets?.[index]?.lines ? withSets(s, allSets(s), index) : s);

/** The song with further lyrics, which show from then on. lines: what is in them, such as the words there are, to be translated. */
export function addLyrics(s: Song, name: string, lines: readonly LyricLine[] = []): Song {
  const sets = allSets(s);
  return sets.length >= MAX_LYRIC_SETS ? s : withSets(s, [...sets, { name: freeName(name, sets.map(x => x.name)), lines }], sets.length);
}

/** The song with another name for the lyrics that show. */
export function renameLyrics(s: Song, name: string): Song {
  const at = shownLyrics(s), tidy = tidyName(name);
  if (at < 0 || !tidy) return s;
  const free = freeName(tidy, lyricNames(s).filter((_, i) => i !== at));
  return { ...s, lyricSets: s.lyricSets!.map((x, i) => (i === at ? { ...x, name: free } : x)) };
}

/** The song without the lyrics that show; the ones before them show then, if there are others. */
export function removeLyrics(s: Song): Song {
  const at = Math.max(shownLyrics(s), 0);
  return withSets(s, allSets(s).filter((_, i) => i !== at), Math.max(at - 1, 0));
}

/** The song after a change of the lyrics at an index, with the same ones showing as before. */
export function changedLyrics(s: Song, index: number, change: (s: Song) => Song): Song {
  const at = shownLyrics(s);
  return showLyrics(change(showLyrics(s, index)), at);
}

/** The lyrics that do not show, their lines changed by a function; undefined for a song without several. */
export const otherLyrics = (s: Song, change: (lines: readonly LyricLine[]) => readonly LyricLine[]): LyricSet[] | undefined =>
  s.lyricSets?.map(x => (x.lines ? { ...x, lines: change(x.lines) } : x));

/** The lyrics of a song read back: those that show, and the names and lines of all if there are several. */
export function sanitizeLyricSets(shown: unknown, x: unknown): Pick<Song, 'lyrics' | 'lyricSets'> {
  const lyrics = sanitizeLyrics(shown), raw = (Array.isArray(x) ? x : []).filter((l): l is { name: string; lines?: unknown } => typeof (l as LyricSet | null)?.name === 'string').slice(0, MAX_LYRIC_SETS);
  const sets: { name: string; lines: readonly LyricLine[] }[] = [];
  let at = -1;
  for (const { name, lines } of raw) {
    const here = lines === undefined && at < 0;
    if (here) at = sets.length;
    sets.push({ name: freeName(name, sets.map(s => s.name)), lines: here ? lyrics : sanitizeLyrics(lines) });
  }
  // Without a mark of which show, words that are there are lyrics of their own
  if (at < 0 && lyrics.length && sets.length) { sets.unshift({ name: freeName(FIRST_LYRICS, sets.map(s => s.name)), lines: lyrics }); at = 0; }
  if (sets.length < 2) return lyrics.length ? { lyrics } : sets[0]?.lines.some(isSung) ? { lyrics: [...sets[0].lines] } : {};
  const { lyrics: now, lyricSets } = withSets({} as Song, sets.slice(0, MAX_LYRIC_SETS), Math.max(at, 0));
  return { ...(now ? { lyrics: now } : {}), ...(lyricSets ? { lyricSets } : {}) };
}
