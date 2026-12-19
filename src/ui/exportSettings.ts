// The Export audio dialog's own choices, kept in this browser: how long a file to render, and whether
// to start sequencers and clocks that are switched off. (Its file format is shared with the AUDIO
// module's Rec button, in audio/recordSettings.ts.)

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
