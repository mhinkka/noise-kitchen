// How loud something is: a gain in decibels, a signal's peak as the height of a meter's bar, and how the bar falls.

/** A gain, or a peak, in dB: 0 for 1, −∞ for none. */
/** The loudest an audio clip plays, as a gain. */
export const MAX_CLIP_GAIN = 4;

export const dbOf = (gain: number) => (gain > 0 ? 20 * Math.log10(gain) : -Infinity);

/** Quieter than this is written as silence, in dB: the quietest that 16-bit sound can hold. */
const SILENT = -96;

/** A gain, or a peak, in dB with a proper sign, as "+6.0", "0.0" or "−3.1", and "−∞" for silence. The unit is for the caller to add. */
export function dbText(gain: number, digits = 1): string {
  const db = dbOf(gain);
  if (db < SILENT) return '−∞';
  const text = Math.abs(db).toFixed(digits);
  return Number(text) === 0 ? text : `${db > 0 ? '+' : '−'}${text}`;
}

/** The dB a fader's scale names, loudest first; −∞ is its low end. */
const FADER_DBS = [6, 3, 0, -6, -12, -Infinity];

/** The marks beside a fader that goes evenly from silence up to a gain of `max`: their gain, and how high they stand, 0–1. */
export const faderMarks = (max: number): { gain: number; at: number }[] =>
  FADER_DBS.map(db => 10 ** (db / 20)).filter(gain => gain <= max).map(gain => ({ gain, at: gain / max }));

/** The quietest level a meter shows, in dB below full scale: the bottom of its bar. Full scale is the top. */
export const METER_FLOOR = -48;
/** How fast a bar falls once the sound is quieter, in dB a second: slow enough for a short peak to be seen. */
const FALL = 30;

/** How high a peak reaches on a meter, 0–1. peak: the signal's largest value, where 1 is full scale. */
export const meterHeight = (peak: number) =>
  (peak > 0 ? Math.min(1, Math.max(0, 1 - dbOf(peak) / METER_FLOOR)) : 0);

/** The height to show after `seconds`: at once up to a louder peak, and falling slowly to a quieter one. */
export const meterFall = (shown: number, now: number, seconds: number) =>
  Math.max(now, shown + seconds * FALL / METER_FLOOR, 0);
