// Makes a song of a MIDI file: its parts (see MidiPart), and then tracks for those that were chosen, played by the
// instruments chosen for them. Pure rules; ui/midiImport shows them, and knows the instruments.
import type { Meter } from './meter';
import { barAt, barLineFrom, barNumberAt, barOf, barsOf, tidyMeters, type Bars } from './bars';
import { keyOfSignature, likelyKeys, MAX_KEYS, tidyKeys, type KeyChange, type SongKey } from './scales';
import { CABLE_COLORS } from './cableColors';
import { GM_DRUMS, gmName, type GmProgram } from './generalMidi';
import { LANE_KINDS, LANES, MAX_BEND, valueAt, withLane, type LaneKind, type LanePoint, type Lanes } from './lanes';
import type { ChordChange } from './chords';
import { aboutMidi } from './midiAbout';
import { chordsOfFile } from './midiChords';
import type { LyricLine } from './lyrics';
import { lyricsOfFile } from './midiLyrics';
import { sectionsOfFile } from './midiSections';
import { readMidiFile, type MidiEvent, type MidiFile } from './midiFile';
import { DRUM_CHANNEL, FULL, MIDDLE, MIDI, USUAL_VOLUME } from './midiNumbers';
import { clamp } from './params';
import { freshIds, uid } from './patch';
import { makeClip, MAX_BEAT, MAX_BEATS_PER_BAR, MAX_METERS, type MeterChange, MAX_BPM, MAX_TEMPOS, MAX_TRACK_VOL, MIN_BPM, MIN_LENGTH, BAR_PARTS, type Clip, type Note, type Song, type SongSection, type TempoChange, type Track } from './song';
import type { Patch } from './types';

/** The most notes a file may have: more would not fit in the browser's storage. */
export const MAX_MIDI_NOTES = 50_000;

/** What one program plays on one channel of one track: what becomes a track of the song. Its notes and lanes are in beats from the start of the song. */
export interface MidiPart { name: string; gm: GmProgram; notes: Note[]; vol: number; pan: number; lanes?: Lanes }

/** What a file comes to: its parts in order, its tempo and the length of its bars with the changes of them, what of it a song cannot hold, in words for the user, and what it says about itself, as Markdown. */
export interface MidiSong { bpm: number; tempos?: TempoChange[]; beatsPerBar: number; meters?: MeterChange[]; parts: MidiPart[]; remarks: string[]; about?: string; key?: SongKey; keys?: KeyChange[]; chords?: ChordChange[]; sections?: SongSection[]; lyrics?: LyricLine[] }

const { modulation: MODULATION, data: DATA, volume: VOLUME, pan: PAN, expression: EXPRESSION, dataFine: DATA_FINE, sustain: SUSTAIN, otherFine: OTHER_FINE, other: OTHER, settingFine: SETTING_FINE, setting: SETTING } = MIDI;
/** How far a channel's wheel bends to begin with, in semitones. */
const USUAL_BEND = 2;
/** The smallest change of a lane that is kept, for pitch bend in semitones, and the most points of one: files send far more than anyone hears. */
const FINEST = 0.01, FINEST_BEND = 0.03, MOST_POINTS = 5000;
/** A rest of this many whole bars starts a new clip. */
const REST_BARS = 2;
/** Longest name of a song or track, in characters. */
const MAX_NAME = 60;

/** General MIDI's curve from volume and expression to a gain, where the usual volume is 1. */
const gainOf = (volume: number, expression: number) => clamp((volume * expression / (USUAL_VOLUME * FULL)) ** 2, 0, MAX_TRACK_VOL);
/** A pan controller as −1 (left) to 1 (right). */
const panOf = (pan: number) => clamp((pan - MIDDLE) / (FULL - MIDDLE), -1, 1);
/** Beats without the crumbs that dividing leaves, which would only make the saved song longer. */
export const tidy = (beats: number) => Math.round(beats * 1e6) / 1e6;

/** A part while it is put together. */
interface Draft { track: number; channel: number; gm: GmProgram; notes: Note[]; vol: number; pan: number }
/** A note begun. held: its key is down; if not, only the pedal holds it. */
interface Sounding { note: Note; from: number; held: boolean }
/** What a channel is set to as the file goes on. wheel: where its pitch wheel is, −1 to 1; range: how far that bends; setting: which setting the data controllers change. */
interface Channel {
  program: number; volume: number; expression: number; pan: number; pedal: boolean; on: Map<number, Sounding[]>;
  wheel: number; range: number; setting: [number, number];
  /** Where its lanes have been, in beats from the start of the song; the volume as a gain. */
  moves: Record<LaneKind, LanePoint[]>;
}

/** Every event in order. At one tick, the settings of sounds come before the notes they are for, which may be on another track. */
function inOrder(file: MidiFile) {
  const last = (e: MidiEvent) => (e.kind === 'program' || (e.kind === 'control' && e.control !== SUSTAIN) ? 0 : 1);
  return file.tracks.flatMap((t, track) => t.events.map(e => ({ e, track })))
    .sort((a, b) => a.e.tick - b.e.tick || last(a.e) - last(b.e)); // the rest stay as the file has them
}

/** The tempo a file starts at, which is 120 unless it says otherwise, and the changes after that. Of several on one beat, the last counts. */
function tempoMap(changes: readonly TempoChange[]): Pick<MidiSong, 'bpm' | 'tempos'> {
  const byBeat = new Map([[0, 120], ...changes.map((c): [number, number] => [c.beat, clamp(Math.round(c.bpm * 1000) / 1000, MIN_BPM, MAX_BPM)])]);
  const all = [...byBeat].map(([beat, bpm]) => ({ beat, bpm })).sort((a, b) => a.beat - b.beat);
  const tempos = all.filter((t, i) => i > 0 && t.bpm !== all[i - 1].bpm).slice(0, MAX_TEMPOS);
  return { bpm: all[0].bpm, ...(tempos.length ? { tempos } : {}) };
}

/** How near to the start the first bar length of a file still is the one the song starts with, in beats. */
const AT_START = 0.05;

/** The bars of a file, which are 4/4 until it says otherwise. odd: the first bar length that a song cannot have, and the one it gets instead. */
function barsOfFile(meters: readonly (Meter & { beat: number })[]): { bars: Bars; odd?: Meter & { length: number } } {
  const fitted = meters.map(({ beats, unit, beat }) => ({ beats, unit, beat, quarters: beats * 4 / unit, length: clamp(Math.ceil(beats * 4 / unit * BAR_PARTS) / BAR_PARTS, 1, MAX_BEATS_PER_BAR) }));
  const own = fitted.filter(m => m.beat <= AT_START).pop()?.length ?? 4;
  const changes = tidyMeters(own, fitted.filter(m => m.beat > AT_START && m.beat < MAX_BEAT).map(m => ({ beat: m.beat, beatsPerBar: m.length }))).slice(0, MAX_METERS);
  const odd = fitted.find(m => m.length !== m.quarters);
  return { bars: { beatsPerBar: own, ...(changes.length ? { meters: changes } : {}) }, ...(odd ? { odd } : {}) };
}

/** Works out the parts of a file, or why there is nothing to open. */
export function midiSong(file: MidiFile): MidiSong | { error: string } {
  const events = inOrder(file), count = events.filter(x => x.e.kind === 'on').length;
  if (!count) return { error: file.damaged ? 'That MIDI file is damaged: no notes could be read from it.' : 'That MIDI file has no notes.' };
  if (count > MAX_MIDI_NOTES) return { error: `That MIDI file has ${count.toLocaleString('en')} notes. A song can take ${MAX_MIDI_NOTES.toLocaleString('en')}.` };

  const beat = (tick: number) => Math.min(tick / file.ticksPerBeat, MAX_BEAT);
  const end = file.tracks.reduce((e, t) => Math.max(e, t.end), 0);
  const channels = new Map<number, Channel>(), drafts = new Map<string, Draft>();
  const tempos: TempoChange[] = [], meters: (Meter & { tick: number })[] = [];
  const channelOf = (n: number) => {
    let c = channels.get(n);
    if (!c) channels.set(n, (c = { program: 0, volume: USUAL_VOLUME, expression: FULL, pan: MIDDLE, pedal: false, on: new Map(), wheel: 0, range: USUAL_BEND, setting: [FULL, FULL],
      moves: { bend: [], mod: [], vol: [[0, gainOf(USUAL_VOLUME, FULL)]], pan: [] } }));
    return c;
  };
  /** Notes that a lane of a channel moves. Of several moves on one beat, the last counts. */
  const moveLane = (c: Channel, kind: LaneKind, tick: number, value: number) => {
    const points = c.moves[kind], at = tidy(beat(tick));
    if (points[points.length - 1]?.[0] === at) points.pop();
    points.push([at, value]);
  };
  const bend = (c: Channel, tick: number) => moveLane(c, 'bend', tick, clamp(c.wheel * c.range, -MAX_BEND, MAX_BEND));
  const finish = (s: Sounding, tick: number) => { s.note.length = tidy(Math.max(MIN_LENGTH, beat(tick) - beat(s.from))); };

  for (const { e, track } of events) {
    if (e.kind === 'tempo') { tempos.push({ beat: tidy(beat(e.tick)), bpm: e.bpm }); continue; }
    if (e.kind === 'meter') { const was = meters[meters.length - 1]; if (was?.beats !== e.beats || was.unit !== e.unit) meters.push({ beats: e.beats, unit: e.unit, tick: e.tick }); continue; }
    const c = channelOf(e.channel), drums = e.channel % 16 === DRUM_CHANNEL;
    if (e.kind === 'program') c.program = e.program;
    else if (e.kind === 'bend') { c.wheel = e.value; bend(c, e.tick); }
    else if (e.kind === 'on') {
      const gm: GmProgram = drums ? 'drums' : c.program + 1, key = `${track}/${e.channel}/${gm}`, vol = gainOf(c.volume, c.expression);
      let d = drafts.get(key);
      if (!d) drafts.set(key, (d = { track, channel: e.channel, gm, notes: [], vol, pan: panOf(c.pan) }));
      if (!d.vol) d.vol = vol; // a part that fades in starts from silence, which is not how loud it is
      const same = c.on.get(e.pitch) ?? [];
      for (const s of same) if (!s.held) finish(s, e.tick); // struck again, a string starts over
      const note: Note = { pitch: e.pitch, start: tidy(beat(e.tick)), length: MIN_LENGTH, vel: Math.round(e.vel / FULL * 1000) / 1000 };
      d.notes.push(note);
      c.on.set(e.pitch, [...same.filter(s => s.held), { note, from: e.tick, held: true }]);
    } else if (e.kind === 'off') {
      const list = c.on.get(e.pitch) ?? [], s = list.find(x => x.held); // the one begun first
      if (!s) continue;
      if (c.pedal && !drums) s.held = false;
      else { finish(s, e.tick); c.on.set(e.pitch, list.filter(x => x !== s)); }
    } else if (e.control === SUSTAIN) {
      const down = e.value >= 64;
      if (c.pedal && !down) for (const [pitch, list] of c.on) {
        for (const s of list) if (!s.held) finish(s, e.tick);
        c.on.set(pitch, list.filter(s => s.held));
      }
      c.pedal = down;
    } else if (e.control === MODULATION) moveLane(c, 'mod', e.tick, e.value / FULL);
    else if (e.control === VOLUME || e.control === EXPRESSION) {
      c[e.control === VOLUME ? 'volume' : 'expression'] = e.value;
      moveLane(c, 'vol', e.tick, gainOf(c.volume, c.expression));
    } else if (e.control === PAN) moveLane(c, 'pan', e.tick, panOf(c.pan = e.value));
    // How far the wheel bends is setting 0/0, chosen by two controllers and given by a third; a fourth adds cents
    else if (e.control === SETTING) c.setting[0] = e.value;
    else if (e.control === SETTING_FINE) c.setting[1] = e.value;
    else if (e.control === OTHER || e.control === OTHER_FINE) c.setting = [FULL, FULL];
    else if (!c.setting[0] && !c.setting[1] && (e.control === DATA || e.control === DATA_FINE)) {
      c.range = e.control === DATA ? e.value : Math.floor(c.range) + e.value / 100;
      if (c.wheel) bend(c, e.tick);
    }
  }
  for (const c of channels.values()) for (const list of c.on.values()) for (const s of list) finish(s, end);

  const { bars, odd } = barsOfFile(meters.map(m => ({ ...m, beat: tidy(beat(m.tick)) })));
  const remarks: string[] = [];
  if (file.damaged) remarks.push('The file is damaged or cut short. What could be read is here.');
  if (odd) remarks.push(`Bars of ${odd.beats}/${odd.unit} do not fit a song, so it counts ${odd.length} beats to such a bar. The notes play right, but do not line up with the bars.`);

  // A track's name belongs to its part, unless it has several: then each goes by its sound
  const drawn = [...drafts.values()].sort((a, b) => a.track - b.track || a.channel - b.channel);
  const parts = drawn.map((d): MidiPart => {
    const own = file.tracks[d.track].name, alone = drawn.filter(x => x.track === d.track).length === 1;
    return { name: ((alone && own) || (d.gm === 'drums' ? GM_DRUMS : gmName(d.gm))).slice(0, MAX_NAME), gm: d.gm, notes: d.notes, ...movement(d, channelOf(d.channel).moves) };
  });
  const { lyrics, rest: noLyrics } = lyricsOfFile(file, tick => tidy(beat(tick)));
  const { chords, rest: noChords } = chordsOfFile(noLyrics, tick => tidy(beat(tick)));
  const music = parts.reduce((e, p) => p.notes.reduce((a, n) => Math.max(a, n.start + n.length), e), 0), lastBar = barLineFrom(bars, music);
  const { sections, rest } = sectionsOfFile(noChords, beat, bars, lastBar);
  const about = aboutMidi(rest, parts.map(p => p.name)), starts = beat(file.keys?.[0]?.tick ?? 0) < bars.beatsPerBar, key = starts ? keyOf(file, parts) : undefined;
  // The tracks of a file may each name the keys, and those of one place come to one change
  const keys = tidyKeys(key, (file.keys ?? []).map(k => ({ beat: tidy(beat(k.tick)), ...keyOfSignature(k) })).filter(k => k.beat >= (starts ? 1e-3 : 0))).slice(0, MAX_KEYS);
  return { ...tempoMap(tempos), ...bars, parts, remarks, ...(about ? { about } : {}), ...(key ? { key } : {}), ...(keys.length ? { keys } : {}), ...(chords.length ? { chords } : {}), ...(sections.length ? { sections } : {}), ...(lyrics.length ? { lyrics } : {}) };
}

/** The key a file says it is in. Many programs write C major into every file, so that is only believed if the notes fit it. */
function keyOf(file: MidiFile, parts: readonly MidiPart[]): SongKey | undefined {
  const key = file.key && keyOfSignature(file.key);
  if (!key || file.key!.sharps || file.key!.minor) return key;
  return likelyKeys(parts.filter(p => p.gm !== 'drums').flatMap(p => p.notes)).some(k => !k.root && k.scale === 'major') ? key : undefined;
}

/** A lane without the moves too small to hear, and with no more points than are worth keeping. It always comes back to rest exactly. */
export function coarser(points: readonly LanePoint[], finest: number, rest: number): LanePoint[] {
  const out: LanePoint[] = [];
  for (const p of points) {
    const last = out[out.length - 1]?.[1] ?? rest;
    if (Math.abs(p[1] - last) >= finest || (p[1] === rest && last !== rest)) out.push([p[0], Math.round(p[1] * 1000) / 1000]);
  }
  return out.length > MOST_POINTS ? coarser(points, finest * 2, rest) : out;
}

/**
 * How loud a part is and where in the stereo picture, and the lanes of what moves while it plays. A volume that moves is
 * counted from the loudest it gets, as a lane only turns down.
 */
function movement({ notes, vol, pan }: Draft, moves: Record<LaneKind, LanePoint[]>): Pick<MidiPart, 'vol' | 'pan' | 'lanes'> {
  const first = notes.reduce((a, n) => Math.min(a, n.start), Infinity), end = notes.reduce((a, n) => Math.max(a, n.start + n.length), 0);
  /** The values of a lane while the part plays: the one it starts with, and those that come later. */
  const heard = (kind: LaneKind) => [valueAt(moves[kind], first, LANES[kind].rest), ...moves[kind].filter(p => p[0] > first && p[0] < end).map(p => p[1])];
  const moving = (kind: LaneKind) => { const [start, ...later] = heard(kind); return later.some(v => Math.abs(v - start) >= FINEST); };
  const loudest = heard('vol').reduce((a, v) => Math.max(a, v), 0);
  const fades = moving('vol') && loudest > 0, pans = moving('pan');
  const upTo = (points: readonly LanePoint[]) => points.filter(p => p[0] < end);
  const lanes: Lanes = {
    ...(heard('bend').some(Boolean) ? { bend: coarser(upTo(moves.bend), FINEST_BEND, 0) } : {}),
    ...(heard('mod').some(Boolean) ? { mod: coarser(upTo(moves.mod), FINEST, 0) } : {}),
    ...(fades ? { vol: coarser(upTo(moves.vol).map((p): LanePoint => [p[0], Math.min(1, p[1] / loudest)]), FINEST, 1) } : {}),
    ...(pans ? { pan: coarser(upTo(moves.pan), FINEST, 0) } : {}),
  };
  return { vol: fades ? loudest : vol, pan: pans ? 0 : pan, ...(Object.keys(lanes).length ? { lanes } : {}) };
}

/** A clip from one beat to another, with these notes and what the lanes do meanwhile, all in beats from the start of the song. */
export function cutClip(notes: readonly Note[], lanes: Lanes, start: number, end: number): Clip {
  const clip = makeClip(start, end - start, notes.map(n => ({ ...n, start: tidy(n.start - start) })));
  return LANE_KINDS.reduce((c, kind) => {
    const lane = lanes[kind];
    if (!lane) return c;
    const inside = lane.filter(p => p[0] > start && p[0] < end).map((p): LanePoint => [tidy(p[0] - start), p[1]]);
    return withLane(c, kind, [[0, valueAt(lane, start, LANES[kind].rest)], ...inside]);
  }, clip);
}

/** Notes in order as clips, with the lanes that move over them: a new one after every long rest. Clips start and end on bars. */
export function clipsOf(notes: readonly Note[], bars: Bars, lanes: Lanes = {}): Clip[] {
  const out: Clip[] = [];
  let group: Note[] = [], from = 0, to = 0; // the clip being filled, in bars
  const close = () => {
    const start = barOf(bars, from).start, end = barOf(bars, to).start;
    if (!group.length) return;
    out.push(cutClip(group, lanes, start, end));
  };
  for (const n of notes) {
    const bar = barAt(bars, n.start).index, last = Math.max(bar + 1, barNumberAt(bars, barLineFrom(bars, n.start + n.length)) - 1);
    if (!group.length || bar - to >= REST_BARS) { close(); group = []; from = bar; to = last; }
    group.push(n);
    to = Math.max(to, last);
  }
  close();
  return out;
}

/**
 * What a note at full velocity adds to the peaks of a mix, where 1 is full scale. Measured with the built-in instruments: a note
 * alone reaches 0.5, but the notes of a chord line up now and then, which adding their power does not count.
 */
export const NOTE_PEAK = 0.7;

/** The stretches of notes as steps of the loudness they add, in order: their power, as different sounds add up by it. */
function powerSteps(parts: readonly Pick<MidiPart, 'notes' | 'vol'>[]) {
  return parts.flatMap(p => p.notes.flatMap(n => {
    const power = (n.vel * p.vol) ** 2;
    return [{ at: n.start, power }, { at: n.start + n.length, power: -power }];
  })).sort((a, b) => a.at - b.at || a.power - b.power);
}

/**
 * How much the tracks must be turned down for their loudest moment to stay below full scale: 1 or less. MIDI files put
 * every track near full volume, and leave the rest to the sound card.
 */
export function headroom(parts: readonly Pick<MidiPart, 'notes' | 'vol'>[]): number {
  let now = 0, most = 0;
  for (const e of powerSteps(parts)) most = Math.max(most, now += e.power);
  return Math.min(1, 1 / (NOTE_PEAK * Math.sqrt(most) || 1));
}

/** The most voices one instrument plays at once. */
const MAX_VOICES = 8;
/** About how many voices an ordinary computer can play at once; see "The processor" in docs/midi-plan.md. */
export const MAX_LIVE_VOICES = 32;

/** The most notes that sound at once, where a part counts no more than an instrument can play, and the drums, which take little, not at all. */
export function voicesAtOnce(parts: readonly Pick<MidiPart, 'gm' | 'notes'>[]): number {
  const steps = parts.flatMap((p, part) => (p.gm === 'drums' ? [] : p.notes).flatMap(n => [{ at: n.start, part, by: 1 }, { at: n.start + n.length, part, by: -1 }]))
    .sort((a, b) => a.at - b.at || a.by - b.by);
  const held = parts.map(() => 0);
  let now = 0, most = 0;
  for (const { part, by } of steps) {
    now -= Math.min(held[part], MAX_VOICES);
    held[part] += by;
    now += Math.min(held[part], MAX_VOICES);
    most = Math.max(most, now);
  }
  return most;
}

/** A part with the instrument that plays it. */
export interface PlayedPart { part: MidiPart; instrument: Patch }

/** Tracks for some parts, coloured in turn from a place in the palette. */
function tracksOf(played: readonly PlayedPart[], bars: Bars, palette: readonly string[], firstColor: number): Track[] {
  const down = headroom(played.map(p => p.part));
  return played.map(({ part, instrument }, i) => ({
    id: uid('track'), name: part.name, color: palette[(firstColor + i) % palette.length], instrument: freshIds(instrument),
    clips: clipsOf(part.notes, bars, part.lanes), vol: Math.round(part.vol * down * 100) / 100, pan: Math.round(part.pan * 100) / 100,
  }));
}

/** A new song of some of a file's parts, at least one, described by what the file says of itself. palette: the colours tracks take in turn. */
export const songOfParts = (m: MidiSong, name: string, played: readonly PlayedPart[], palette: readonly string[] = CABLE_COLORS): Song =>
  ({ name, ...(m.about ? { desc: m.about } : {}), bpm: m.bpm, ...(m.tempos ? { tempos: m.tempos } : {}), ...barsOf(m), ...(m.key ? { key: m.key } : {}), ...(m.keys ? { keys: m.keys } : {}), ...(m.chords ? { chords: m.chords } : {}), ...(m.sections ? { sections: m.sections } : {}), ...(m.lyrics ? { lyrics: m.lyrics } : {}), tracks: tracksOf(played, m, palette, 0) });

/** A song with some of a file's parts as further tracks. It keeps its own tempo and bars. */
export const addParts = (s: Song, played: readonly PlayedPart[], palette: readonly string[] = CABLE_COLORS): Song =>
  ({ ...s, tracks: [...s.tracks, ...tracksOf(played, s, palette, s.tracks.length)] });

/** The song in a MIDI file's bytes, or why there is none. Damaged bytes are reported, never thrown. */
export function midiSongOfBytes(bytes: Uint8Array): MidiSong | { error: string } {
  try {
    const raw = readMidiFile(bytes);
    return 'error' in raw ? raw : midiSong(raw);
  } catch { return { error: 'That file could not be read.' }; }
}

/** A song's name from a file's. */
export const nameOfFile = (file: string) => file.replace(/\.(midi?|kar|rmi)$/i, '').replace(/_+/g, ' ').trim().slice(0, MAX_NAME);
