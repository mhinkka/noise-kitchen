// The lyrics of a song: lines of text, each with the beat it is sung from once it has been placed. A line lasts until the next, and an empty
// line with a place is a rest: nobody sings from there on. Pure rules; the views are in ui/lyrics/. See decision 175.
import type { Song } from './song';
import { beatsBack, beatsIn, MAX_BEAT, secondsBetween, type Tempo } from './songTime';
import { swung, type Swing } from './swing';

/** A line of the lyrics. beat: where it is sung from, as written, before any swing; missing until it is placed. */
export interface LyricLine { text: string; beat?: number }

/** The most lines a song keeps, and the longest one, in characters. */
export const MAX_LYRIC_LINES = 1000, MAX_LYRIC_TEXT = 300;

/** Slack for comparing beats. */
const HAIR = 1e-6;

/** Whether somebody sings in a line, rather than it being a rest or only space between two verses. */
export const isSung = (l: LyricLine) => !!l.text.trim();

/** A line without its place. */
const unplaced = ({ text }: LyricLine): LyricLine => ({ text });

/** Text kept on one line and no longer than allowed. */
const tidyLine = (text: string) => text.replace(/[\r\n\t]/g, ' ').slice(0, MAX_LYRIC_TEXT);

/** Lines whose places rise along the text: one placed no later than a line before it keeps its text only. */
function inOrder(lines: readonly LyricLine[]): LyricLine[] {
  let last = -Infinity;
  return lines.map(l => {
    if (l.beat === undefined) return l;
    if (!(l.beat > last)) return unplaced(l);
    last = l.beat;
    return l;
  });
}

/** Lyrics read back from storage: text only where it is text, and places that make sense. */
export function sanitizeLyrics(x: unknown): LyricLine[] {
  const lines = (Array.isArray(x) ? x : []).flatMap((l: Partial<LyricLine> | null): LyricLine[] => {
    if (!l || typeof l.text !== 'string') return [];
    const text = tidyLine(l.text);
    return [typeof l.beat === 'number' && l.beat >= 0 && l.beat <= MAX_BEAT ? { text, beat: l.beat } : { text }];
  }).slice(0, MAX_LYRIC_LINES);
  return lines.some(l => isSung(l)) ? inOrder(lines) : [];
}

/** The song with other lyrics; without any words, the field is left out. */
export function withLyrics({ lyrics: _old, ...s }: Song, lines: readonly LyricLine[]): Song {
  return lines.some(isSung) ? { ...s, lyrics: lines.slice(0, MAX_LYRIC_LINES) } : s;
}

// ---------------------------------------------------------------------------------------------------
// The text

/** The words alone, a line to a line. */
export const lyricsText = (lines: readonly LyricLine[]) => lines.map(l => l.text).join('\n');

/** The most lines that count as one that was reworded: a larger change is other words, whose places are not known. */
const REWORDED = 2;

/** Where two lists have the same lines, as pairs of indexes: the longest run of them in order. */
function commonLines(a: readonly string[], b: readonly string[]): [number, number][] {
  // What is alike at either end, which when typing is all but one line
  let head = 0, tail = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const n = a.length - head - tail, m = b.length - head - tail, pairs: [number, number][] = [];
  for (let i = 0; i < head; i++) pairs.push([i, i]);
  if (n && m) {
    // How many lines are alike from here on, for each pair of places
    const most = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) most[i][j] = a[head + i] === b[head + j] ? most[i + 1][j + 1] + 1 : Math.max(most[i + 1][j], most[i][j + 1]);
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[head + i] === b[head + j]) pairs.push([head + i++, head + j++]);
      else if (most[i + 1][j] >= most[i][j + 1]) i++;
      else j++;
    }
  }
  for (let i = tail; i > 0; i--) pairs.push([a.length - i, b.length - i]);
  return pairs;
}

/** The lyrics after their text was edited. Lines that are still there keep their places, and so does one that was reworded. */
export function editedLyrics(old: readonly LyricLine[], text: string): LyricLine[] {
  const texts = text.replace(/\r\n?/g, '\n').split('\n').slice(0, MAX_LYRIC_LINES).map(tidyLine), out = texts.map((t): LyricLine => ({ text: t }));
  const place = (from: number, to: number) => { if (old[from]?.beat !== undefined && out[to]) out[to] = { ...out[to], beat: old[from].beat }; };
  let i = 0, j = 0;
  for (const [a, b] of [...commonLines(old.map(l => l.text), texts), [old.length, texts.length]]) {
    if (a - i <= REWORDED) for (let k = 0; k < Math.min(a - i, b - j); k++) place(i + k, j + k);
    place(a, b);
    i = a + 1;
    j = b + 1;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Places

/** The first line that is sung, from an index on; the number of lines if there is none. */
export function nextSung(lines: readonly LyricLine[], from: number): number {
  const i = lines.findIndex((l, k) => k >= from && isSung(l));
  return i < 0 ? lines.length : i;
}

/** The lines with one of them sung from a beat on. Others that would then be out of order lose their places; lost: how many sung ones did. */
export function placeLine(lines: readonly LyricLine[], index: number, beat: number): { lines: LyricLine[]; lost: number } {
  let lost = 0;
  const next = lines.map((l, i) => {
    if (i === index) return { ...l, beat };
    if (l.beat === undefined || (i < index ? l.beat < beat : l.beat > beat)) return l;
    if (isSung(l)) lost++;
    return unplaced(l);
  });
  return { lines: next, lost };
}

/** The lines with a rest from a beat on, before the line with an index: in the space there if there is some, or else as a line of its own. at: the index of that line now. */
export function placeRest(lines: readonly LyricLine[], index: number, beat: number): { lines: LyricLine[]; at: number; lost: number } {
  let first = index;
  while (first > 0 && !isSung(lines[first - 1])) first--;
  if (first < index) return { ...placeLine(lines, first, beat), at: index };
  if (lines.length >= MAX_LYRIC_LINES) return { lines: [...lines], at: index, lost: 0 };
  return { ...placeLine([...lines.slice(0, index), { text: '' }, ...lines.slice(index)], index, beat), at: index + 1 };
}

/** The lines with the last place before an index taken back. at: the line that waits for a place then; beat: where it was. Undefined without one. */
export function takeBack(lines: readonly LyricLine[], index: number): { lines: LyricLine[]; at: number; beat: number } | undefined {
  for (let i = Math.min(index, lines.length) - 1; i >= 0; i--) {
    const { beat } = lines[i];
    if (beat !== undefined) return { lines: lines.map((l, k) => (k === i ? unplaced(l) : l)), at: nextSung(lines, i), beat };
  }
  return undefined;
}

/** The lines without any places. */
export const clearPlaces = (lines: readonly LyricLine[]): LyricLine[] => lines.map(unplaced);

/** The lines all sung some seconds later, or earlier for a number below 0, but none before the song. */
export function shiftLines(lines: readonly LyricLine[], tempo: Tempo, seconds: number): LyricLine[] {
  const first = lines.find(l => l.beat !== undefined)?.beat;
  if (first === undefined) return [...lines];
  const by = Math.max(seconds, -secondsBetween(tempo, 0, first));
  const moved = (beat: number) => tidyBeat(by < 0 ? Math.max(0, beat - beatsBack(tempo, beat, -by)) : Math.min(MAX_BEAT, beat + beatsIn(tempo, beat, by)));
  return Math.abs(by) < HAIR ? [...lines] : inOrder(lines.map(l => (l.beat === undefined ? l : { ...l, beat: moved(l.beat) })));
}

/** A beat as fine as a share link keeps it. */
export const tidyBeat = (beat: number) => Math.round(beat * 1e4) / 1e4;

// ---------------------------------------------------------------------------------------------------
// While the song plays

/** A line with a place, for finding what is sung. index: which line; at: the beat it is heard from, swing counted. */
export interface PlacedLine { index: number; at: number; sung: boolean }

/** The lines with places, in order. */
export const placedLines = (lines: readonly LyricLine[], swing?: Swing): PlacedLine[] =>
  lines.flatMap((l, index) => (l.beat === undefined ? [] : [{ index, at: swung(l.beat, swing), sung: isSung(l) }]));

/** What is sung at a moment. line: the index of the line that began last, or null before the first; wait: in a longer rest, how many whole seconds are left until someone sings, or null. */
export interface LyricMoment { line: number | null; wait: number | null }

/** The shortest rest that is counted down, in seconds. */
export const LONG_REST = 4;

/** What is sung at a beat. until: where the song goes back or ends, past which nothing is waited for. */
export function lyricsAt(placed: readonly PlacedLine[], tempo: Tempo, beat: number, until = Infinity): LyricMoment {
  let i = -1;
  while (i + 1 < placed.length && placed[i + 1].at <= beat + HAIR) i++;
  const now = placed[i], line = now?.index ?? null;
  if (now?.sung) return { line, wait: null };
  const next = placed.slice(i + 1).find(p => p.sung);
  if (!next || next.at >= until || secondsBetween(tempo, now?.at ?? 0, next.at) <= LONG_REST) return { line, wait: null };
  return { line, wait: Math.ceil(secondsBetween(tempo, beat, next.at) - HAIR) };
}
