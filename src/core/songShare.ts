// Getting a song ready to leave this browser or come into it: its name, the short form a share link
// holds, the part of it an audio file holds, and a copy that the audio engine takes as a new song.
import { tidySongCategory } from './categories';
import { compactPatch } from './compactPatch';
import type { Lanes } from './lanes';
import { activeLoop, lastBarEnd, sanitizeSong, type Clip, type Note, type Song } from './song';
import { MAX_DESC } from './instrumentInfo';
import { uid } from './patch';

/** The name shown for a song without one. */
export const UNTITLED_SONG = 'Untitled song';
/** Longest song name, in characters: as long as sanitizeSong keeps. */
export const MAX_SONG_NAME = 60;

/** The song's name, for showing. */
export const songName = (s: Song) => s.name?.trim() || UNTITLED_SONG;

/** The song under another name. A blank one leaves it without. */
export const renameSong = (s: Song, name: string): Song => {
  const { name: _old, ...rest } = s;
  return name ? { ...rest, name: name.slice(0, MAX_SONG_NAME) } : rest;
};

/** The song with another description, in Markdown. A blank one leaves it without. */
export const describeSong = (s: Song, desc: string): Song => {
  const { desc: _old, ...rest } = s;
  return desc.trim() ? { ...rest, desc: desc.slice(0, MAX_DESC) } : rest;
};

/** The song in another category ('' for none). */
export const categorizeSong = (s: Song, category: string): Song => {
  const { category: _old, ...rest } = s, c = tidySongCategory(category);
  return c ? { ...rest, category: c } : rest;
};

/**
 * A copy of a song with new ids for its tracks and clips. The audio engine knows modules by their track, so
 * opening a saved song never takes over the sound of the one it replaces, even when both are the same song.
 */
export const freshSong = (s: Song): Song => ({
  ...s, tracks: s.tracks.map(t => ({ ...t, id: uid('track'), clips: t.clips.map(c => ({ ...c, id: uid('clip') })) })),
});

// ---------------------------------------------------------------------------------------------------
// Share links

/** A number short enough for a link: to 1/10000, which in beats is far less than anyone hears. */
const short = (x: number) => Math.round(x * 1e4) / 1e4;

const shortLanes = (lanes: Lanes) => Object.fromEntries(Object.entries(lanes).map(([kind, points]) => [kind, points.map(([beat, value]) => [short(beat), short(value)])]));

/** The song as a share link holds it: without ids and default knob values, and each note as a short list. */
export const compactSong = (s: Song) => ({
  ...s,
  ...(s.tempos ? { tempos: s.tempos.map(t => ({ beat: short(t.beat), bpm: short(t.bpm) })) } : {}),
  tracks: s.tracks.map(({ id: _id, ...t }) => ({
    ...t, instrument: compactPatch(t.instrument),
    clips: t.clips.map(({ id: _clip, ...c }) => ({ ...c, notes: c.notes.map(n => [n.pitch, short(n.start), short(n.length), short(n.vel)]), ...(c.lanes ? { lanes: shortLanes(c.lanes) } : {}) })),
  })),
});

/** The song made short by compactSong, checked like any song read back; null if it is not one. */
export function expandSong(x: unknown): Song | null {
  const raw = x as { tracks?: unknown } | null;
  if (!Array.isArray(raw?.tracks)) return null;
  const note = (n: unknown) => (Array.isArray(n) ? { pitch: n[0], start: n[1], length: n[2], vel: n[3] } satisfies Record<keyof Note, unknown> : n);
  const clip = (c: { notes?: unknown } | null) => (Array.isArray(c?.notes) ? { ...c, notes: c.notes.map(note) } : c);
  return sanitizeSong({
    ...raw, tracks: raw.tracks.map(t => (Array.isArray(t?.clips) ? { ...t, clips: t.clips.map(clip) } : t)),
  });
}

// ---------------------------------------------------------------------------------------------------
// Audio files

/** What part of a song an audio file holds: all of it, the stretch that loops, or so many bars from the start. */
export type SongPart = 'song' | 'loop' | 'bars';

/** A part of a song in beats, or null if the song has no such part: no clips, or no loop in use. */
export function partOf(s: Song, part: SongPart, bars: number): { from: number; to: number } | null {
  if (part === 'bars') return bars >= 1 ? { from: 0, to: bars * s.beatsPerBar } : null;
  if (part === 'loop') {
    const loop = activeLoop(s);
    return loop ? { from: loop.start, to: loop.end } : null;
  }
  // To the end of the bar, so that sequencers playing along finish theirs
  const to = lastBarEnd(s);
  return to ? { from: 0, to } : null;
}

/** The song cut off at a beat, and not looping: no clip goes on past it, so neither does any note. */
export function cutSong(s: Song, at: number): Song {
  const { loop: _loop, ...rest } = s;
  const cut = (c: Clip): Clip => (c.start + c.length > at ? { ...c, length: at - c.start } : c);
  return { ...rest, tracks: s.tracks.map(t => ({ ...t, clips: t.clips.filter(c => c.start < at).map(cut) })) };
}
