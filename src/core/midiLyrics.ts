// The lyrics of a song in a MIDI file, syllable by syllable: as lyric events, or in karaoke files as texts, where a slash starts a line and a
// backslash a verse. Programs differ in how they end a line in lyric events, so either line break counts, and two in a row leave a line empty.
import { isSung, MAX_LYRIC_LINES, MAX_LYRIC_TEXT, tidyWords, type LyricLine, type LyricWord } from './lyrics';
import type { MidiFile, MidiTrack, MidiWord } from './midiFile';
import type { Song } from './song';
import { swung } from './swing';

/** The fewest syllables that are taken for lyrics. */
const FEWEST = 2;
/** Where a file ends no lines, one ends at a pause of so many beats, or at the first word past so many characters. */
const PAUSE = 2, LONG = 48;

/** Whether the texts of a track are the words of a karaoke file, by its marks. */
export const isKaraoke = (words: readonly MidiWord[]) => words.filter(w => /^[\\/]/.test(w.text)).length > 1 || words.some(w => /^@K/i.test(w.text));

/** The syllables of a file: those of the track with the most lyric events, or if none has any, of the karaoke track with the most. Files often have both, saying the same. */
function syllablesOf(file: MidiFile): { track: MidiTrack; words: MidiWord[]; karaoke: boolean } | undefined {
  const of = (kind: MidiWord['kind'], fits: (words: MidiWord[]) => boolean) => file.tracks
    .map(track => ({ track, words: (track.words ?? []).filter(w => w.kind === kind), karaoke: kind === 'text' })).filter(x => fits(x.words)).sort((a, b) => b.words.length - a.words.length)[0];
  const found = of('lyric', words => words.filter(w => w.text.trim()).length >= FEWEST) ?? of('text', isKaraoke);
  // A file's marks for programs, as its title, are no words
  return found && { ...found, words: found.words.filter(w => !/^@[A-Z]/i.test(w.text)) };
}

/** The lyrics of a file, and the file without the texts they were made of. beatOf: the beat of a tick. */
export function lyricsOfFile(file: MidiFile, beatOf: (tick: number) => number): { lyrics: LyricLine[]; rest: MidiFile } {
  const found = syllablesOf(file);
  if (!found) return { lyrics: [], rest: file };
  const { track, words, karaoke } = found;
  const broken = words.some(w => /[\r\n]/.test(w.text) || /^[\\/]/.test(w.text)), spaced = words.some(w => /\S\s|\s\S|^ +$/.test(w.text.replace(/[\r\n]/g, '')));
  const lines: LyricLine[] = [];
  let text = '', beat = 0, sung: LyricWord[] = [], last = -1, lastTick = -1;
  const end = () => {
    if (!text.trim()) { text = ''; return false; }
    const whole = text.trimEnd().slice(0, MAX_LYRIC_TEXT), times = sung.length > 1 ? tidyWords(sung, whole) : [];
    lines.push({ text: whole, beat, ...(times.length ? { words: times } : {}) });
    text = '';
    return true;
  };
  /** A line break at a beat. With nothing to end it leaves a line empty, or, some time after the last words, says that nobody sings from there on. */
  const breakAt = (at: number, later: boolean) => { if (!end() && lines.length) lines.push(later ? { text: '', beat: at } : { text: '' }); };
  for (const w of words) {
    const at = beatOf(w.tick), mark = /^[\\/]/.exec(w.text)?.[0];
    let later = w.tick > lastTick;
    if (mark) { end(); if (mark === '\\' && lines.length) lines.push({ text: '' }); }
    if (!broken && text && (at - last >= PAUSE || (text.length >= LONG && (!spaced || /\s$/.test(text) || /^\s/.test(w.text))))) end();
    for (const piece of (mark ? w.text.slice(1) : w.text).split(/(\r\n?|\n)/)) {
      if (/[\r\n]/.test(piece)) { breakAt(at, later); later = false; continue; }
      const own = text ? piece : piece.trimStart();
      if (own.trim()) {
        later = false;
        if (!text) { beat = at; sung = []; }
        sung.push([text.length + own.length - own.trimStart().length, Math.max(0, Math.round((at - beat) * 1e4) / 1e4)]);
        // Notation programs leave the spaces out, and end a syllable within a word with a hyphen
        text += spaced ? own : /\S-$/.test(own) ? own.slice(0, -1) : `${own} `;
      } else if (text) text += own;
    }
    last = at;
    lastTick = w.tick;
  }
  end();
  // Places rise along the text, also where a file has two lines at one tick
  let latest = -1;
  const lyrics = lines.slice(0, MAX_LYRIC_LINES).map((l): LyricLine => {
    if (l.beat === undefined || l.beat > latest) { latest = l.beat ?? latest; return l; }
    return { text: l.text };
  });
  while (lyrics.length && !isSung(lyrics[lyrics.length - 1]) && lyrics[lyrics.length - 1].beat === undefined) lyrics.pop();
  if (!lyrics.some(isSung)) return { lyrics: [], rest: file };
  return { lyrics, rest: karaoke ? { ...file, tracks: file.tracks.map(t => (t === track && t.texts ? { ...t, texts: t.texts.filter(x => x.kind !== 'text' || x.text.startsWith('@')) } : t)) } : file };
}

/** The lyrics of a song as lyric events: each word with a time, or else the whole line, and a line break at the end of each. Lines without a place cannot be in a file. */
export function lyricWords(s: Song, tickOf: (beat: number) => number): MidiWord[] {
  const out: MidiWord[] = [];
  for (const { text, beat, words = [] } of s.lyrics ?? []) {
    if (beat === undefined) {
      const last = out[out.length - 1];
      if (last && !text.trim()) last.text += '\r'; // an empty line between verses
      continue;
    }
    const tick = (beats: number) => tickOf(swung(beat + beats, s.swing));
    const starts = [...(words[0]?.[0] === 0 ? [] : [[0, 0] as const]), ...words];
    starts.forEach(([at, beats], i) => out.push({ tick: tick(beats), kind: 'lyric', text: text.slice(at, starts[i + 1]?.[0]) }));
    out[out.length - 1].text += '\r';
  }
  // The words of a line may go on into the next where a user moved it
  return out.sort((a, b) => a.tick - b.tick);
}
