// How the AUDIO module's Rec button records: file format, quality and naming. Kept in this browser,
// not in the instrument, since it is about the files you save rather than the sound.

/** File formats: compressed MP3, or lossless WAV at a choice of sample depths. */
export type RecFormat = 'mp3' | 'wav16' | 'wav24' | 'wav32f';

export interface RecSettings {
  format: RecFormat;
  /** MP3 bit rate in kbit/s. */
  kbps: number;
  /** Mixes left and right into one channel: half the size, no stereo. */
  mono: boolean;
  /** Waits for the first sound before recording, so the file does not start with silence. */
  waitForSound: boolean;
  /** Start of the file name, followed by the date and time. */
  prefix: string;
}

export const MP3_KBPS = [96, 128, 160, 192, 256, 320];

export const FORMATS: { id: RecFormat; label: string; about: string }[] = [
  { id: 'mp3', label: 'MP3', about: 'Compressed, small files that play everywhere. Some detail is lost, little at high bit rates.' },
  { id: 'wav16', label: 'WAV, 16-bit', about: 'Lossless, CD quality. Larger files; good for editing or archiving.' },
  { id: 'wav24', label: 'WAV, 24-bit', about: 'Lossless with more headroom for editing and mastering in a DAW.' },
  { id: 'wav32f', label: 'WAV, 32-bit float', about: 'Lossless and never clips: the exact numbers the synth computed, even above full scale.' },
];

export const DEFAULT_REC: RecSettings = { format: 'mp3', kbps: 192, mono: false, waitForSound: false, prefix: 'noise-kitchen' };

const KEY = 'modsynth.rec.v1';

/** The saved settings, with defaults for anything missing or invalid. */
export function loadRecSettings(): RecSettings {
  try {
    const s = { ...DEFAULT_REC, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as RecSettings;
    if (!FORMATS.some(f => f.id === s.format)) s.format = DEFAULT_REC.format;
    if (!MP3_KBPS.includes(s.kbps)) s.kbps = DEFAULT_REC.kbps;
    s.mono = !!s.mono;
    s.waitForSound = !!s.waitForSound;
    s.prefix = cleanPrefix(String(s.prefix ?? ''));
    return s;
  } catch {
    return { ...DEFAULT_REC };
  }
}

export function saveRecSettings(s: RecSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

/** A file-name prefix without characters file systems refuse; the default if nothing is left. */
export function cleanPrefix(p: string) {
  return p.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().slice(0, 60) || DEFAULT_REC.prefix;
}

/** The file extension for a format. */
export const extension = (f: RecFormat) => (f === 'mp3' ? 'mp3' : 'wav');

/** Approximate file size of one minute, in megabytes. */
export function mbPerMinute(s: RecSettings, sampleRate: number) {
  const ch = s.mono ? 1 : 2;
  const bytesPerSec = s.format === 'mp3' ? (s.kbps * 1000) / 8 : sampleRate * ch * (s.format === 'wav16' ? 2 : s.format === 'wav24' ? 3 : 4);
  return (bytesPerSec * 60) / 1e6;
}

/** A file name for a recording made now, such as noise-kitchen-2026-12-17-153000.mp3. */
export function recordingName(prefix: string, format: RecFormat) {
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${extension(format)}`;
}
