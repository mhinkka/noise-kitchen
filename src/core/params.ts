// Builders and formatters used by module definitions, and value conversions used by controls.
import type { ParamDef, PortDef, PortKind } from './types';

/** Frequency of C4 in hertz: the pitch at 0 V on a V/Oct input. */
export const C4 = 261.6256;

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

/** Limits v to the range a–b. */
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Note name for a number of semitones from C4, e.g. 7 → "G4". */
export function noteName(semi: number) {
  const n = Math.round(semi) + 60;
  return NOTES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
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
export const toggle = (id: string, label: string, def: 0 | 1 = 0): ParamDef => param(id, label, 0, 1, def, { step: 1 });

/** Declares a jack. Ports carry audio unless another kind is given. */
export const port = (id: string, label: string, kind: PortKind = 'audio'): PortDef => ({ id, label, kind });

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
