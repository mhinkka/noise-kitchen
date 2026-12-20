// How loud something is, as a level meter shows it: from a signal's peak to the height of the bar, and how the bar falls.

/** The quietest level a meter shows, in dB below full scale: the bottom of its bar. Full scale is the top. */
export const METER_FLOOR = -48;
/** How fast a bar falls once the sound is quieter, in dB a second: slow enough for a short peak to be seen. */
const FALL = 30;

/** How high a peak reaches on a meter, 0–1. peak: the signal's largest value, where 1 is full scale. */
export const meterHeight = (peak: number) =>
  (peak > 0 ? Math.min(1, Math.max(0, 1 - 20 * Math.log10(peak) / METER_FLOOR)) : 0);

/** The height to show after `seconds`: at once up to a louder peak, and falling slowly to a quieter one. */
export const meterFall = (shown: number, now: number, seconds: number) =>
  Math.max(now, shown + seconds * FALL / METER_FLOOR, 0);
