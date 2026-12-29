// Getting a song ready to leave this browser or come into it: its name, the short form a share link
// holds, the part of it an audio file holds, and a copy that the audio engine takes as a new song.
import { hasAudio } from './audioClips';
import { beatOfBar } from './bars';
import type { ChordChange } from './chords';
import { tidySongCategory } from './categories';
import { mapPoints } from './automation';
import { compactPatch } from './compactPatch';
import { plainName } from './fileName';
import type { Lanes } from './lanes';
import { activeLoop, lastBarEnd, sanitizeSong, trackLevels, trackName, type Clip, type Note, type Song, type Track } from './song';
import { asDuckSource, duckOf, duckSource } from './ducking';
import { isOn } from './groups';
import { mapClips } from './slots';
import { isEffectTrack, sendsOf, withRenamedTracks } from './sends';
import { flatten } from './subpatch';
import { MAX_DESC } from './instrumentInfo';
import { isSameName } from './origin';
import type { LyricLine } from './lyrics';
import { otherLyrics } from './lyricSets';
import { uid } from './patch';

/** The name shown for a song without one. */
export const UNTITLED_SONG = 'Untitled song';
/** Longest song name, in characters: as long as sanitizeSong keeps. */
export const MAX_SONG_NAME = 60;

/** The song's name, for showing. */
export const songName = (s: Song) => s.name?.trim() || UNTITLED_SONG;

/** The song as the user's own, whatever it was opened from. */
export const ownSong = (s: Song): Song => (s.example === false ? s : { ...s, example: false });

/** The song under another name. A blank one leaves it without. An example is the user's own from then on. */
export const renameSong = (s: Song, name: string): Song => {
  const { name: old, ...rest } = s;
  const out: Song = name ? { ...rest, name: name.slice(0, MAX_SONG_NAME) } : rest;
  return isSameName(out.name, old) ? out : ownSong(out);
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
export function freshSong(s: Song): Song {
  const ids = new Map(s.tracks.map(t => [t.id, uid('track')]));
  return { ...s, tracks: withRenamedTracks(s.tracks.map(t => ({ ...mapClips(t, c => ({ ...c, id: uid('clip') })), id: ids.get(t.id)! })), ids) };
}

/** The id a track has in a share link, which leaves ids out: its place, so that sends can name it. */
const linkId = (i: number) => `track-${i + 1}`;

// ---------------------------------------------------------------------------------------------------
// Share links

/** A number short enough for a link: to 1/10000, which in beats is far less than anyone hears. */
const short = (x: number) => Math.round(x * 1e4) / 1e4;

const shortLanes = (lanes: Lanes) => Object.fromEntries(Object.entries(lanes).map(([kind, points]) => [kind, points.map(([beat, value]) => [short(beat), short(value)])]));

const shortChords = (chords: readonly ChordChange[]) => chords.map(c => ({ ...c, beat: short(c.beat) }));

/** A clip without its id and the takes of notes that do not play, and each note as a short list. */
const shortClip = ({ id: _id, takes: _takes, ...c }: Clip) =>
  ({ ...c, notes: c.notes.map(n => [n.pitch, short(n.start), short(n.length), short(n.vel)]), ...(c.lanes ? { lanes: shortLanes(c.lanes) } : {}), ...(c.follow ? { follow: { ...c.follow, over: shortChords(c.follow.over) } } : {}) });

/** Lines of lyrics with their beats made short. */
const shortLyrics = (lines: readonly LyricLine[]) => lines.map(l => (l.beat === undefined ? l : { ...l, beat: short(l.beat), ...(l.words ? { words: l.words.map(([at, beats]) => [at, short(beats)] as const) } : {}) }));

/** The song as a share link holds it: without ids and default knob values, and each note as a short list. */
export const compactSong = ({ part: _part, ...s }: Song) => ({
  ...s,
  ...(s.meters ? { meters: s.meters.map(m => ({ ...m, beat: short(m.beat) })) } : {}),
  ...(s.tempos ? { tempos: s.tempos.map(t => ({ beat: short(t.beat), bpm: short(t.bpm) })) } : {}),
  ...(s.chords ? { chords: shortChords(s.chords) } : {}),
  ...(s.keys ? { keys: s.keys.map(k => ({ ...k, beat: short(k.beat) })) } : {}),
  ...(s.lyrics ? { lyrics: shortLyrics(s.lyrics) } : {}), ...(s.lyricSets ? { lyricSets: otherLyrics(s, shortLyrics) } : {}),
  ...(s.sections ? { sections: s.sections.map(x => ({ ...x, length: short(x.length) })) } : {}),
  tracks: withRenamedTracks(s.tracks, new Map(s.tracks.map((t, i) => [t.id, linkId(i)]))).map(({ id: _id, ...t }) => ({
    ...t, instrument: compactPatch(mapPoints(t.instrument, ([beat, value]) => [short(beat), +value.toPrecision(5)])),
    clips: t.clips.map(shortClip), ...(t.slots ? { slots: Object.fromEntries(Object.entries(t.slots).map(([id, c]) => [id, shortClip(c)])) } : {}),
  })),
});

/** The song made short by compactSong, checked like any song read back; null if it is not one. */
export function expandSong(x: unknown): Song | null {
  const raw = x as { tracks?: unknown } | null;
  if (!Array.isArray(raw?.tracks)) return null;
  const note = (n: unknown) => (Array.isArray(n) ? { pitch: n[0], start: n[1], length: n[2], vel: n[3] } satisfies Record<keyof Note, unknown> : n);
  const clip = (c: { notes?: unknown } | null) => (Array.isArray(c?.notes) ? { ...c, notes: c.notes.map(note) } : c);
  return sanitizeSong({
    ...raw, tracks: raw.tracks.map((t, i) => (t && typeof t === 'object' ? {
      id: linkId(i), ...t, ...(Array.isArray(t.clips) ? { clips: t.clips.map(clip) } : {}),
      ...(t.slots && typeof t.slots === 'object' ? { slots: Object.fromEntries(Object.entries(t.slots as Record<string, { notes?: unknown } | null>).map(([id, c]) => [id, clip(c)])) } : {}),
    } : t)),
  });
}

// ---------------------------------------------------------------------------------------------------
// Audio files

/** The tracks that are heard in the mix: on, not silenced by mute, solo or their volume, and with an AUDIO module or a recording, which plays past the instrument. */
export function heardTracks(s: Song): Track[] {
  const gains = new Map(trackLevels(s).map(l => [l.id, l.gain]));
  const own = s.tracks.filter(t => !t.isGroup && isOn(s, t) && gains.get(t.id)! > 0 && (t.group === undefined || gains.get(t.group)! > 0)
    && (hasAudio(t.clips) || flatten(t.instrument).modules.some(m => m.type === 'audio' && !m.bypass)));
  return s.tracks.filter(t => (t.isGroup ? own.some(x => x.group === t.id) : own.includes(t)));
}

/** Some of the tracks heard, by themselves, with those their sound goes through: their groups, the effect tracks they send to, and the groups of those. None is muted or soloed. The tracks they duck under come along silently, so that they duck as in the mix. */
export function heardAlone(s: Song, ids: readonly string[]): Track[] {
  const heard = heardTracks(s), found: Track[] = [];
  const add = (id: string | undefined) => {
    const t = heard.find(x => x.id === id);
    if (!t || found.includes(t)) return;
    found.push(t);
    add(t.group);
    for (const { to } of sendsOf(s, t)) add(to);
  };
  ids.forEach(add);
  const listened = new Set(found.flatMap(t => { const by = duckOf(s, t) && duckSource(s, t); return by && !found.includes(by) ? [by] : []; }));
  // One under a track that is muted, and so does not duck, must not start to
  const heardNow = found.map(({ mute: _mute, solo: _solo, duck, ...t }) => (duck && duckOf(s, { ...t, duck }) ? { ...t, duck } : t));
  return [...heardNow, ...[...listened].map(asDuckSource)];
}

/**
 * Each track heard as a song of its own, as loud and as far to the side as it is in the mix, with a name for its file. A track takes the
 * effect tracks it sends to and its group along, so that its stem has its reverb or echo and is as loud; those have no stem of their own.
 */
export function stemsOf(s: Song): { name: string; song: Song }[] {
  return heardTracks(s).filter(t => !isEffectTrack(t) && !t.isGroup).map(t => ({
    name: `${String(s.tracks.findIndex(x => x.id === t.id) + 1).padStart(2, '0')}-${plainName(trackName(t), 'track')}`,
    song: { ...s, tracks: heardAlone(s, [t.id]) },
  }));
}

/** What part of a song an audio file holds: all of it, the stretch that loops, or so many bars from the start. */
export type SongPart = 'song' | 'loop' | 'bars';

/** A part of a song in beats, or null if the song has no such part: no clips, or no loop in use. */
export function partOf(s: Song, part: SongPart, bars: number): { from: number; to: number } | null {
  if (part === 'bars') return bars >= 1 ? { from: 0, to: beatOfBar(s, bars + 1) } : null;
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
