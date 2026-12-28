// Makes a MIDI file of a song: the reverse of core/midiImport.ts. Pure rules: which tracks can go into one, the channel each
// gets, and its notes and lanes as events. ui/midiExport shows the choices. See decision 32.
//
// A file has 16 channels, one of them for drums, and a channel has one sound, one volume and one pitch wheel. Every track gets
// a channel of its own while there are enough. After that the tracks most alike share one, and so do all drum tracks:
// how loud each is then goes into its notes, and what moves the whole channel is left out.
import { enginePatch } from './bypass';
import { isOn } from './groups';
import { gmFamily, gmName, type GmProgram } from './generalMidi';
import { laneAt, laneEvents, LANES, type LaneKind } from './lanes';
import { chordTexts } from './midiChords';
import { lyricWords } from './midiLyrics';
import { sectionTexts } from './midiSections';
import type { MidiEvent, MidiFile, MidiTrack } from './midiFile';
import { meterOf } from './meter';
import { DRUM_CHANNEL, FULL, MIDDLE, MIDI, USUAL_VOLUME } from './midiNumbers';
import { clamp } from './params';
import { lastBarEnd, trackLevels, trackName, type Song, type Track } from './song';
import { songName } from './songShare';
import { signatureOf } from './scales';
import { noteTargets, playsDrums, runsOnNotes, trackNotes } from './songPlayback';
import { TRANSPOSE_JACK } from './transpose';
import { swung, type Swing } from './swing';
import type { ModType, Patch } from './types';

/** Ticks to a beat: a 64th of a beat, the shortest note, and all triplets are whole numbers of them. */
const TICKS = 960;
/** The channels for all but drums. */
const CHANNELS = Array.from({ length: 16 }, (_, i) => i).filter(c => c !== DRUM_CHANNEL);
/** What plays a track whose instrument stands for no program: a piano. */
const STAND_IN: GmProgram = 1;
/** The highest gain a channel's volume can say. */
const MOST_GAIN = (FULL / USUAL_VOLUME) ** 2;
/** Modules that make notes of their own. */
const SEQUENCERS: readonly ModType[] = ['seq', 'seq3', 'euclid', 'trigs', 'arp'];

/** A track as the dialog lists it. */
export interface MidiExportTrack {
  id: string; name: string;
  /** The program to begin with, and whether the instrument says so itself. */
  gm: GmProgram; known: boolean;
  /** How many notes its clips play. */
  notes: number;
  /** Its instrument has sequencers, whose notes are not in the song. */
  sequenced: boolean;
  /** Its notes are not the ones heard: they only say when its sequencers play, and how high. */
  onlyStarts: boolean;
  /** It is heard in the mix: on, and not silenced by mute, solo or its volume. */
  heard: boolean;
}

/** Whether what plays the notes of an instrument takes their pitch, rather than only when they start and end, or how far a sequencer's pattern is moved. */
function takesPitch(p: Patch): boolean {
  const targets = new Set(noteTargets(p));
  return !targets.size || p.modules.some(m => targets.has(m.id) && (m.type !== 'trackin' || p.cables.some(c => c.from.m === m.id && (c.from.p === 'voct' || c.from.p === 'pv') && c.to.p !== TRANSPOSE_JACK)));
}

/** The tracks of a song, and what there is to say of each in a MIDI file. */
export function midiExportTracks(s: Song): MidiExportTrack[] {
  const heard = new Set(trackLevels(s).filter(l => l.gain > 0).map(l => l.id));
  return s.tracks.map(t => {
    const p = enginePatch(t.instrument), drums = playsDrums(t.instrument);
    return {
      id: t.id, name: trackName(t), gm: t.instrument.gm ?? (drums ? 'drums' : STAND_IN), known: !!t.instrument.gm || drums,
      notes: trackNotes(s, t).length, sequenced: p.modules.some(m => SEQUENCERS.includes(m.type)), onlyStarts: runsOnNotes(t.instrument) || !takesPitch(p),
      heard: isOn(s, t) && heard.has(t.id),
    };
  });
}

/** Whether a track goes along unless the user says otherwise. */
export const goesAlong = (t: MidiExportTrack) => t.notes > 0 && t.heard && !t.onlyStarts;

/** A track with the program that is to play it. */
export interface ChosenTrack { track: Track; gm: GmProgram }

/** Tracks on one channel, which has one program. */
interface Group { gm: GmProgram; tracks: Track[] }

const hasLane = (t: Track, kind: LaneKind) => t.clips.some(c => c.lanes?.[kind]?.length);
/** Whether a track's lanes move more than its volume, which other tracks on its channel would have to follow. */
const moves = (t: Track) => hasLane(t, 'bend') || hasLane(t, 'mod') || hasLane(t, 'pan');

/** How much is lost when two groups share a channel: above all their sound, then their movements, then their places. */
function unlike(a: Group, b: Group): number {
  const sound = a.gm === b.gm ? 0 : 1000 + (gmFamily(a.gm) === gmFamily(b.gm) ? 0 : 1000) + Math.abs(+a.gm - +b.gm);
  return sound + ([...a.tracks, ...b.tracks].some(moves) ? 10 : 0) + Math.abs(a.tracks[0].pan - b.tracks[0].pan);
}

/** The tracks by channel, no more than there are. */
function byChannel(chosen: readonly ChosenTrack[]): Map<number, Group> {
  const drums = chosen.filter(c => c.gm === 'drums').map(c => c.track);
  const groups: Group[] = chosen.filter(c => c.gm !== 'drums').map(c => ({ gm: c.gm, tracks: [c.track] }));
  while (groups.length > CHANNELS.length) {
    let best = { a: 0, b: 1, cost: Infinity };
    for (let b = 1; b < groups.length; b++) for (let a = 0; a < b; a++) {
      const cost = unlike(groups[a], groups[b]);
      if (cost < best.cost) best = { a, b, cost };
    }
    const [gone] = groups.splice(best.b, 1), kept = groups[best.a];
    groups[best.a] = { gm: kept.gm, tracks: [...kept.tracks, ...gone.tracks] };
  }
  return new Map([...groups.map((g, i): [number, Group] => [CHANNELS[i], g]), ...(drums.length ? [[DRUM_CHANNEL, { gm: 'drums', tracks: drums }] as [number, Group]] : [])]);
}

const tickOf = (beat: number) => Math.round(beat * TICKS);
/** A share of the whole as a data byte. */
const byte = (x: number) => clamp(Math.round(x * FULL), 0, FULL);
/** −1 (left) to 1 (right) as a pan controller. */
const panByte = (pan: number) => MIDDLE + Math.round(clamp(pan, -1, 1) * (FULL - MIDDLE));

/** A note on its channel, in ticks. */
interface Sounding { track: Track; pitch: number; vel: number; from: number; to: number }

/**
 * The notes of a channel, where a key can only be down once: a note that starts while another of its pitch sounds ends that one and
 * takes over the rest of it, and of two that start together one is kept. loud: the volume of the channel, if tracks share it.
 */
function notesOf(s: Song, tracks: readonly Track[], loud?: number): Sounding[] {
  const { swing } = s;
  const all = tracks.flatMap(track => trackNotes(s, track).map((n): Sounding => {
    const from = tickOf(swung(n.start, swing)), share = loud ? track.vol * laneAt(track.clips, 'vol', n.start) / loud : 1;
    return { track, pitch: n.pitch, vel: Math.max(1, byte(n.vel * share)), from, to: Math.max(from + 1, tickOf(swung(n.end, swing))) };
  })).sort((a, b) => a.from - b.from);
  const down = new Map<number, Sounding>(), out: Sounding[] = [];
  for (const n of all) {
    const was = down.get(n.pitch);
    if (was?.from === n.from) { was.to = Math.max(was.to, n.to); was.vel = Math.max(was.vel, n.vel); continue; }
    if (was && was.to > n.from) { n.to = Math.max(n.to, was.to); was.to = n.from; }
    down.set(n.pitch, n);
    out.push(n);
  }
  return out;
}

/** The events of a lane, without those that change nothing by the time they are numbers in a file. */
function laneAs(t: Track, kind: LaneKind, swing: Swing | undefined, event: (value: number) => MidiEvent & { tick: 0 }): MidiEvent[] {
  let last = JSON.stringify(event(LANES[kind].rest));
  return laneEvents(t.clips, kind, 0, Infinity).flatMap(({ beat, value }) => {
    const e = event(value), now = JSON.stringify(e);
    if (now === last) return [];
    last = now;
    return [{ ...e, tick: tickOf(swung(beat, swing)) }];
  });
}

/** At one tick, the notes that end come first, and those that start last, so that the settings between are for these. */
const RANK: Partial<Record<MidiEvent['kind'], number>> = { off: 0, on: 2 };
const inOrder = (events: MidiEvent[]) => events.sort((a, b) => a.tick - b.tick || (RANK[a.kind] ?? 1) - (RANK[b.kind] ?? 1));

/** The tracks of a channel as tracks of the file. down: what all volumes are turned down by. How the song swings, a file says by where its notes are. */
function channelTracks(s: Song, channel: number, { gm, tracks }: Group, down: number): Map<Track, MidiTrack> {
  const { swing } = s, shared = tracks.length > 1, [first] = tracks, loud = tracks.reduce((v, t) => Math.max(v, t.vol), 0);
  const control = (number: number, value: number) => ({ tick: 0 as const, kind: 'control' as const, channel, control: number, value });
  const setup: MidiEvent[] = [
    { tick: 0, kind: 'program', channel, program: gm === 'drums' ? 0 : gm - 1 },
    control(MIDI.volume, Math.round(USUAL_VOLUME * Math.sqrt(loud * down))), control(MIDI.pan, panByte(first.pan)),
  ];
  const lanes: MidiEvent[] = [];
  if (!shared) {
    const range = clamp(Math.ceil(laneEvents(first.clips, 'bend', 0, Infinity).reduce((m, e) => Math.max(m, Math.abs(e.value)), 0)), 2, LANES.bend.max);
    if (hasLane(first, 'bend')) setup.push(control(MIDI.setting, 0), control(MIDI.settingFine, 0), control(MIDI.data, range), control(MIDI.dataFine, 0), control(MIDI.setting, FULL), control(MIDI.settingFine, FULL));
    lanes.push(
      ...laneAs(first, 'bend', swing, v => ({ tick: 0, kind: 'bend', channel, value: v / range })),
      ...laneAs(first, 'mod', swing, v => control(MIDI.modulation, byte(v))),
      ...laneAs(first, 'vol', swing, v => control(MIDI.expression, byte(Math.sqrt(v)))),
      ...laneAs(first, 'pan', swing, v => control(MIDI.pan, panByte(first.pan + v))),
    );
  }
  const notes = notesOf(s, tracks, shared ? loud : undefined);
  // Every track says what its channel is set to, as some programs keep only what is on the track itself
  return new Map(tracks.map(t => {
    const events = notes.filter(n => n.track === t).flatMap((n): MidiEvent[] => [
      { tick: n.from, kind: 'on', channel, pitch: n.pitch, vel: n.vel }, { tick: n.to, kind: 'off', channel, pitch: n.pitch }]);
    const all = [...setup, ...inOrder([...lanes, ...events])];
    return [t, { name: trackName(t), events: all, end: all[all.length - 1].tick }];
  }));
}

const quoted = (names: readonly string[]) => names.map(n => `“${n}”`).join(', ').replace(/, (?=[^,]*$)/, ' and ');

/** What tracks that share a channel lose by it, in words, or nothing. */
function lossOf({ gm, tracks }: Group, chosen: readonly ChosenTrack[]): string[] {
  if (tracks.length < 2) return [];
  const others = chosen.some(c => tracks.includes(c.track) && c.gm !== gm), moved = tracks.some(moves), apart = tracks.some(t => t.pan !== tracks[0].pan);
  if (!others && !moved && !apart) return [];
  const lost = [...(others ? [`are all played by ${gmName(gm)}`] : []), ...(apart ? ['have the same pan'] : []), ...(moved ? ['lose their pitch bend, modulation and moving pan'] : [])];
  return [`${quoted(tracks.map(trackName))} share a channel, as a MIDI file has ${gm === 'drums' ? 'only one for drums' : 'no more than 15 besides the drums'}. There they ${lost.join(' and ')}.`];
}

/** A song's tracks as a MIDI file, with the programs chosen for them, and what of them it could not keep, in words for the user. */
export function midiOfSong(s: Song, chosen: readonly ChosenTrack[]): { file: MidiFile; remarks: string[] } {
  const channels = byChannel(chosen), loudest = chosen.reduce((v, c) => Math.max(v, c.track.vol), 0);
  const down = Math.min(1, MOST_GAIN / (loudest || 1)); // together, so that they stay in balance
  const written = new Map([...channels].flatMap(([channel, g]) => [...channelTracks(s, channel, g, down)]));
  const tempos = [{ beat: 0, bpm: s.bpm }, ...(s.tempos ?? [])], meters = [{ beat: 0, beatsPerBar: s.beatsPerBar }, ...(s.meters ?? [])];
  // The bar lines of a file do not swing, and neither do the sections, which start on them
  const texts = [...sectionTexts(s, tickOf), ...chordTexts(s, beat => tickOf(swung(beat, s.swing)))].sort((a, b) => a.tick - b.tick);
  const words = lyricWords(s, tickOf);
  const head: MidiTrack = {
    name: songName(s), end: tickOf(lastBarEnd(s) ?? 0), ...(texts.length ? { texts } : {}), ...(words.length ? { words } : {}),
    events: [...meters.map((m): MidiEvent => ({ tick: tickOf(m.beat), kind: 'meter', ...meterOf(m.beatsPerBar) })), ...tempos.map((t): MidiEvent => ({ tick: tickOf(t.beat), kind: 'tempo', bpm: t.bpm }))].sort((a, b) => a.tick - b.tick),
  };
  return {
    file: { ticksPerBeat: TICKS, tracks: [head, ...chosen.map(c => written.get(c.track)!)], damaged: false, ...(s.key ? { key: signatureOf(s.key) } : {}), ...(s.keys ? { keys: s.keys.map(k => ({ tick: tickOf(k.beat), ...signatureOf(k) })) } : {}) },
    remarks: [...channels.values()].flatMap(g => lossOf(g, chosen)),
  };
}
