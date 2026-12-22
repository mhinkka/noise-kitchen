// What a tracker module holds: patterns of rows, in which every channel can start a note and carry an effect, and the samples that play them.
// The same for all formats: each has a reader (readMod.ts), and one player goes through them (play.ts). Pure data.
import type { Loop } from '../wavFile';

/** An effect: its number, where the extended ones (E1, E9…) are 0xE1, 0xE9 and so on, and its value. */
export type Effect = readonly [code: number, value: number];

/** What a channel does in a row. note: a MIDI note; sample: which one, from 1; missing means nothing new. */
export interface Cell { note?: number; sample?: number; effect?: Effect }

/** A sample. rate: how many numbers a second it plays at C4 (MIDI 60); cents: its fine tuning; volume: 0 to 1, which notes start at. */
export interface TrackerSample { name: string; data: Int16Array; rate: number; cents: number; volume: number; loop?: Loop }

/**
 * A module. orders: the patterns in the order they play; patterns: rows of cells, one for each channel. amiga: made for the Amiga itself, which
 * has no panning effects and a limited range of pitches. damaged: something of the file is missing.
 */
export interface TrackerModule {
  kind: string; title: string; channels: number; orders: readonly number[]; patterns: readonly (readonly (readonly Cell[])[])[]; samples: readonly TrackerSample[];
  speed: number; tempo: number; amiga: boolean; damaged?: boolean;
}

/** The most channels. */
export const MAX_CHANNELS = 32;
/** The note at which a sample plays as fast as it was recorded: C4. */
export const ROOT = 60;
/** The period of that note: the lower one is, the higher the pitch. The Amiga played a number of the sample every so many ticks of its clock. */
export const ROOT_PERIOD = 428;
