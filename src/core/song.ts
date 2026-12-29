// The Song: tracks on a timeline, each with its own instrument (a whole Patch) and the clips of notes it
// plays. Pure rules only: making, changing and checking a song, and the one patch the audio engine plays
// for all its tracks. Every change returns a new song and leaves the old one untouched, so undo can keep
// snapshots. See docs/daw-plan.md.
import { sanitizePart, type SelectedPart } from './selectedPart';
import { barAt, barLineFrom, barOf, tidyMeters } from './bars';
import { enginePatch } from './bypass';
import { CABLE_COLORS } from './cableColors';
import { tidySongCategory } from './categories';
import { instrumentName, MAX_DESC, MAX_INSTRUMENT_NAME, tidyText } from './instrumentInfo';
import { sanitizeTake, type AudioTake } from './audioClips';
import { sanitizeLanes, type Lanes } from './lanes';
import { sanitizeLines, type Line } from './automation';
import { bip, clamp, param } from './params';
import { freshIds, sanitize, uid } from './patch';
import { MAX_BEAT } from './songTime';
import { gathered, groupOf, isOn, outputOf, placeTrack, soloedTracks } from './groups';
import { duckOf, sanitizeDuck, type Duck } from './ducking';
import { isEffectTrack, sanitizeSends, sendsOf, withoutSendsTo, withRenamedTracks } from './sends';
import { freshLinks, tidyLinks } from './clipLinks';
import { mapClips, withSlots } from './slots';
import { sanitizeFollow, type Follow } from './chordFollow';
import { sanitizeNoteTakes, type NoteTakes, type TakeNotes } from './noteTakes';
import { sanitizeChords, type ChordChange } from './chords';
import type { LyricLine } from './lyrics';
import { sanitizeLyricSets, type LyricSet } from './lyricSets';
import { sanitizeKey, sanitizeKeys, type KeyChange, type SongKey } from './scales';
import { tidyOrigin, type Origin } from './origin';
import { sanitizeSwing, type Swing } from './swing';
import { withLayoutOf } from './drumLayout';
import type { DrumLayout, Patch } from './types';

/** One note of a clip. start is in beats from the start of the clip; pitch is a MIDI note number; vel is 0–1. */
export interface Note { pitch: number; start: number; length: number; vel: number }

/**
 * A stretch of notes on a track's timeline, placed in beats from the start of the song. Notes past its
 * end, or before its start (at a negative beat), are kept but not played, so a clip made shorter and
 * longer again loses nothing.
 * loop: the clip plays its first `loop` beats over and over until its end; without it, its notes play once.
 * lanes: pitch bend and the like that move while the notes play (see core/lanes.ts).
 * kind leaves room for other clips, such as audio, without converting saved songs.
 */
export interface Clip {
  id: string;
  /** What it plays: notes for the track's instrument, or a recording (see core/audioClips.ts), which has no notes. */
  kind: 'notes' | 'audio';
  start: number; length: number; notes: Note[]; loop?: number; lanes?: Lanes;
  /** The recording of an audio clip. */
  audio?: AudioTake;
  /** Follows the chords of the song: its notes are then heard, and shown, moved to them (see core/chordFollow.ts); missing means it does not. */
  follow?: Follow;
  /** The other takes of a clip of notes, of which its own notes are the one that plays (see core/noteTakes.ts); a recording's are in its `audio`. */
  takes?: NoteTakes;
  /** What it has in common with the clips it is linked to, whose contents stay the same as its own (see core/clipLinks.ts). */
  link?: string;
  /** Shown as the waves of the samples a MULTI plays for its notes; missing shows the notes (see core/clipLook.ts). */
  waves?: true;
}

/** One track: an instrument of its own, and when it plays. */
export interface Track {
  id: string;
  /** A name of its own; without one the track goes by its instrument's (see trackName). */
  name?: string;
  color: string;
  /** The track's own copy of its instrument. */
  instrument: Patch;
  clips: Clip[];
  /** Its clips to launch, by the id of their scene (see core/launchGrid.ts). Each starts at beat 0 and repeats as a whole. For every clip of a track, ask allClips. */
  slots?: Record<string, Clip>;
  /** Volume as a gain: 1 leaves the instrument as loud as it is. */
  vol: number;
  /** −1 (left) to 1 (right). */
  pan: number;
  mute?: boolean;
  solo?: boolean;
  /** Switched off: its instrument is not computed at all, which spares the processor. */
  off?: boolean;
  /** Plays as a recording of itself, made anew whenever it changes, which spares the processor (see core/freeze.ts). */
  frozen?: boolean;
  /** Whether the instrument's sequencers keep to the song's tempo; missing means they do (see followsSong). */
  follow?: boolean;
  /** Lines that the volume and the pan follow while the song plays (see core/mixLines.ts); their own values stay above. */
  auto?: MixLines;
  /** How much of its sound it sends to each effect track, by that track's id, 0 to 1 (see core/sends.ts). */
  sends?: Record<string, number>;
  /** How it gets softer while another track sounds (see core/ducking.ts). */
  duck?: Duck;
  /** Whether it is a group, which the sound of the tracks in it goes through (see core/groups.ts). */
  isGroup?: boolean;
  /** The group it is in, by that track's id; it then stands right after the group or another track of it. */
  group?: string;
  /** Whether recording it records the microphone, as an audio clip, rather than notes. */
  mic?: boolean;
  /** Whether its takes show under each other below it on the timeline (see TakesPlace in core/takeRows.ts). */
  takesUnder?: boolean;
  /** Whether they do not in the piano roll and the recording editor, where they show unless hidden. */
  takesHidden?: boolean;
}

/** Lines for the knobs of a mix, by MIX_PARAMS id: points of beats and values, as a knob's line. */
export interface MixLines { vol?: Line; pan?: Line }

/** A stretch of the song, in beats, that plays over and over. off: kept, but not in use now. */
export interface SongLoop { start: number; end: number; off?: boolean }

/** Another tempo from a beat on, until the next change. */
export interface TempoChange { beat: number; bpm: number }

/** Bars of another length from a beat on, until the next change. That beat starts a new bar, wherever it is. */
export interface MeterChange { beat: number; beatsPerBar: number }

/** A named part of the song, such as Verse. length: in beats. Each starts where the one before it ends, the first at the start of the song.
 * color: its own, as #rrggbb; without it, its name gives it one. */
export interface SongSection { name: string; length: number; color?: string }

/** A column of the grid of clips to launch (see core/launchGrid.ts). Without a name it goes by its number, and without a color by that of its name, as a section does. */
export interface Scene {
  id: string; name?: string; color?: string;
  /** After so many rounds of its longest clip the next scene comes by itself, and after the last scene the end; missing means it goes on until another is launched. */
  rounds?: number;
}

/** A song: its tracks in order from the top, at least one, its tempo, and the stretch it loops. */
export interface Song {
  tracks: Track[];
  /** The tempo it starts at. */
  bpm: number;
  /** Changes of tempo after that, in order, each on a beat of its own; missing means none. core/tempo.ts makes them. */
  tempos?: TempoChange[];
  /** The length of the bars it starts with, in quarter notes. It need not be whole: a bar of 7/8 is 3.5. To count bars, ask core/bars.ts. */
  beatsPerBar: number;
  /** Changes of the bar length after that, in order; missing means none. core/meterEdits.ts makes them. */
  meters?: MeterChange[];
  /** How it swings when it plays; missing means straight. The notes stay where they are written. */
  swing?: Swing;
  /** The key it starts in, which marks and suggests notes and never changes what plays; missing means none is chosen (see core/songKey.ts). */
  key?: SongKey;
  /** Changes of the key after that, in order; missing means none. For the key at a beat, ask keyAt. */
  keys?: KeyChange[];
  /** Its chords, in order, each from a beat of its own until the next; missing means none. core/chordTrack.ts places them. */
  chords?: ChordChange[];
  /** Its named parts, in order from its first beat; missing means none. core/sections.ts makes them. */
  sections?: SongSection[];
  /** Its lyrics, line by line, each from a beat of its own once it is placed; missing means none. core/lyrics.ts places them. */
  lyrics?: LyricLine[];
  /** All its lyrics where it has several, such as in two languages, by name; the ones without lines here are those in lyrics, which show. See core/lyricSets.ts. */
  lyricSets?: LyricSet[];
  /** The scenes of its grid of clips to launch, in order; missing means it has none. */
  scenes?: Scene[];
  /** The stretch it loops, which is also what the piano roll shows as chosen (rangeIn in core/passage.ts). Kept while it is off. */
  loop?: SongLoop;
  /** The part of a take or of recordings that is selected (see core/selectedPart.ts). */
  part?: SelectedPart;
  /** The master volume, as a gain; missing means 1 (see masterVol). */
  vol?: number;
  /** A line that the master volume follows while the song plays (see core/mixLines.ts). */
  auto?: { vol?: Line };
  name?: string;
  /** The example song it is, or false for the user's own (see core/origin.ts). Ask isExample in songs/index.ts, never by the name. */
  example?: Origin;
  /** What it is and what to try, as Markdown. */
  desc?: string;
  /** What kind of music it is: one of SONG_CATEGORIES, or one of your own. */
  category?: string;
}

/** The tempo a song may have, in beats per minute: the range of the sequencers' own Tempo knobs. */
export const MIN_BPM = 30, MAX_BPM = 300;
/** Most beats in a bar, and the parts of a beat a bar's length is counted in: sixteenth notes. */
export const MAX_BEATS_PER_BAR = 16, BAR_PARTS = 4;
/** The most tempo changes a song keeps. */
export const MAX_TEMPOS = 5000;
/** The most changes of the bar length in a song. */
export const MAX_METERS = 2000;
/** The most sections a song keeps, and the longest name of one. */
export const MAX_SECTIONS = 200, MAX_SECTION_NAME = 40;
/** The most scenes a song keeps, the longest name of one, and the most rounds one can last. */
export const MAX_SCENES = 32, MAX_SCENE_NAME = 40, MAX_SCENE_ROUNDS = 64;
/** The loudest a track's volume, and the master volume, goes, as a gain. */
export const MAX_TRACK_VOL = 2, MAX_MASTER_VOL = 2;

/** A track's volume and pan as knobs, for their lines: values as in Track.vol and Track.pan. */
export const MIX_PARAMS = {
  vol: param('vol', 'Volume', 0, MAX_TRACK_VOL, 1),
  pan: param('pan', 'Pan', -1, 1, 0, { fmt: bip }),
} as const;
/** The master volume as a knob, for its line. */
export const MASTER_PARAM = param('vol', 'Master volume', 0, MAX_MASTER_VOL, 1);
export { MAX_BEAT };
/** The shortest note or clip, in beats. */
export const MIN_LENGTH = 1 / 64;
/** The shortest stretch a clip repeats, in beats. */
export const MIN_CLIP_LOOP = 0.25;

const DEFAULT_BPM = 120, DEFAULT_BEATS_PER_BAR = 4, DEFAULT_VEL = 0.8;

/**
 * Between a track's id and a module's in the engine's patch. Not "/", which flatten uses for modules in
 * sub-patches, nor ":", which the engine uses between a module and its port.
 */
const SEPARATOR = '|';
/** A track id that can stand before SEPARATOR without being mistaken for something else. */
const TRACK_ID = /^[\w-]{1,40}$/;

// ---------------------------------------------------------------------------------------------------
// Making songs and tracks

/** A track playing the instrument, with no clips yet. */
function makeTrack(instrument: Patch, color: string): Track {
  return { id: uid('track'), color, instrument, clips: [], vol: 1, pan: 0 };
}

/** A song whose only track plays the given rack, exactly as it is: its modules keep their ids. palette: the colours tracks take in turn. */
export const songFromPatch = (p: Patch, palette: readonly string[] = CABLE_COLORS): Song =>
  ({ tracks: [makeTrack(p, palette[0])], bpm: DEFAULT_BPM, beatsPerBar: DEFAULT_BEATS_PER_BAR });

/**
 * The song to start with, from what storage holds: the saved song, or else the rack saved before there
 * were songs, as its only track. Returns null when neither is usable.
 */
export function restoreSong(savedSong: unknown, savedPatch: unknown): Song | null {
  const song = sanitizeSong(savedSong);
  if (song) return song;
  const p = sanitize(savedPatch);
  return p && songFromPatch(p);
}

// ---------------------------------------------------------------------------------------------------
// Changing tracks

/** The song with a new last track playing a copy of the instrument, whose modules get new ids. palette: the colours tracks take in turn. */
export function addTrack(s: Song, instrument: Patch, palette: readonly string[] = CABLE_COLORS): Song {
  return { ...s, tracks: [...s.tracks, makeTrack(freshIds(instrument), palette[s.tracks.length % palette.length])] };
}

/** The same with the new track right after another, in its group if it is in one. */
export const addTrackAfter = (s: Song, instrument: Patch, after: string, palette?: readonly string[]): Song => pasteTrack(s, addTrack(s, instrument, palette).tracks.at(-1)!, after);

/**
 * The song without a track, or without a group and the tracks in it; the song itself if there is none such. A song always has a track, so a new one with an empty rack takes
 * the place of the last, unless that is as good as new itself.
 */
export function removeTrack(s: Song, id: string, palette: readonly string[] = CABLE_COLORS): Song {
  const gone = s.tracks.filter(t => t.id === id || t.group === id), tracks = s.tracks.filter(t => !gone.includes(t));
  if (!gone.length) return s;
  const [t] = s.tracks;
  if (!tracks.length && !t.instrument.modules.length && !t.clips.length && !t.slots && !t.name) return s;
  const left = { ...s, tracks: tracks.length ? tracks : [makeTrack({ modules: [], cables: [] }, palette[0])] };
  return gone.reduce((x, g) => withoutSendsTo(x, g.id), left);
}

/** The song with a track moved to place `to`, counted from 0 at the top, and into or out of a group by where that is (see placeTrack). A group takes its tracks along. */
export function moveTrack(s: Song, id: string, to: number): Song {
  const others = s.tracks.filter(t => t.id !== id && t.group !== id), at = clamp(to, 0, others.length);
  return placeTrack(s, id, { after: others[at - 1]?.id, before: others[at]?.id });
}

/**
 * The song with a copy of a track right after it: its instrument, its place in the mix and its clips, all
 * independent of the original. That of a group has copies of its tracks. Returns the song itself if there is no such track.
 */
export function duplicateTrack(s: Song, id: string): Song {
  const t = s.tracks.find(x => x.id === id);
  return t ? pasteTrack(s, t, id, s.tracks.filter(x => x.group === id)) : s;
}

/**
 * The song with a copy of a track, which may be from another song, right after track `after`, or at the end if there is none such. members: the
 * tracks in it, if it is a group. A track goes into the group of the one it follows; whatever follows a group, and a group itself, goes after a whole one.
 */
export function pasteTrack(s: Song, t: Track, after: string, members: readonly Track[] = []): Song {
  const copied = [t, ...(t.isGroup ? members : [])], here = s.tracks.find(x => x.id === after);
  const inside = here && !t.isGroup ? here.group : undefined, whole = here && (here.isGroup ? here.id : t.isGroup ? here.group : undefined);
  // Sends go to the same tracks as before, or to the copies of those copied along
  const ids = new Map([...s.tracks.map(x => [x.id, x.id] as const), ...copied.map(x => [x.id, uid('track')] as const)]);
  const fresh = freshLinks(), copies = withRenamedTracks(copied, ids).map((x, i): Track => {
    const { group: _old, ...own } = x, group = i ? ids.get(t.id) : inside;
    // Clips to launch go into the scenes that are in this song
    const here = withSlots(own, Object.fromEntries(Object.entries(x.slots ?? {}).filter(([id]) => s.scenes?.some(y => y.id === id))));
    return { ...mapClips(here, c => ({ ...fresh(c), id: uid('clip') })), ...(group === undefined ? {} : { group }), id: ids.get(copied[i].id)!, instrument: freshIds(x.instrument) };
  });
  let i = s.tracks.length;
  if (here) for (i = s.tracks.indexOf(here) + 1; whole !== undefined && s.tracks[i]?.group === whole;) i++;
  return { ...s, tracks: [...s.tracks.slice(0, i), ...copies, ...s.tracks.slice(i)] };
}

/** The track that a change of the song has added: the first the song did not have before. */
export const addedTrack = (before: Song, after: Song): Track | undefined => after.tracks.find(t => !before.tracks.some(x => x.id === t.id));

/** The song with track id replaced by fn(it): the song itself if there is no such track or fn changed nothing. */
export function updateTrack(s: Song, id: string, fn: (t: Track) => Track): Song {
  const track = s.tracks.find(t => t.id === id);
  if (!track) return s;
  const next = fn(track);
  return next === track ? s : { ...s, tracks: s.tracks.map(t => (t === track ? next : t)) };
}

/** The name a track goes by: its own, or its instrument's. */
export const trackName = (t: Track) => t.name?.trim() || instrumentName(t.instrument);

/** The song with a track renamed; a blank name gives it back its instrument's. */
export const renameTrack = (s: Song, id: string, name: string): Song =>
  updateTrack(s, id, ({ name: _old, ...t }) => (name.trim() ? { ...t, name: name.slice(0, MAX_INSTRUMENT_NAME) } : t));

/** The song with a track in another colour (#rrggbb). */
export const colorTrack = (s: Song, id: string, color: string): Song =>
  updateTrack(s, id, t => (t.color === color ? t : { ...t, color }));

/** A track's settings in the mix. */
export type TrackMix = Pick<Track, 'vol' | 'pan' | 'mute' | 'solo' | 'off'>;

/** The song with some of a track's settings in the mix changed. Switches that are off are left out. */
export const mixTrack = (s: Song, id: string, change: Partial<TrackMix>): Song =>
  updateTrack(s, id, t => {
    const { mute, solo, off, ...rest } = { ...t, ...change };
    return {
      ...rest, vol: clamp(rest.vol, 0, MAX_TRACK_VOL), pan: clamp(rest.pan, -1, 1),
      ...(mute ? { mute } : {}), ...(solo ? { solo } : {}), ...(off ? { off } : {}),
    };
  });

/**
 * The song with a track's instrument replaced by fn(it), as every edit in the rack does. Returns the song
 * itself if fn changed nothing.
 */
export const updateInstrument = (s: Song, id: string, fn: (p: Patch) => Patch): Song =>
  updateTrack(s, id, t => {
    const instrument = fn(t.instrument);
    return instrument === t.instrument ? t : { ...t, instrument };
  });

/**
 * The song with another instrument on a track. The clips and the mix stay, and so does a name the track has of its own, unless that is only
 * the name of the instrument it had. A drum kit takes over the layout of the last one, or else gets that of new kits, if any (core/drumLayout.ts).
 */
export const swapInstrument = (s: Song, id: string, instrument: Patch, newDrums?: DrumLayout): Song => updateTrack(s, id, t => {
  const { name, ...rest } = t, own = name?.trim() && name.trim() !== instrumentName(t.instrument);
  return { ...rest, ...(own ? { name } : {}), instrument: withLayoutOf(t.instrument, instrument, newDrums) };
});

/** The song with every track's instrument replaced by fn(it). Returns the song itself if fn changed none. */
export const updateInstruments = (s: Song, fn: (p: Patch) => Patch): Song =>
  s.tracks.reduce((song, t) => updateInstrument(song, t.id, fn), s);

/**
 * The track to show after an undo or redo took the song from before to after: the one shown, unless only
 * other tracks' instruments changed; then the first of those, so the change is seen.
 */
export function trackToShow(before: Song, after: Song, shown: string): string {
  const was = new Map(before.tracks.map(t => [t.id, t.instrument]));
  const changed = after.tracks.filter(t => was.get(t.id) !== t.instrument).map(t => t.id);
  return !changed.length || changed.includes(shown) ? shown : changed[0];
}

/** The song starting at another tempo, within what songs may have. */
export const setTempo = (s: Song, bpm: number): Song => {
  const next = clamp(bpm, MIN_BPM, MAX_BPM);
  return next === s.bpm ? s : { ...s, bpm: next };
};

/** The song's master volume, as a gain. */
export const masterVol = (s: Song) => s.vol ?? 1;

/** The song at another master volume. At 1 the field is left out, as in songs from before there was one. */
export const setMasterVol = ({ vol: _old, ...s }: Song, vol: number): Song => {
  const next = clamp(vol, 0, MAX_MASTER_VOL);
  return next === 1 ? s : { ...s, vol: next };
};

/** The song with a track's sequencers keeping to its tempo, or to their own. */
export const followTrack = (s: Song, id: string, on: boolean): Song =>
  updateTrack(s, id, ({ follow: _old, ...t }) => (on ? t : { ...t, follow: false }));

/** Whether the sequencers in a track's instrument keep to the song's tempo. */
export const followsSong = (t: Track) => t.follow !== false;

// ---------------------------------------------------------------------------------------------------
// The stretch that loops

/** The stretch the song loops now, if any. */
export const activeLoop = (s: Song): SongLoop | undefined => (s.loop?.off ? undefined : s.loop);

/** The song looping from one beat to another; the song itself if that is no stretch at all. */
export function loopSong(s: Song, start: number, end: number): Song {
  const a = tidyStart(start), b = tidyStart(end);
  return b - a < MIN_LENGTH ? s : { ...s, loop: { start: a, end: b } };
}

/** The song with its loop in another place, on only if it was on; the song itself if that is no stretch, or where it is already. */
export function placeLoop(s: Song, start: number, end: number): Song {
  if (s.loop?.start === start && s.loop.end === end) return s;
  const now = loopSong(s, start, end);
  return now === s || activeLoop(s) ? now : toggleLoop(now);
}

/**
 * The song with its loop switched on or off, keeping the stretch for the next time. A song that never had
 * one loops as a whole, in full bars, or over its first four bars while it has no clips.
 */
export function toggleLoop(s: Song): Song {
  if (!s.loop) return loopSong(s, 0, lastBarEnd(s) ?? barOf(s, 3).end);
  const { off, ...range } = s.loop;
  return { ...s, loop: off ? range : { ...range, off: true } };
}

/** The song with no stretch marked for a loop; the song itself if it has none. */
export function removeLoop(s: Song): Song {
  if (!s.loop) return s;
  const { loop: _gone, ...rest } = s;
  return rest;
}

/** The song once its playhead was put on a beat by hand: without its loop if that is on and the beat is outside it, else the song itself. */
export function withLoopLeft(s: Song, beat: number): Song {
  const loop = activeLoop(s);
  return loop && (beat < loop.start || beat > loop.end) ? removeLoop(s) : s;
}

// ---------------------------------------------------------------------------------------------------
// Changing clips

const tidyStart = (beat: number) => clamp(beat, 0, MAX_BEAT);
const tidyLength = (beats: number) => clamp(beats, MIN_LENGTH, MAX_BEAT);

/** The beat where the last clip ends; 0 without clips. */
export const songEnd = (s: Song) => s.tracks.reduce((end, t) => t.clips.reduce((e, c) => Math.max(e, c.start + c.length), end), 0);

/** The beat where its last section ends; 0 without any. */
export const sectionsEnd = (s: Pick<Song, 'sections'>) => (s.sections ?? []).reduce((end, x) => end + x.length, 0);

/** How many bars the song has, to the end of the one its last clip ends in; 0 without clips. */
export function barCount(s: Song): number {
  const end = songEnd(s), { index, start } = barAt(s, end);
  return end - start > 1e-6 ? index + 1 : index;
}

/** Where the song's last bar ends, in beats: that of the bar its last clip ends in. undefined without clips. */
export const lastBarEnd = (s: Song): number | undefined => barLineFrom(s, songEnd(s)) || undefined;

/** A new clip. */
export const makeClip = (start: number, length: number, notes: Note[] = []): Clip =>
  ({ id: uid('clip'), kind: 'notes', start: tidyStart(start), length: tidyLength(length), notes });

/**
 * The song with a clip on a track: in place of the clip with the same id, which may be on another track,
 * or else as a new one. Moving, resizing, drawing and copying clips all come down to this. Returns the song
 * itself if the clip is there already, or there is no such track.
 */
export function putClip(s: Song, trackId: string, clip: Clip): Song {
  const to = s.tracks.find(t => t.id === trackId);
  if (!to || to.clips.includes(clip)) return s;
  const placed = { ...clip, start: tidyStart(clip.start), length: tidyLength(clip.length) };
  return {
    ...s,
    tracks: s.tracks.map(t => {
      const here = t.clips.some(c => c.id === clip.id);
      if (t !== to) return here ? { ...t, clips: t.clips.filter(c => c.id !== clip.id) } : t;
      // On its own track the clip keeps its place in the list
      return { ...t, clips: here ? t.clips.map(c => (c.id === clip.id ? placed : c)) : [...t.clips, placed] };
    }),
  };
}

/** The song without the clips with these ids; the song itself if it has none of them. */
export function removeClips(s: Song, ids: readonly string[]): Song {
  const gone = (c: Clip) => ids.includes(c.id);
  if (!s.tracks.some(t => t.clips.some(gone))) return s;
  return { ...s, tracks: s.tracks.map(t => (t.clips.some(gone) ? { ...t, clips: t.clips.filter(c => !gone(c)) } : t)) };
}

/** A clip that repeats what it plays now when it is made longer, or one that plays its notes once. */
export function repeatClip({ loop: _old, ...c }: Clip, on: boolean): Clip {
  return on ? { ...c, loop: Math.max(MIN_CLIP_LOOP, c.length) } : c;
}

// ---------------------------------------------------------------------------------------------------
// Playing

/** The id the audio engine knows a track's module by. moduleId is its id in the track's flattened instrument. */
export const engineId = (trackId: string, moduleId: string) => trackId + SEPARATOR + moduleId;

/** The id an engine id has within its track: the engine id itself for one of no track. */
export function localId(id: string): string {
  const at = id.indexOf(SEPARATOR);
  return at < 0 ? id : id.slice(at + 1);
}

/** The track an engine id belongs to, or undefined for a module of no track. */
export function trackOf(id: string): string | undefined {
  const at = id.indexOf(SEPARATOR);
  return at < 0 ? undefined : id.slice(0, at);
}

/** The song with one track soloed and no other. */
export const soloOnly = (s: Song, id: string): Song =>
  s.tracks.reduce((now, t) => (!!t.solo === (t.id === id) ? now : mixTrack(now, t.id, { solo: t.id === id })), s);

/** A track's level in the mix. silent: muted, or left out by a solo; its gain is then 0, whatever line its volume follows. */
export interface TrackLevel {
  id: string; gain: number; pan: number; silent: boolean;
  /** What it sends to effect tracks, after its volume and pan, so that a silent track sends nothing. */
  sends: readonly { to: string; gain: number }[];
  /** How it ducks now, and under which track. */
  duck?: Duck;
  /** The group its sound goes into, in place of the song's output. direct: straight to the group's volume, past its instrument. */
  out?: { to: string; direct: boolean };
}

/**
 * Every track's level. While any track is soloed, only soloed ones sound; a muted track is silent even
 * then. A track switched off does not count as soloed, as it could only leave silence.
 * Effect tracks are heard whatever others are soloed, unless they are muted: a soloed track keeps its reverb.
 * A track in a group that is muted or off is silent too.
 */
export function trackLevels(s: Song): TrackLevel[] {
  const solo = soloedTracks(s, t => isOn(s, t) && !isEffectTrack(t));
  const own = (t: Track) => {
    if (isEffectTrack(t)) return !!t.mute;
    return !!t.mute || (!!solo && !solo.has(t.id));
  };
  const silent = (t: Track) => {
    const g = groupOf(s, t);
    return own(t) || (!!g && (!!g.mute || !!g.off));
  };
  return s.tracks.map(t => {
    const quiet = silent(t), out = outputOf(s, t), duck = duckOf(s, t);
    return { id: t.id, gain: quiet ? 0 : t.vol, pan: t.pan, silent: quiet, sends: sendsOf(s, t), ...(duck ? { duck } : {}), ...(out ? { out } : {}) };
  });
}

/**
 * Every track's instrument in one patch, as the audio engine plays it, leaving out tracks switched off, and those that rest as their recording plays (`resting`). Modules and cables are named by
 * their track too, so two tracks holding the same instrument do not clash, and a module keeps its id,
 * and with it its sound, when tracks are added, removed or reordered.
 */
export function songEnginePatch(s: Song, resting?: { has(trackId: string): boolean }): Patch {
  const out: Patch = { modules: [], cables: [] };
  for (const t of s.tracks) {
    if (!isOn(s, t) || resting?.has(t.id)) continue;
    const p = enginePatch(t.instrument), id = (x: string) => engineId(t.id, x);
    for (const m of p.modules) out.modules.push({ ...m, id: id(m.id) });
    for (const c of p.cables) out.cables.push({ ...c, id: id(c.id), from: { ...c.from, m: id(c.from.m) }, to: { ...c.to, m: id(c.to.m) } });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------
// Checking what is read back

/** Data of unknown shape, read field by field. */
type Raw = Record<string, unknown>;
const isRaw = (x: unknown): x is Raw => !!x && typeof x === 'object' && !Array.isArray(x);
const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** The objects in a list, or none if it is not a list. */
const raws = (x: unknown) => (Array.isArray(x) ? x.filter(isRaw) : []);
/** x within a–b, or def if it is not a number. */
const number = (x: unknown, a: number, b: number, def: number) => (isNumber(x) ? clamp(x, a, b) : def);

/** Hands out each usable id once, and a new one in place of an id that is missing, malformed or taken. */
function idKeeper(prefix: string) {
  const used = new Set<string>();
  return (x: unknown) => {
    let id = typeof x === 'string' && TRACK_ID.test(x) ? x : uid(prefix);
    while (used.has(id)) id = uid(prefix);
    used.add(id);
    return id;
  };
}

/** A note with its numbers in range, or null if it has no pitch, start or length. */
function sanitizeNote(x: Raw): Note | null {
  if (!isNumber(x.pitch) || !isNumber(x.start) || !isNumber(x.length) || x.length <= 0) return null;
  return { pitch: clamp(Math.round(x.pitch), 0, 127), start: clamp(x.start, -MAX_BEAT, MAX_BEAT), length: tidyLength(x.length), vel: number(x.vel, 0, 1, DEFAULT_VEL) };
}

/** The longest name of a link between clips that is kept. */
const MAX_LINK_NAME = 60;

/** A clip with only its usable notes, or null if it is of a kind not known here or has no place on the timeline. */
function sanitizeClip(x: Raw, clipId: (x: unknown) => string): Clip | null {
  if ((x.kind !== 'notes' && x.kind !== 'audio') || !isNumber(x.start) || !isNumber(x.length) || x.length <= 0) return null;
  const audio = x.kind === 'audio' ? sanitizeTake(x.audio) : undefined;
  if (audio === null) return null;
  const held = (y: Raw): TakeNotes => {
    const lanes = sanitizeLanes(y.lanes, MAX_BEAT), follow = audio ? undefined : sanitizeFollow(y.follow);
    return { notes: audio ? [] : raws(y.notes).map(sanitizeNote).filter((n): n is Note => !!n), ...(lanes ? { lanes } : {}), ...(follow ? { follow } : {}) };
  };
  const { notes, ...more } = held(x), takes = audio ? undefined : sanitizeNoteTakes(x.takes, y => held(y as Raw));
  return {
    id: clipId(x.id), kind: audio ? 'audio' : 'notes', start: tidyStart(x.start), length: tidyLength(x.length), notes, ...(audio ? { audio } : {}),
    ...(isNumber(x.loop) && x.loop > 0 ? { loop: clamp(x.loop, MIN_CLIP_LOOP, MAX_BEAT) } : {}),
    ...more, ...(takes ? { takes } : {}),
    ...(!audio && typeof x.link === 'string' && x.link && x.link.length <= MAX_LINK_NAME ? { link: x.link } : {}),
    ...(!audio && x.waves === true ? { waves: true as const } : {}),
  };
}

/** Tempo changes in order, one to a beat, without those that are on the first beat or change nothing. */
function sanitizeTempos(x: unknown, bpm: number): TempoChange[] {
  const byBeat = new Map(raws(x).flatMap(t => (isNumber(t.beat) && t.beat > 0 && isNumber(t.bpm) ? [[Math.min(t.beat, MAX_BEAT), clamp(t.bpm, MIN_BPM, MAX_BPM)]] : [])));
  const all = [...byBeat].map(([beat, tempo]) => ({ beat, bpm: tempo })).sort((a, b) => a.beat - b.beat);
  return all.filter((t, i) => t.bpm !== (all[i - 1]?.bpm ?? bpm)).slice(0, MAX_TEMPOS);
}

/** A bar length a song can have. */
const tidyBar = (beats: number) => Math.round(beats * BAR_PARTS) / BAR_PARTS;

/** Changes of the bar length in order, without those that change nothing. */
const sanitizeMeters = (x: unknown, own: number): MeterChange[] =>
  tidyMeters(own, raws(x).flatMap(m => (isNumber(m.beat) && m.beat > 0 && m.beat <= MAX_BEAT && isNumber(m.beatsPerBar) ? [{ beat: m.beat, beatsPerBar: tidyBar(clamp(m.beatsPerBar, 1, MAX_BEATS_PER_BAR)) }] : []))).slice(0, MAX_METERS);

/** Whether something is a colour as #rrggbb. */
const isColor = (x: unknown): x is string => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);

/** Sections with a name and a length, as far as a song can reach. */
function sanitizeSections(x: unknown): SongSection[] {
  let end = 0;
  return raws(x).flatMap((r): SongSection[] => {
    const name = tidyText(r.name, MAX_SECTION_NAME)?.trim();
    if (!isNumber(r.length) || r.length < MIN_LENGTH || end + r.length > MAX_BEAT) return [];
    end += r.length;
    return [{ name: name || 'Section', length: r.length, ...(isColor(r.color) ? { color: r.color.toLowerCase() } : {}) }];
  }).slice(0, MAX_SECTIONS);
}

/** Scenes, each with an id of its own. kept: gets the id each now has, by the one it was saved with. */
function sanitizeScenes(x: unknown, kept: Map<string, string>): Scene[] {
  const sceneId = idKeeper('scene');
  return raws(x).slice(0, MAX_SCENES).map((r): Scene => {
    const id = sceneId(r.id), name = tidyText(r.name, MAX_SCENE_NAME)?.trim(), rounds = isNumber(r.rounds) ? clamp(Math.round(r.rounds), 0, MAX_SCENE_ROUNDS) : 0;
    if (typeof r.id === 'string' && !kept.has(r.id)) kept.set(r.id, id);
    return { id, ...(name ? { name } : {}), ...(isColor(r.color) ? { color: r.color.toLowerCase() } : {}), ...(rounds ? { rounds } : {}) };
  });
}

/** The field of a song or track for its lines: none without any. */
const withAuto = (lines: Record<string, Line> | undefined) => (lines ? { auto: lines } : {});

/**
 * Repairs a song loaded from storage or a file: instruments are checked as racks are (see sanitize),
 * unusable clips and notes are dropped, and numbers are brought into range. A track whose instrument
 * cannot be read keeps its clips, with an empty rack, and a song without tracks gets one with an empty rack.
 * Returns null if x is not a song.
 */
export function sanitizeSong(x: unknown): Song | null {
  if (!isRaw(x) || !Array.isArray(x.tracks)) return null;
  const trackId = idKeeper('track'), clipId = idKeeper('clip');
  const saved = raws(x.tracks), sceneIds = new Map<string, string>(), scenes = sanitizeScenes(x.scenes, sceneIds);
  const tracks = (saved.length ? saved : [{}]).map((t: Raw, i): Track => {
    const instrument = sanitize(t.instrument, true) ?? { modules: [], cables: [] };
    const name = tidyText(t.name, MAX_INSTRUMENT_NAME);
    const slots = isRaw(t.slots) && t.isGroup !== true ? Object.entries(t.slots).flatMap(([scene, c]) => {
      const id = sceneIds.get(scene), clip = id && isRaw(c) ? sanitizeClip(c, clipId) : null;
      return id && clip ? [[id, { ...clip, start: 0 }] as const] : [];
    }) : [];
    return {
      id: trackId(t.id),
      ...(name?.trim() ? { name } : {}),
      color: isColor(t.color) ? t.color : CABLE_COLORS[i % CABLE_COLORS.length],
      instrument,
      clips: raws(t.clips).map(c => sanitizeClip(c, clipId)).filter((c): c is Clip => !!c),
      ...(slots.length ? { slots: Object.fromEntries(slots) } : {}),
      vol: number(t.vol, 0, MAX_TRACK_VOL, 1),
      pan: number(t.pan, -1, 1, 0),
      ...(t.mute === true ? { mute: true } : {}),
      ...(t.solo === true ? { solo: true } : {}),
      ...(t.off === true ? { off: true } : {}),
      ...(t.frozen === true ? { frozen: true } : {}),
      ...(t.follow === false ? { follow: false } : {}),
      ...(t.mic === true ? { mic: true } : {}),
      ...(t.takesUnder === true ? { takesUnder: true } : {}),
      ...(t.takesHidden === true ? { takesHidden: true } : {}),
      ...(t.isGroup === true ? { isGroup: true } : {}),
      ...withAuto(sanitizeLines(t.auto, [MIX_PARAMS.vol, MIX_PARAMS.pan])),
    };
  });
  // Sends, ducking and groups name tracks by id, which may have been changed above
  const kept = new Map(saved.map((t: Raw, i) => [typeof t.id === 'string' ? t.id : '', tracks[i]?.id]));
  for (const [i, t] of tracks.entries()) {
    const sends = sanitizeSends(saved[i]?.sends, id => kept.get(id)), named = saved[i]?.group, group = typeof named === 'string' ? kept.get(named) : undefined;
    const duck = sanitizeDuck(saved[i]?.duck, id => kept.get(id));
    if (sends || duck || group) tracks[i] = { ...t, ...(sends ? { sends } : {}), ...(duck ? { duck } : {}), ...(group ? { group } : {}) };
  }
  const out: Song = {
    tracks: [...gathered(tracks)],
    bpm: number(x.bpm, MIN_BPM, MAX_BPM, DEFAULT_BPM),
    beatsPerBar: tidyBar(number(x.beatsPerBar, 1, MAX_BEATS_PER_BAR, DEFAULT_BEATS_PER_BAR)),
  };
  const tempos = sanitizeTempos(x.tempos, out.bpm);
  if (tempos.length) out.tempos = tempos;
  const meters = sanitizeMeters(x.meters, out.beatsPerBar);
  if (meters.length) out.meters = meters;
  const swing = sanitizeSwing(x.swing);
  if (swing) out.swing = swing;
  const key = sanitizeKey(x.key);
  if (key) out.key = key;
  const keys = sanitizeKeys(x.keys, key, MAX_BEAT);
  if (keys.length) out.keys = keys;
  const chords = sanitizeChords(x.chords);
  if (chords.length) out.chords = chords;
  const sections = sanitizeSections(x.sections);
  if (sections.length) out.sections = sections;
  Object.assign(out, sanitizeLyricSets(x.lyrics, x.lyricSets));
  if (scenes.length) out.scenes = scenes;
  if (isRaw(x.loop) && isNumber(x.loop.start) && isNumber(x.loop.end)) {
    const start = tidyStart(x.loop.start), end = tidyStart(x.loop.end);
    if (end - start >= MIN_LENGTH) out.loop = { start, end, ...(x.loop.off === true ? { off: true } : {}) };
  }
  const part = sanitizePart(x.part, kept);
  if (part) out.part = part;
  const vol = number(x.vol, 0, MAX_MASTER_VOL, 1);
  if (vol !== 1) out.vol = vol;
  Object.assign(out, withAuto(sanitizeLines(isRaw(x.auto) ? x.auto : undefined, [MASTER_PARAM])));
  const category = tidySongCategory(x.category);
  if (category) out.category = category;
  const name = tidyText(x.name, MAX_INSTRUMENT_NAME);
  if (name !== undefined) out.name = name;
  const desc = tidyText(x.desc, MAX_DESC);
  if (desc?.trim()) out.desc = desc;
  const example = tidyOrigin(x.example);
  if (example !== undefined) out.example = example;
  return tidyLinks(out);
}

/** Whether b is another song than a, rather than a after an edit: an edit keeps some of the tracks, and a song opened has new ones. */
export const isOtherSong = (a: Song, b: Song) => a !== b && !b.tracks.some(t => a.tracks.some(u => u.id === t.id));
