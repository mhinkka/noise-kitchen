// What a tracker module holds: patterns of rows, in which every channel can start a note and carry effects, and the instruments and samples that
// play them. The same for all formats: each has a reader (readMod.ts, readXm.ts, readS3m.ts), and one player goes through them (play.ts). Pure data.
import type { Envelope } from '../envelope';
import type { Loop } from '../wavFile';

/**
 * An effect: its number, where the extended ones (E1, E9…) are 0xE1, 0xE9 and so on, and its value. XM files go on after F with letters: G is
 * 0x10, H 0x11 and so on. In the cells of S3M files it is the number of its letter, from 1 for A, which s3mChannel.ts makes into the others.
 */
export type Effect = readonly [code: number, value: number];

/** Effects that set the speed and the tempo alone: F does either, by its value. */
export const SPEED = 0x101, TEMPO = 0x102;

/**
 * What a channel does in a row. note: a MIDI note, or its key let go; sample: which instrument, from 1, called so as in MOD files each is one
 * sample; column: the effect in the volume column of an XM or S3M file. Missing means nothing new.
 */
export interface Cell { note?: number | 'off'; sample?: number; effect?: Effect; column?: Effect }

/**
 * A sample. rate: how many numbers a second it plays at its root note, C4 (MIDI 60) unless it says otherwise; cents: its fine tuning; volume: 0
 * to 1, which notes start at; pan: −1 to 1, where it has a place of its own. shift: how many semitones above the note written its pitch is
 * counted, which the rate has in it already: slides that go by periods are wider the lower they are.
 */
export interface TrackerSample { name: string; data: Int16Array; rate: number; root?: number; cents: number; volume: number; pan?: number; shift?: number; loop?: Loop }

/** The notes a sample of an instrument plays for. sample: its number in the module, from 0. */
export interface TrackerZone { sample: number; low: number; high: number }

/** The vibrato an instrument has by itself. shape: sine, square, rising, falling; sweep: ticks until it is all there; depth: 0 to 15; rate: how far it goes in a tick, of 256. */
export interface AutoVibrato { shape: number; sweep: number; depth: number; rate: number }

/**
 * An instrument. vol, pan: its envelopes, with their points in ticks, from 0 to 1 and −1 to 1; fade: ticks until a note let go has died away,
 * or 0 if it does not by itself; adlib: it is for the AdLib sound chip, so there is no sample. A note without a volume envelope ends when it is let go.
 */
export interface TrackerInstrument { name: string; zones: readonly TrackerZone[]; vol?: Envelope; pan?: Envelope; fade: number; vibrato?: AutoVibrato; adlib?: boolean }

/**
 * A module. orders: the patterns in the order they play, where END_OF_SONG is where it ends; patterns: rows of cells, one for each channel. amiga: made for the Amiga itself, which
 * has no panning effects and a limited range of pitches. xm: how FastTracker 2 plays it: linear: slides are as wide at any pitch; restart: the
 * place in the order it goes on from at its end. s3m: how Scream Tracker 3 does: fast: volume slides move in the first tick too; narrow: it keeps
 * to the Amiga's pitches. pans: where each channel is, −1 to 1; without them they are as on the Amiga. volume: that of everything to begin with, 0 to 64. damaged: something of the file is missing.
 */
export interface TrackerModule {
  kind: string; title: string; channels: number; orders: readonly number[]; patterns: readonly (readonly (readonly Cell[])[])[];
  instruments: readonly TrackerInstrument[]; samples: readonly TrackerSample[];
  speed: number; tempo: number; amiga: boolean; xm?: { linear: boolean; restart: number }; s3m?: { fast: boolean; narrow: boolean }; pans?: readonly number[]; volume?: number; damaged?: boolean;
}

/** In the order of patterns: the song ends here. */
export const END_OF_SONG = -1;
/** The most channels. */
export const MAX_CHANNELS = 32;
/** The note at which a sample plays as fast as it was recorded: C4. */
export const ROOT = 60;
/** The period of that note: the lower one is, the higher the pitch. The Amiga played a number of the sample every so many ticks of its clock. */
export const ROOT_PERIOD = 428;
/** Every key. */
export const ALL_KEYS = { low: 0, high: 127 };
