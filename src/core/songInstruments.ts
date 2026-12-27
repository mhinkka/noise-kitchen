// The instruments a song plays, one per track, as song tooltips list them: each with its track's name and
// colour, and what its own tooltip needs (description and modules).
import { instrumentColor, instrumentName, moduleSummary, type ModuleUse } from './instrumentInfo';
import type { GmProgram } from './generalMidi';
import { trackName, type Song } from './song';

/** One track's instrument, as a song's tooltip shows it. */
export interface InstrumentUse {
  /** The track's name: its own, or its instrument's. */
  track: string;
  /** Which track it is of the song's, from 0. */
  at: number;
  /** The instrument's name. */
  name: string;
  /** The track's colour. */
  color: string;
  /** The instrument's own colour, that of its category. */
  tint: string;
  /** The instrument's description (Markdown), if it has one. */
  desc?: string;
  /** The General MIDI program it stands for, if any. */
  gm?: GmProgram;
  /** The modules the instrument uses. */
  modules: ModuleUse[];
}

/** The instruments of a song's tracks, in track order. A group plays nothing itself, so it is left out. */
export function songInstruments(s: Song): InstrumentUse[] {
  return s.tracks.flatMap((t, at) => (t.isGroup ? [] : [{
    track: trackName(t), at, name: instrumentName(t.instrument), color: t.color, tint: instrumentColor(t.instrument),
    ...(t.instrument.desc?.trim() ? { desc: t.instrument.desc } : {}),
    ...(t.instrument.gm ? { gm: t.instrument.gm } : {}),
    modules: moduleSummary(t.instrument),
  }]));
}
