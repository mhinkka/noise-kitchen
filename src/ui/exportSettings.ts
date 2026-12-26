// The Export audio dialog's own choices, kept in this browser: how long a file to render, and whether
// to start sequencers and clocks that are switched off. (Its file format is shared with the AUDIO
// module's Rec button, in audio/recordSettings.ts.)

import type { SongPart } from '../core/songShare';
import { tidyLevel, type LevelId } from '../core/mastering';

/** Longest export, in seconds. */
export const MAX_SECONDS = 600;

export interface ExportSettings {
  /** Length of the file, in seconds (1 to MAX_SECONDS). */
  seconds: number;
  /** Whether to start sequencers and clocks whose Run switch is off, in the file only. */
  startStopped: boolean;
}

const KEY = 'modsynth.export.v1';
const DEFAULTS: ExportSettings = { seconds: 30, startStopped: true };

/** The saved choices, with defaults for anything missing or invalid. */
export function loadExportSettings(): ExportSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
    const n = Math.round(Number(raw.seconds));
    return {
      seconds: Number.isFinite(n) && n >= 1 ? Math.min(MAX_SECONDS, n) : DEFAULTS.seconds,
      startStopped: typeof raw.startStopped === 'boolean' ? raw.startStopped : DEFAULTS.startStopped,
    };
  } catch { return { ...DEFAULTS }; }
}

/** Keeps the choices in this browser. */
export function saveExportSettings(s: ExportSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

// ---- For both -------------------------------------------------------------------------------------

const LEVEL_KEY = 'modsynth.exportLevel.v1';

/** How loud exported files are made, as chosen last. */
export function loadLevel(): LevelId {
  try { return tidyLevel(localStorage.getItem(LEVEL_KEY)); } catch { return 'mix'; }
}

/** Keeps that choice in this browser. */
export function saveLevel(l: LevelId) {
  try { localStorage.setItem(LEVEL_KEY, l); } catch { /* storage unavailable */ }
}

// ---- For songs ------------------------------------------------------------------------------------

/** Most bars, and the longest ring-out in seconds, of an exported song. */
export const MAX_BARS = 999, MAX_TAIL = 60;

/** The choices of the dialog that exports a song. */
export interface SongExportSettings {
  part: SongPart;
  /** How many bars, when part is 'bars'. 0 while the field is empty. */
  bars: number;
  /** How long the file goes on after the last note, in seconds. */
  tail: number;
  /** A file for each track, rather than one of them all. */
  stems: boolean;
}

const SONG_KEY = 'modsynth.songExport.v1';
const SONG_DEFAULTS: SongExportSettings = { part: 'song', bars: 8, tail: 2, stems: false };
const PARTS: readonly unknown[] = ['song', 'loop', 'bars'] satisfies SongPart[];

/** The saved choices, with defaults for anything missing or invalid. */
export function loadSongExport(): SongExportSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SONG_KEY) ?? '{}') ?? {};
    const within = (x: unknown, a: number, b: number, def: number) => (typeof x === 'number' && x >= a && x <= b ? x : def);
    return {
      part: PARTS.includes(raw.part) ? raw.part : SONG_DEFAULTS.part,
      bars: Math.round(within(raw.bars, 1, MAX_BARS, SONG_DEFAULTS.bars)),
      tail: within(raw.tail, 0, MAX_TAIL, SONG_DEFAULTS.tail),
      stems: raw.stems === true,
    };
  } catch { return { ...SONG_DEFAULTS }; }
}

/** Keeps the choices in this browser. */
export function saveSongExport(s: SongExportSettings) {
  try { localStorage.setItem(SONG_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
