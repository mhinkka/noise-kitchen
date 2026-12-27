// Lyrics as LRC files, the usual text files of lyrics: each line begins with the time at which it is sung, as [01:23.45], and in the enhanced
// form each word with one too, as <01:23.45>. Times count from the start of the song. A file without any times is plain words.
import { beatAtSecs, isSung, secsAtBeat, tidyBeat, tidyWords, type LyricLine, type LyricWord } from './lyrics';
import { songName } from './songShare';
import type { Song } from './song';
import type { Tempo } from './songTime';

/** What a file holds. timed: whether any line has a time; title: the song's name, if it says. */
export interface LrcFile { lines: LyricLine[]; timed: boolean; title?: string }

/** A time, minutes and seconds with decimals; some programs write a colon before those. */
const TIME = String.raw`(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)`;
const LINE_TIMES = new RegExp(String.raw`^\s*((?:\[${TIME}\]\s*)+)`), WORD_TIME = new RegExp(`<${TIME}>`, 'g');
/** What a file says of itself, as [ti:Name]. */
const TAG = /^\s*\[([a-z#]+):(.*)\]\s*$/i;
/** How far apart lines are put that a file gives one time, in seconds: the finest it can say. */
const FINEST = 0.01;

const secsOf = (min: string, sec: string) => Number(min) * 60 + Number(sec.replace(':', '.'));

/** A line's text without the times of its words, and those, each with the place where the word begins. */
function wordsOf(raw: string): { text: string; words: { at: number; secs: number }[] } {
  let text = '', from = 0, secs: number | undefined;
  const words: { at: number; secs: number }[] = [];
  /** The text up to a time. Spaces stand on both sides of the times in many files, and one is enough. */
  const add = (piece: string) => {
    const s = !text || /\s$/.test(text) ? piece.trimStart() : piece, lead = s.length - s.trimStart().length;
    if (secs !== undefined && s.trim()) { words.push({ at: text.length + lead, secs }); secs = undefined; }
    text += s;
  };
  for (const m of raw.matchAll(WORD_TIME)) { add(raw.slice(from, m.index)); secs = secsOf(m[1], m[2]); from = m.index + m[0].length; }
  add(raw.slice(from));
  return { text: text.trimEnd(), words };
}

/** Reads the text of a file, for a song with this tempo. */
export function readLrc(file: string, tempo: Tempo): LrcFile {
  let title: string | undefined, offset = 0;
  /** Lines with a time, each with those without one that follow it; and those before any. */
  const timed: { secs: number; line: LyricLine; words: { at: number; secs: number }[]; after: string[] }[] = [], before: string[] = [];
  let last: string[] = before;
  for (const raw of file.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
    const times = LINE_TIMES.exec(raw), tag = times ? null : TAG.exec(raw);
    if (tag) {
      const key = tag[1].toLowerCase(), value = tag[2].trim();
      if (key === 'ti') title = value || undefined;
      if (key === 'offset') offset = (Number(value) || 0) / 1000; // a number above 0 means that the words come sooner
      continue;
    }
    const { text, words } = wordsOf(times ? raw.slice(times[0].length) : raw);
    const at = times ? [...times[1].matchAll(new RegExp(TIME, 'g'))].map(m => secsOf(m[1], m[2])) : words.length ? [words[0].secs] : [];
    if (!at.length) { last.push(text); continue; }
    // Of a line sung several times, the words have the times of the first
    const made = at.map(secs => ({ secs, line: { text }, words: words.map(w => ({ ...w, secs: w.secs - at[0] + secs })), after: [] as string[] }));
    timed.push(...made);
    last = made[0].after;
  }
  const plain = (texts: readonly string[]): LyricLine[] => texts.map(text => ({ text }));
  const trimmed = (lines: LyricLine[]) => {
    const first = lines.findIndex(l => isSung(l) || l.beat !== undefined);
    let end = lines.length;
    while (end > 0 && !isSung(lines[end - 1]) && lines[end - 1].beat === undefined) end--;
    return first < 0 ? [] : lines.slice(first, end);
  };
  let latest = -Infinity;
  const lines = timed.sort((a, b) => a.secs - b.secs).flatMap(({ secs, line, words, after }) => {
    latest = Math.max(latest + FINEST, Math.max(0, secs - offset));
    const beat = beatAtSecs(tempo, latest), beats = tidyWords(words.map((w): LyricWord => [w.at, Math.max(0, tidyBeat(beatAtSecs(tempo, w.secs - offset) - beat))]), line.text);
    return [{ ...line, beat, ...(beats.length ? { words: beats } : {}) }, ...plain(after)];
  });
  return { lines: trimmed([...plain(before), ...lines]), timed: timed.length > 0, ...(title ? { title } : {}) };
}

/** Hundredths of a second as a file writes them. */
const written = (cs: number) => `${String(Math.floor(cs / 6000)).padStart(2, '0')}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;

/** The lyrics of a song as the text of a file. Lines without a place stand in it without a time. */
export function writeLrc(s: Song): string {
  let last = -1;
  const lines = (s.lyrics ?? []).map(({ text, beat, words = [] }) => {
    if (beat === undefined) return text;
    // Two lines never share a time, or their order would be lost
    const own = last = Math.max(last + 1, Math.round(secsAtBeat(s, beat) * 100));
    let line = '', from = 0, latest = own;
    for (const [at, beats] of words) {
      latest = Math.max(latest, Math.round(secsAtBeat(s, beat + beats) * 100));
      line += `${text.slice(from, at)}<${written(latest)}>`;
      from = at;
    }
    return `[${written(own)}]${line}${text.slice(from)}`;
  });
  return [`[ti:${songName(s).replace(/[\r\n\]]/g, ' ')}]`, ...lines, ''].join('\n');
}
