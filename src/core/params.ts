// Builders and formatters used by module definitions, and value conversions used by controls.
import type { ParamDef, PortDef, PortKind } from './types';

/** Frequency of C4 in hertz: the pitch at 0 V on a V/Oct input. */
export const C4 = 261.6256;

/** The names of the twelve notes from C up, with sharps. core/scales.ts names them as a key writes them. */
export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** Limits v to the range a–b. */
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Whole number i brought into 0 to n − 1 by going round and round, also from below 0. */
export const wrap = (i: number, n: number) => ((i % n) + n) % n;

/** Note name for a number of semitones from C4, e.g. 7 → "G4". */
export function noteName(semi: number) {
  const n = Math.round(semi) + 60;
  return NOTE_NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
}

/** Formats hertz, switching to kHz above 1000. */
export const hz = (v: number) => (v >= 1000 ? (v / 1000).toFixed(2) + ' kHz' : v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0) + ' Hz');
/** Formats seconds, as ms below one second. */
export const sec = (v: number) => (v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s');
/** Formats 0–1 as a percentage. */
export const pct = (v: number) => Math.round(v * 100) + '%';
/** Formats −1…1 as a signed percentage. */
export const bip = (v: number) => (v > 0.005 ? '+' : '') + Math.round(v * 100) + '%';

/** Declares a knob or switch. Shown as a percentage unless o.fmt says otherwise. */
export const param = (id: string, label: string, min: number, max: number, def: number, o: Partial<ParamDef> = {}): ParamDef =>
  ({ id, label, min, max, def, fmt: pct, ...o });

/** Declares an on/off switch stored as 0 or 1. */
export const toggle = (id: string, label: string, def: 0 | 1 = 0, o: Partial<ParamDef> = {}): ParamDef => param(id, label, 0, 1, def, { step: 1, fmt: v => (v >= 0.5 ? 'On' : 'Off'), ...o });

/** Declares a sequencer's own tempo and its Run switch. The song takes both over, so neither can follow a line. */
export const tempoParam = (min: number, max: number, def: number) => param('bpm', 'Tempo', min, max, def, { step: 1, noauto: true, fmt: v => v + ' bpm' });
/** See tempoParam. */
export const runParam = () => toggle('run', 'Run', 0, { noauto: true });
/** What the light of that button says, for the help of every module that has it. */
export const RUN_LIGHT = ' The light is green while it runs by Run, yellow while notes of the track, held keys or a clock patched in run it, and dim while Run is on but waits.';

/** How wide a module is whose right edge can be dragged, in HP (see ModuleDef.widthOf). */
export const widthParam = (min: number, max: number, def: number) => param('width', 'Width', min, max, def, { step: 1, norand: true, noauto: true, fmt: v => `${Math.round(v)} HP` });

/** Declares a jack. Ports carry audio unless another kind is given. */
export const port = (id: string, label: string, kind: PortKind = 'audio'): PortDef => ({ id, label, kind });

/** How deep a vibrato the modulation wheel, or a track's Modulation lane, adds to the notes a module plays, in cents. */
export const vibratoParam = (def: number) => param('vib', 'Vibrato', 0, 200, def, { step: 1, norand: true, fmt: v => (v < 0.5 ? 'off' : `${Math.round(v)} ct`) });

/** Declares an output that always carries `voices` channels, a polyphonic cable, or an input of a one-voice module that takes that many apart. */
export const polyPort = (id: string, label: string, kind: PortKind, voices: number): PortDef => ({ id, label, kind, poly: voices });

/** The four waveform outputs shared by oscillators. */
export const wavePorts = (kind: PortKind): PortDef[] =>
  [port('sin', 'Sin', kind), port('tri', 'Tri', kind), port('saw', 'Saw', kind), port('sqr', 'Sqr', kind)];

/** Converts a parameter value to knob travel, 0–1. */
export const toNorm = (p: ParamDef, v: number) =>
  p.exp ? Math.log(v / p.min) / Math.log(p.max / p.min) : (v - p.min) / (p.max - p.min);

/** Converts knob travel (0–1) to a parameter value, snapped to its step. */
export function fromNorm(p: ParamDef, n: number) {
  n = clamp(n, 0, 1);
  let v = p.exp ? p.min * (p.max / p.min) ** n : p.min + n * (p.max - p.min);
  if (p.step) v = Math.round(v / p.step) * p.step;
  return +v.toPrecision(6);
}

/** Scale of the units knobs display, so a value typed in one unit can match one shown in another (ms and s, Hz and kHz). */
const UNITS: Record<string, number> = { khz: 1000, hz: 1, ms: 0.001, s: 1, sec: 1, mhz: 1e6 };

/** The number in a displayed or typed value and its unit, e.g. "1.2 kHz" → 1.2, "khz". Null if there is no number. */
function readNumber(text: string): { n: number; unit: string } | null {
  const m = /([+-−]?\d*[.,]?\d+(?:e[+-]?\d+)?)\s*([a-zA-Zµ%]*)/.exec(text.replace(/\s+/g, ' '));
  if (!m) return null;
  const n = parseFloat(m[1].replace('−', '-').replace(',', '.'));
  return Number.isFinite(n) ? { n, unit: m[2].toLowerCase() } : null;
}

/** A displayed value as one number in base units (seconds, hertz), or null. */
function magnitude(text: string, fallbackUnit = '') {
  const r = readNumber(text);
  if (!r) return null;
  const unit = r.unit || fallbackUnit;
  return r.n * (UNITS[unit] ?? 1);
}

/** Text compared loosely: case, spaces and the sharp sign written as # do not matter. */
const loose = (s: string) => s.toLowerCase().replace(/\s+/g, '').replace(/#/g, '♯');

/**
 * The parameter value that a typed text asks for, read in the units the knob displays: "440", "440 Hz"
 * or "0.44 kHz" on a frequency knob, "250" on a knob showing milliseconds, "+30" on a ±% knob, a note
 * name such as "G4", or the name of a setting. A number without a unit is taken in the unit shown now.
 * Out-of-range numbers go to the nearest end. Returns null for text that matches nothing.
 */
export function parseValue(p: ParamDef, text: string, current: number): number | null {
  const fmt = p.fmt ?? ((v: number) => v.toFixed(2));
  const t = text.trim();
  if (!t) return null;
  // Every distinct setting for stepped knobs, or a fine sweep of the knob's travel
  const count = p.step ? Math.round((p.max - p.min) / p.step) : 0;
  const norms = count > 0 && count <= 4000 ? Array.from({ length: count + 1 }, (_, i) => i / count) : Array.from({ length: 2001 }, (_, i) => i / 2000);
  const vals = norms.map(n => fromNorm(p, n));
  // A name shown on the knob, such as a waveform or note
  const exact = vals.find(v => loose(fmt(v)) === loose(t));
  if (exact !== undefined) return exact;
  const shownUnit = readNumber(fmt(current))?.unit ?? '';
  const typed = readNumber(t);
  if (!typed) return null;
  const mags = vals.map(v => magnitude(fmt(v), shownUnit));
  if (mags.some(m => m === null)) return null;
  const ms = mags as number[];
  const lowest = Math.min(...ms), highest = Math.max(...ms);
  // A number without a unit is in the unit shown now ("250" on a knob showing ms), unless only the base
  // unit puts it in range ("440" on a knob showing kHz means 440 Hz)
  let target = typed.n * (UNITS[typed.unit || shownUnit] ?? 1);
  if (!typed.unit && (target < lowest || target > highest) && typed.n >= lowest && typed.n <= highest) target = typed.n;
  // Closest sampled setting, then refined between its neighbours where the display changes steadily
  let best = 0;
  for (let i = 1; i < ms.length; i++) if (Math.abs(ms[i] - target) < Math.abs(ms[best] - target)) best = i;
  if (count > 0 && count <= 4000) return vals[best];
  // Between the sampled settings around the best one, find where the display reaches the target and
  // where it passes it, and land in the middle: the display then shows the typed value, not a rounded neighbour
  const a0 = Math.max(0, best - 1), b0 = Math.min(ms.length - 1, best + 1);
  if (ms[a0] === ms[b0]) return vals[best];
  const up = ms[b0] > ms[a0];
  const shown = (n: number) => magnitude(fmt(fromNorm(p, n)), shownUnit) ?? target;
  /** The knob travel where the display first goes past target (strict) or reaches it. */
  const edge = (strict: boolean) => {
    let lo = norms[a0], hi = norms[b0];
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2, m = shown(mid);
      const before = up ? (strict ? m <= target : m < target) : (strict ? m >= target : m > target);
      if (before) lo = mid; else hi = mid;
    }
    return hi;
  };
  return fromNorm(p, (edge(false) + edge(true)) / 2);
}

/** Whether a parameter is an on/off switch. */
export const isToggle = (p: ParamDef) => p.step === 1 && p.min === 0 && p.max === 1;
