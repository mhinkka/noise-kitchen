// A sound with a click on each of its beats, to check by ear a beat that was found in it.

/** The pitch of a click, in hertz, on the first beat of a bar and on the others, as the metronome has them; how long one lasts, in seconds, and how loud it is. */
const HIGH = 1600, LOW = 1000, LENGTH = 0.05, LEVEL = 0.4;
/** How much softer the sound is, so that the clicks stand out. */
const UNDER = 0.6;

/** The clicks. at: the beats in seconds; first: which of them begins a bar of `perBar`. */
export function withClicks(b: AudioBuffer, { at, first, perBar }: { at: readonly number[]; first: number; perBar: number }): AudioBuffer {
  const out = new AudioBuffer({ length: b.length, numberOfChannels: 1, sampleRate: b.sampleRate }), y = out.getChannelData(0), n = b.numberOfChannels;
  for (let c = 0; c < n; c++) { const x = b.getChannelData(c); for (let i = 0; i < y.length; i++) y[i] += (x[i] * UNDER) / n; }
  at.forEach((t, k) => {
    const from = Math.round(t * b.sampleRate), step = (2 * Math.PI * ((k - first) % perBar === 0 ? HIGH : LOW)) / b.sampleRate, all = LENGTH * b.sampleRate;
    for (let i = 0; i < all && from + i < y.length; i++) if (from + i >= 0) y[from + i] += LEVEL * Math.sin(step * i) * (1 - i / all) ** 2;
  });
  return out;
}
