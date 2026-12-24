// The sections of a song in a MIDI file: each is a marker where it starts, as most programs write the parts of a song.
import { nearestBar, type Bars } from './bars';
import type { MidiFile, MidiText } from './midiFile';
import { placedSections, sectionsFrom } from './sections';
import type { Song, SongSection } from './song';

/** How far from a bar line a marker may be, in beats, to stand on it. */
const NEAR = 0.05;
/** What game music marks its loop with, which names no part. */
const LOOP_MARK = /^\[?\s*loop[\s_-]*(start|end)\s*\]?$/i;

/** The names of a song's sections as markers. tickOf: where a beat is in the file. */
export const sectionTexts = (s: Song, tickOf: (beat: number) => number): MidiText[] =>
  placedSections(s).map(x => ({ tick: tickOf(x.start), kind: 'marker', text: x.name }));

/**
 * The sections a file marks, and the file without those markers. Only markers on bar lines count, the first of each bar, and only where one
 * comes after the start, as a mark on the whole piece is not a part of it. end: where the music ends, in beats.
 */
export function sectionsOfFile(file: MidiFile, beatOf: (tick: number) => number, bars: Bars, end: number): { sections: SongSection[]; rest: MidiFile } {
  const byStart = new Map<number, MidiText>();
  const markers = file.tracks.flatMap(t => t.texts ?? []).filter(t => t.kind === 'marker' && !LOOP_MARK.test(t.text)).sort((a, b) => a.tick - b.tick);
  for (const t of markers) {
    const beat = beatOf(t.tick), start = nearestBar(bars, beat);
    if (Math.abs(beat - start) <= NEAR && start < end && !byStart.has(start)) byStart.set(start, t);
  }
  if (![...byStart.keys()].some(start => start > 0)) return { sections: [], rest: file };
  const taken = new Set(byStart.values());
  return {
    sections: sectionsFrom([...byStart].map(([start, t]) => ({ start, name: t.text })), end),
    rest: { ...file, tracks: file.tracks.map(t => (t.texts ? { ...t, texts: t.texts.filter(x => !taken.has(x)) } : t)) },
  };
}
