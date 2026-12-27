// Reads Standard MIDI Files: the bytes into tracks of events, each at its place in ticks. It knows nothing of songs;
// core/midiImport.ts makes one of what is read. Files found on the web are often slightly broken, so reading goes on past
// what it can, and says that something was missing.

import { isKaraoke } from './midiLyrics';
import type { KeySignature } from './scales';

/** Something a MIDI file says, at a tick from the start. channel: 0–15, or 16 and up for a further port's. */
export type MidiEvent = { tick: number } & (
  | { kind: 'on'; channel: number; pitch: number; vel: number }
  | { kind: 'off'; channel: number; pitch: number }
  | { kind: 'control'; channel: number; control: number; value: number }
  | { kind: 'program'; channel: number; program: number }
  | { kind: 'bend'; channel: number; value: number }
  | { kind: 'tempo'; bpm: number }
  | { kind: 'meter'; beats: number; unit: number }
);

/** Words in a file that nothing plays. A marker names a place in the music; an instrument text belongs to its track. */
export interface MidiText { tick: number; kind: 'text' | 'copyright' | 'instrument' | 'marker'; text: string }
/** Which of these a meta event is, by its number. The lyrics, 5, are words. */
const TEXTS: Partial<Record<number, MidiText['kind']>> = { 1: 'text', 2: 'copyright', 3: 'text', 4: 'instrument', 6: 'marker' };
/** The most texts of a track that are kept, as karaoke files have one for each syllable. */
const MOST_TEXTS = 1000;

/** A syllable of the lyrics as the file has it, with its spaces and line breaks: a lyric event, or a text of a karaoke file. */
export interface MidiWord { tick: number; kind: 'lyric' | 'text'; text: string }
/** The numbers of those meta events, and the most of a track that are kept. */
const LYRIC = 5, TEXT = 1, MOST_WORDS = 20_000;

/** One track of a file: its events in order, its name, texts and syllables if it has any, and the tick where it ends. */
export interface MidiTrack { name?: string; texts?: MidiText[]; words?: MidiWord[]; events: MidiEvent[]; end: number }

/** What a file holds. damaged: part of it could not be read; key: the key it says it is in, by its sharps, or flats below 0; keys: every key it names, in order, each from a tick on. */
export interface MidiFile { ticksPerBeat: number; tracks: MidiTrack[]; damaged: boolean; key?: KeySignature; keys?: (KeySignature & { tick: number })[] }

/** The largest file that is read, in bytes. */
export const MAX_MIDI_BYTES = 5 * 1024 * 1024;

/** A file counting in seconds has no beats; it gets those of this tempo, which is what MIDI assumes without one. */
const PLAIN_BPM = 120;

/** Thrown where a track stops making sense. */
class Cut extends Error {}

/** Walks through bytes. Reading past the end throws Cut. */
class Reader {
  constructor(private readonly bytes: Uint8Array, public at = 0, private readonly end = bytes.length) {}
  get done() { return this.at >= this.end; }
  byte() {
    if (this.done) throw new Cut();
    return this.bytes[this.at++];
  }
  /** A big-endian number of n bytes. */
  number(n: number) {
    let x = 0;
    while (n--) x = x * 256 + this.byte();
    return x;
  }
  /** A number of any length, seven bits to a byte. */
  varying() {
    let x = 0;
    for (let i = 0; i < 4; i++) {
      const b = this.byte();
      x = x * 128 + (b & 127);
      if (b < 128) return x;
    }
    throw new Cut(); // longer than MIDI allows: this is not a number
  }
  /** The next n bytes. */
  take(n: number) {
    if (this.at + n > this.end) throw new Cut();
    return this.bytes.subarray(this.at, (this.at += n));
  }
  /** A data byte of a channel message, which never has its top bit set. */
  data() {
    const b = this.byte();
    if (b > 127) throw new Cut();
    return b;
  }
}

/** Text as files write it: UTF-8 in newer ones, Latin-1 in the old. */
function decoded(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('latin1').decode(bytes); }
}

/** The same on one line, without what cannot be shown. */
function textOf(bytes: Uint8Array): string {
  return [...decoded(bytes)].map(c => (c < ' ' || c === '\x7f' ? ' ' : c)).join('').trim();
}

/** Reads the events of one track into `into`, which keeps what was read before a Cut. plain: the file counts in seconds, so tempos mean nothing; onKey: told of the keys. */
function readTrack(r: Reader, into: MidiTrack, plain: boolean, onKey: (key: KeySignature & { tick: number }) => void) {
  let tick = 0, status = 0, port = 0;
  while (!r.done) {
    tick += r.varying();
    into.end = tick;
    const first = r.byte();
    if (first === 0xff) {
      const type = r.byte(), data = r.take(r.varying());
      if (type === 0x2f) return;
      const kind = TEXTS[type], text = kind && textOf(data);
      if (type === 0x03 && into.name === undefined) into.name = text || undefined;
      else if (kind && text && (into.texts ??= []).length < MOST_TEXTS) into.texts.push({ tick, kind, text });
      if ((type === LYRIC || type === TEXT) && data.length && (into.words ??= []).length < MOST_WORDS) into.words.push({ tick, kind: type === LYRIC ? 'lyric' : 'text', text: decoded(data).replace(/\0/g, '') });
      if (type === 0x59 && data.length >= 2) { const sharps = data[0] << 24 >> 24; if (Math.abs(sharps) <= 7) onKey({ tick, sharps, minor: data[1] === 1 }); }
      if (type === 0x21 && data.length) port = data[0];
      if (type === 0x51 && data.length >= 3 && !plain) {
        const micros = data[0] * 65536 + data[1] * 256 + data[2];
        if (micros) into.events.push({ tick, kind: 'tempo', bpm: 60e6 / micros });
      }
      if (type === 0x58 && data.length >= 2 && data[0]) into.events.push({ tick, kind: 'meter', beats: data[0], unit: 2 ** Math.min(data[1], 6) });
      continue;
    }
    if (first === 0xf0 || first === 0xf7) { r.take(r.varying()); continue; }
    if (first > 0xf0) throw new Cut();
    // A message may leave its first byte out when it is the same as the last one's
    if (first >= 0x80) status = first; else if (status) r.at--; else throw new Cut();
    const channel = port * 16 + (status & 15), kind = status >> 4;
    if (kind === 8 || kind === 9) {
      const pitch = r.data(), vel = r.data();
      into.events.push(kind === 9 && vel ? { tick, kind: 'on', channel, pitch, vel } : { tick, kind: 'off', channel, pitch });
    } else if (kind === 11) {
      const control = r.data(), value = r.data();
      into.events.push({ tick, kind: 'control', channel, control, value });
    } else if (kind === 12) into.events.push({ tick, kind: 'program', channel, program: r.data() });
    else if (kind === 14) { const low = r.data(), high = r.data(); into.events.push({ tick, kind: 'bend', channel, value: (high * 128 + low) / 8192 - 1 }); }
    else { r.data(); if (kind === 10) r.data(); } // how hard a key is pressed while held
  }
  throw new Cut(); // a track must say where it ends
}

/** The file in some bytes, or why it cannot be read. */
export function readMidiFile(bytes: Uint8Array): MidiFile | { error: string } {
  if (bytes.length > MAX_MIDI_BYTES) return { error: `That file is too large: a MIDI file can be up to ${MAX_MIDI_BYTES / 1024 / 1024} MB.` };
  if (!bytes.length) return { error: 'That file is empty.' };
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  // Some files are wrapped in a RIFF file, where the MIDI file comes after its 20-byte header
  const start = tag(0) === 'RIFF' && tag(20) === 'MThd' ? 20 : 0;
  if (tag(start) !== 'MThd') return { error: 'That is not a MIDI file.' };
  const r = new Reader(bytes, start + 4);
  let format: number, division: number;
  try {
    const length = r.number(4), next = r.at + length;
    format = r.number(2);
    r.number(2); // how many tracks there should be; those that are there count
    division = r.number(2);
    r.at = Math.max(r.at, next);
  } catch { return { error: 'That MIDI file is cut short: there is no music in it.' }; }
  if (format > 1) return { error: 'That MIDI file holds several separate pieces (format 2), which cannot be opened as one song.' };
  const plain = division >= 0x8000; // frames a second and ticks a frame, in place of ticks a beat
  const perSecond = (256 - (division >> 8)) * (division & 255);
  const ticksPerBeat = plain ? perSecond * 60 / PLAIN_BPM : division;
  if (!ticksPerBeat) return { error: 'That MIDI file is damaged: it does not say how long a beat is.' };

  const tracks: MidiTrack[] = [];
  let damaged = false;
  const keys: NonNullable<MidiFile['keys']> = [];
  while (bytes.length - r.at >= 8) {
    const kind = tag(r.at);
    r.at += 4;
    const length = r.number(4), from = r.at;
    if (kind === 'MTrk') {
      const track: MidiTrack = { events: [], end: 0 };
      try { readTrack(new Reader(bytes, from, Math.min(bytes.length, from + length)), track, plain, k => keys.push(k)); } catch (e) {
        if (!(e instanceof Cut)) throw e;
        damaged = true;
      }
      // Texts are only the words of a song in a karaoke file
      const all = track.words ?? [], sings = isKaraoke(all.filter(w => w.kind === 'text')), words = all.filter(w => w.kind === 'lyric' || sings);
      delete track.words;
      if (words.length) track.words = words;
      tracks.push(track);
    }
    r.at = from + length;
  }
  keys.sort((a, b) => a.tick - b.tick);
  const [first] = keys;
  return { ticksPerBeat, tracks, damaged, ...(first ? { key: { sharps: first.sharps, minor: first.minor }, keys } : {}) };
}
