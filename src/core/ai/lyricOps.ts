// The assistant's operation on the lyrics of a song (part of edit_song), and how it reads them: each line with the bar where it is sung. The
// rules are in core/lyrics.ts.
import { barOfBeat, beatOfBar } from '../bars';
import { editedLyrics, isSung, MAX_LYRIC_LINES, MAX_LYRIC_TEXT, tidyBeat, withLyrics, type LyricLine } from '../lyrics';
import { addLyrics, lyricNames, MAX_LYRIC_SETS, MAX_LYRICS_NAME, removeLyrics, showLyrics, shownLyrics } from '../lyricSets';
import type { Song } from '../song';
import { Fields } from './opFields';
import { ToolInputError } from './toolInput';

/** The names of these operations. */
export const LYRIC_OPS = ['setLyrics', 'showLyrics'] as const;
/** Whether an operation is one of them. */
export const isLyricOp = (op: string): op is typeof LYRIC_OPS[number] => (LYRIC_OPS as readonly string[]).includes(op);

/** The last bar a line can be given. */
const MAX_BAR = 10_000;
/** A bar number with as many decimals as it takes to find the beat again. */
const barText = (s: Song, beat: number) => `bar ${Number(barOfBeat(s, beat).toFixed(4))}`;

/** The lyrics as read_song gives them: a text for each line. */
export const describeLyrics = (s: Song): string[] | undefined =>
  s.lyrics?.map(l => `${l.beat === undefined ? isSung(l) ? 'no time: ' : '' : `${barText(s, l.beat)}: `}${isSung(l) ? l.text : l.beat === undefined ? '' : '(nobody sings from here)'}`);

/** The lyrics in few words, for the summary of a song. */
export function lyricsInShort(s: Song): string | undefined {
  const sung = s.lyrics?.filter(isSung) ?? [], placed = sung.flatMap(l => l.beat ?? []);
  if (!sung.length) return undefined;
  return `${sung.length} ${sung.length === 1 ? 'line' : 'lines'}, ${placed.length ? `sung from ${barText(s, placed[0])} to ${barText(s, placed[placed.length - 1])}` : 'without times'}`;
}

/** All lyrics of a song that has several, for read_song: their names, and the lines of those that do not show. */
export const describeLyricSets = (s: Song) => s.lyricSets?.map((x, i) => (x.lines ? { name: x.name, lines: describeLyrics(showLyrics(s, i)) ?? [] } : { name: x.name, shown: true }));

/** Which lyrics of a song have a name, or −1. */
const lyricsNamed = (s: Song, name: string) => lyricNames(s).findIndex(n => n.toLowerCase() === name.trim().toLowerCase());

/** Applies one of these operations: the song after it, and what it did, in the user's words. */
export function applyLyricOp(s: Song, op: typeof LYRIC_OPS[number], f: Fields): { song: Song; text: string } {
  if (op === 'showLyrics') {
    const name = f.str('name'), at = lyricsNamed(s, name);
    if (at < 0) throw new ToolInputError(`showLyrics: there are no lyrics called “${name}”. ${lyricNames(s).length ? `The song has ${lyricNames(s).join(', ')}.` : 'The song does not have several lyrics.'}`);
    return { song: showLyrics(s, at), text: `Showed the lyrics “${lyricNames(s)[at]}”` };
  }
  const name = f.optStr('name')?.trim();
  if (!name) return setLyrics(s, f);
  const at = lyricsNamed(s, name);
  if (at >= 0) {
    const change = setLyrics(showLyrics(s, at), f), gone = !change.song.lyrics;
    // Those that showed go on showing
    const kept = shownLyrics(s), song = gone ? removeLyrics(showLyrics(s, at)) : showLyrics(change.song, kept);
    return { song: gone && at !== kept ? showLyrics(song, kept - (at < kept ? 1 : 0)) : song, text: `${change.text} of “${lyricNames(s)[at]}”` };
  }
  if (name.length > MAX_LYRICS_NAME) throw new ToolInputError(`setLyrics: a name can have ${MAX_LYRICS_NAME} characters.`);
  if (lyricNames(s).length >= MAX_LYRIC_SETS) throw new ToolInputError(`A song can have ${MAX_LYRIC_SETS} lyrics.`);
  // Written over a copy of those there, so that lines of a translation take their times
  const { song, text } = setLyrics(addLyrics(s, name, s.lyrics), f);
  if (!song.lyrics) throw new ToolInputError(`setLyrics: there are no lyrics called “${name}” to remove.`);
  return { song: s.lyrics && !s.lyricSets ? showLyrics(song, 0) : showLyrics(song, shownLyrics(s)), text: `${text} of “${name}”` };
}

/** Sets the lines of the lyrics that show. */
function setLyrics(s: Song, f: Fields): { song: Song; text: string } {
  const list = f.list('lines');
  if (list.length > MAX_LYRIC_LINES) throw new ToolInputError(`Lyrics can have ${MAX_LYRIC_LINES} lines.`);
  const given = list.map((x, i) => {
    if (typeof x === 'string') return { text: x };
    const line = new Fields((x && typeof x === 'object' && !Array.isArray(x) ? x : {}) as Record<string, unknown>, `setLyrics, line ${i + 1}`);
    const text = line.str('text'), bar = line.optNum('bar', 1, MAX_BAR);
    line.done();
    return { text, bar };
  });
  given.forEach(({ text }, i) => {
    if (/[\r\n]/.test(text)) throw new ToolInputError(`setLyrics, line ${i + 1}: a line cannot hold a line break. Give each line by itself.`);
    if (text.length > MAX_LYRIC_TEXT) throw new ToolInputError(`setLyrics, line ${i + 1}: a line can have ${MAX_LYRIC_TEXT} characters.`);
  });
  // Lines that stay keep their places, unless given others
  const kept = given.length ? editedLyrics(s.lyrics ?? [], given.map(l => l.text).join('\n')) : [];
  let last = -1;
  const lines = kept.map((l, i): LyricLine => {
    const { bar } = given[i];
    const line = bar === undefined ? l : { ...l, beat: tidyBeat(beatOfBar(s, bar)) };
    if (line.beat === undefined) return line;
    if (line.beat <= last) throw new ToolInputError(`setLyrics, line ${i + 1}: it would be sung no later than a line before it. Bars must rise from line to line${bar === undefined ? '; this line kept the bar it had, so give it a new one' : ''}.`);
    last = line.beat;
    return line;
  });
  const song = withLyrics(s, lines), sung = song.lyrics?.filter(isSung).length ?? 0;
  if (!sung) return { song: withLyrics(s, []), text: 'Removed the lyrics' };
  const placed = song.lyrics!.filter(l => isSung(l) && l.beat !== undefined).length;
  return { song, text: `Set the lyrics: ${sung} ${sung === 1 ? 'line' : 'lines'}, ${placed === sung ? 'all with their times' : placed ? `${placed} of them with times` : 'without times'}` };
}
