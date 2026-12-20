// Makes a song of a MIDI file: its parts (see MidiPart), and then tracks for those that were chosen, played by the
// instruments chosen for them. Pure rules; ui/midiImport shows them, and knows the instruments.
import { CABLE_COLORS } from './cableColors';
import { GM_DRUMS, gmName, type GmProgram } from './generalMidi';
import type { MidiEvent, MidiFile } from './midiFile';
import { clamp } from './params';
import { freshIds, uid } from './patch';
import { makeClip, MAX_BEAT, MAX_BEATS_PER_BAR, MAX_BPM, MAX_TRACK_VOL, MIN_BPM, MIN_LENGTH, type Clip, type Note, type Song, type Track } from './song';
import type { Patch } from './types';

/** The most notes a file may have: more would not fit in the browser's storage. */
export const MAX_MIDI_NOTES = 50_000;

/** What one program plays on one channel of one track: what becomes a track of the song. Its notes start in beats from the start of the song. */
export interface MidiPart { name: string; gm: GmProgram; notes: Note[]; vol: number; pan: number }

/** What a file comes to: its parts in order, its tempo and bar, and what of it a song cannot hold, in words for the user. */
export interface MidiSong { bpm: number; beatsPerBar: number; parts: MidiPart[]; remarks: string[] }

/** The controllers that matter here. */
const MODULATION = 1, VOLUME = 7, PAN = 10, EXPRESSION = 11, SUSTAIN = 64;
/** The channel General MIDI keeps for drums, counted from 0. */
const DRUM_CHANNEL = 9;
/** What a channel starts with, by General MIDI. */
const FULL = 127, USUAL_VOLUME = 100, MIDDLE = 64;
/** A rest of this many whole bars starts a new clip. */
const REST_BARS = 2;
/** Longest name of a song or track, in characters. */
const MAX_NAME = 60;

/** General MIDI's curve from volume and expression to a gain, where the usual volume is 1. */
const gainOf = (volume: number, expression: number) => clamp((volume * expression / (USUAL_VOLUME * FULL)) ** 2, 0, MAX_TRACK_VOL);
/** Beats without the crumbs that dividing leaves, which would only make the saved song longer. */
const tidy = (beats: number) => Math.round(beats * 1e6) / 1e6;
const times = (n: number) => (n === 1 ? 'once' : `${n} times`);

/** A part while it is put together. */
interface Draft { track: number; channel: number; gm: GmProgram; notes: Note[]; vol: number; pan: number }
/** A note begun. held: its key is down; if not, only the pedal holds it. */
interface Sounding { note: Note; from: number; held: boolean }
/** What a channel is set to as the file goes on. */
interface Channel { program: number; volume: number; expression: number; pan: number; pedal: boolean; on: Map<number, Sounding[]> }

/** Every event in order. At one tick, the settings of sounds come before the notes they are for, which may be on another track. */
function inOrder(file: MidiFile) {
  const last = (e: MidiEvent) => (e.kind === 'program' || (e.kind === 'control' && e.control !== SUSTAIN) ? 0 : 1);
  return file.tracks.flatMap((t, track) => t.events.map(e => ({ e, track })))
    .sort((a, b) => a.e.tick - b.e.tick || last(a.e) - last(b.e)); // the rest stay as the file has them
}

/** The tempo that lasts for most of the music: the median over its beats, so that a slow ending does not count for much. */
function mainTempo(changes: readonly { tick: number; bpm: number }[], end: number): number {
  if (!changes.length) return 120;
  const lasting = changes.map((c, i) => ({ bpm: c.bpm, ticks: Math.max(0, (changes[i + 1]?.tick ?? end) - c.tick) })).sort((a, b) => a.bpm - b.bpm);
  let half = lasting.reduce((sum, c) => sum + c.ticks, 0) / 2;
  return lasting.find(c => c.ticks > 0 && (half -= c.ticks) <= 0)?.bpm ?? changes[0].bpm;
}

/** Works out the parts of a file, or why there is nothing to open. */
export function midiSong(file: MidiFile): MidiSong | { error: string } {
  const events = inOrder(file), count = events.filter(x => x.e.kind === 'on').length;
  if (!count) return { error: file.damaged ? 'That MIDI file is damaged: no notes could be read from it.' : 'That MIDI file has no notes.' };
  if (count > MAX_MIDI_NOTES) return { error: `That MIDI file has ${count.toLocaleString('en')} notes. A song can take ${MAX_MIDI_NOTES.toLocaleString('en')}.` };

  const beat = (tick: number) => Math.min(tick / file.ticksPerBeat, MAX_BEAT);
  const end = file.tracks.reduce((e, t) => Math.max(e, t.end), 0);
  const channels = new Map<number, Channel>(), drafts = new Map<string, Draft>();
  const tempos: { tick: number; bpm: number }[] = [], meters: { beats: number; unit: number }[] = [];
  const playing = new Set<number>(); // the channels that have had a note
  let bends = false, modulated = false, moves = false;
  const channelOf = (n: number) => {
    let c = channels.get(n);
    if (!c) channels.set(n, (c = { program: 0, volume: USUAL_VOLUME, expression: FULL, pan: MIDDLE, pedal: false, on: new Map() }));
    return c;
  };
  const finish = (s: Sounding, tick: number) => { s.note.length = tidy(Math.max(MIN_LENGTH, beat(tick) - beat(s.from))); };

  for (const { e, track } of events) {
    if (e.kind === 'tempo') { if (tempos[tempos.length - 1]?.bpm !== e.bpm) tempos.push(e); continue; }
    if (e.kind === 'meter') { const was = meters[meters.length - 1]; if (was?.beats !== e.beats || was.unit !== e.unit) meters.push(e); continue; }
    const c = channelOf(e.channel), drums = e.channel % 16 === DRUM_CHANNEL;
    if (e.kind === 'program') c.program = e.program;
    else if (e.kind === 'bend') bends ||= playing.has(e.channel);
    else if (e.kind === 'on') {
      const gm: GmProgram = drums ? 'drums' : c.program + 1, key = `${track}/${e.channel}/${gm}`, vol = gainOf(c.volume, c.expression);
      let d = drafts.get(key);
      if (!d) drafts.set(key, (d = { track, channel: e.channel, gm, notes: [], vol, pan: clamp((c.pan - MIDDLE) / (FULL - MIDDLE), -1, 1) }));
      if (!d.vol) d.vol = vol; // a part that fades in starts from silence, which is not how loud it is
      const same = c.on.get(e.pitch) ?? [];
      for (const s of same) if (!s.held) finish(s, e.tick); // struck again, a string starts over
      const note: Note = { pitch: e.pitch, start: tidy(beat(e.tick)), length: MIN_LENGTH, vel: Math.round(e.vel / FULL * 1000) / 1000 };
      d.notes.push(note);
      c.on.set(e.pitch, [...same.filter(s => s.held), { note, from: e.tick, held: true }]);
      playing.add(e.channel);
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
    } else if (e.control === MODULATION) modulated ||= e.value > 0;
    else if (e.control === VOLUME || e.control === EXPRESSION || e.control === PAN) {
      const k = e.control === VOLUME ? 'volume' : e.control === PAN ? 'pan' : 'expression';
      moves ||= c[k] !== e.value && playing.has(e.channel);
      c[k] = e.value;
    }
  }
  for (const c of channels.values()) for (const list of c.on.values()) for (const s of list) finish(s, end);

  const bpm = clamp(Math.round(mainTempo(tempos, end) * 1000) / 1000, MIN_BPM, MAX_BPM);
  const meter = meters[0] ?? { beats: 4, unit: 4 }, quarters = meter.beats * 4 / meter.unit;
  const beatsPerBar = clamp(Math.ceil(quarters), 1, MAX_BEATS_PER_BAR);
  const remarks: string[] = [];
  if (file.damaged) remarks.push('The file is damaged or cut short. What could be read is here.');
  if (tempos.length > 1) remarks.push(`The tempo changes ${times(tempos.length - 1)}. The song plays at ${Math.round(bpm * 10) / 10} bpm throughout, the tempo of most of it.`);
  if (beatsPerBar !== quarters) remarks.push(`Bars of ${meter.beats}/${meter.unit} do not fit a song, so it counts ${beatsPerBar} beats to a bar. The notes play right, but do not line up with the bars.`);
  if (meters.length > 1) remarks.push(`The bar length changes ${times(meters.length - 1)}. The song keeps the first one, so later notes may not line up with the bars.`);
  const left = [bends ? 'pitch bends' : '', modulated ? 'vibrato from the modulation wheel' : ''].filter(Boolean).join(' and ');
  if (left) remarks.push(`Left out: ${left}.`);
  if (moves) remarks.push('Volume or pan moves during the music. Each track keeps the setting it starts with.');

  // A track's name belongs to its part, unless it has several: then each goes by its sound
  const drawn = [...drafts.values()].sort((a, b) => a.track - b.track || a.channel - b.channel);
  const parts = drawn.map((d): MidiPart => {
    const own = file.tracks[d.track].name, alone = drawn.filter(x => x.track === d.track).length === 1;
    return { name: ((alone && own) || (d.gm === 'drums' ? GM_DRUMS : gmName(d.gm))).slice(0, MAX_NAME), gm: d.gm, notes: d.notes, vol: d.vol, pan: d.pan };
  });
  return { bpm, beatsPerBar, parts, remarks };
}

/** Notes in order as clips: a new one after every long rest. Clips start and end on bars. */
export function clipsOf(notes: readonly Note[], beatsPerBar: number): Clip[] {
  const out: Clip[] = [];
  let group: Note[] = [], from = 0, to = 0; // the clip being filled, in bars
  const close = () => {
    const start = from * beatsPerBar;
    if (group.length) out.push(makeClip(start, (to - from) * beatsPerBar, group.map(n => ({ ...n, start: tidy(n.start - start) }))));
  };
  for (const n of notes) {
    const bar = Math.floor(n.start / beatsPerBar + 1e-6), last = Math.max(bar + 1, Math.ceil((n.start + n.length) / beatsPerBar - 1e-6));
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
const NOTE_PEAK = 0.7;

/** The stretches of notes as steps of the loudness they add, in order: their power, as different sounds add up by it. */
function powerSteps(parts: readonly MidiPart[]) {
  return parts.flatMap(p => p.notes.flatMap(n => {
    const power = (n.vel * p.vol) ** 2;
    return [{ at: n.start, power }, { at: n.start + n.length, power: -power }];
  })).sort((a, b) => a.at - b.at || a.power - b.power);
}

/**
 * How much the tracks must be turned down for their loudest moment to stay below full scale: 1 or less. MIDI files put
 * every track near full volume, and leave the rest to the sound card.
 */
export function headroom(parts: readonly MidiPart[]): number {
  let now = 0, most = 0;
  for (const e of powerSteps(parts)) most = Math.max(most, now += e.power);
  return Math.min(1, 1 / (NOTE_PEAK * Math.sqrt(most) || 1));
}

/** The most voices one instrument plays at once. */
const MAX_VOICES = 8;
/** About how many voices an ordinary computer can play at once; see "The processor" in docs/midi-plan.md. */
export const MAX_LIVE_VOICES = 32;

/** The most notes that sound at once, where a part counts no more than an instrument can play. */
export function voicesAtOnce(parts: readonly MidiPart[]): number {
  const steps = parts.flatMap((p, part) => p.notes.flatMap(n => [{ at: n.start, part, by: 1 }, { at: n.start + n.length, part, by: -1 }]))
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

/** A part with the instrument that plays it. off: its track starts switched off. */
export interface PlayedPart { part: MidiPart; instrument: Patch; off?: boolean }

/** Tracks for some parts, coloured in turn from a place in the colours. */
function tracksOf(played: readonly PlayedPart[], beatsPerBar: number, firstColor: number): Track[] {
  const down = headroom(played.filter(p => !p.off).map(p => p.part));
  return played.map(({ part, instrument, off }, i) => ({
    id: uid('track'), name: part.name, color: CABLE_COLORS[(firstColor + i) % CABLE_COLORS.length], instrument: freshIds(instrument),
    clips: clipsOf(part.notes, beatsPerBar), vol: Math.round(part.vol * down * 100) / 100, pan: Math.round(part.pan * 100) / 100, ...(off ? { off } : {}),
  }));
}

/** A new song of some of a file's parts, at least one. */
export const songOfParts = (m: MidiSong, name: string, played: readonly PlayedPart[]): Song =>
  ({ name, bpm: m.bpm, beatsPerBar: m.beatsPerBar, tracks: tracksOf(played, m.beatsPerBar, 0) });

/** A song with some of a file's parts as further tracks. It keeps its own tempo and bars. */
export const addParts = (s: Song, played: readonly PlayedPart[]): Song =>
  ({ ...s, tracks: [...s.tracks, ...tracksOf(played, s.beatsPerBar, s.tracks.length)] });

/** A song's name from a file's. */
export const nameOfFile = (file: string) => file.replace(/\.(midi?|kar|rmi)$/i, '').replace(/_+/g, ' ').trim().slice(0, MAX_NAME);
