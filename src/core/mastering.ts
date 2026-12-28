// The mastering check of an audio export: how loud the finished sound is and how high it peaks, bringing it to a usual loudness, and what to
// tell the user about it. Runs in a worker (audio/masteringDesk.ts). See decision 146.
import { dbOf } from './levels';
import { loudnessOf } from './loudness';

/** The loudness most streaming services play music at, in LUFS. */
export const STREAMING = -14;
/** The highest a levelled file peaks, in dB: room for what MP3 and the services' own formats add. */
export const CEILING_DB = -1;
const CEILING = 10 ** (CEILING_DB / 20);

/** How loud an exported file is made. */
export type LevelId = 'mix' | 'stream' | 'soft' | 'loud';

/** The choices, with the loudness each brings a file to, in LUFS; the first leaves the sound as it is. */
export const LEVELS: readonly { id: LevelId; label: string; target?: number }[] = [
  { id: 'mix', label: 'As it is mixed' },
  { id: 'stream', label: 'Streaming (−14 LUFS)', target: STREAMING },
  { id: 'soft', label: 'Softer (−16 LUFS)', target: -16 },
  { id: 'loud', label: 'Loud (−10 LUFS)', target: -10 },
];

/** The loudness a choice asks for, or undefined for that of the mix. */
export const targetOf = (id: LevelId) => LEVELS.find(l => l.id === id)?.target;
/** A choice read back, or that of the mix. */
export const tidyLevel = (x: unknown): LevelId => LEVELS.find(l => l.id === x)?.id ?? 'mix';

/** How loud a sound is, in LUFS, and its highest peak, 1 being full scale, counting what the wave does between its samples. */
export interface SoundLevel { loudness: number; peak: number }

/** What to master: the channels, whether they are to be mixed into one, and the loudness to reach, if any. */
export interface MasterJob { channels: readonly Float32Array[]; rate: number; mono: boolean; target?: number }

/** What came of it. held: how much the highest peak was held back, in dB; channels: the new sound, if it was changed. */
export interface Mastered { before: SoundLevel; after: SoundLevel; held: number; channels?: Float32Array[] }

/** Samples on each side that a value between two samples is worked out from, and the places between them: a quarter, a half and three quarters. */
const SIDE = 6, BETWEEN = [0.25, 0.5, 0.75].map(at => {
  const taps = Array.from({ length: 2 * SIDE }, (_, i) => {
    const x = i - (SIDE - 1) - at, w = Math.cos((Math.PI * x) / (2 * SIDE)) ** 2;
    return (Math.sin(Math.PI * x) / (Math.PI * x)) * w;
  });
  const sum = taps.reduce((a, b) => a + b, 0);
  return Float64Array.from(taps, t => t / sum);
});

/** The highest the wave goes from sample i up to the next one. Places where it cannot come near `matters` are not looked into. */
function crest(x: Float32Array, i: number, matters: number): number {
  const a = Math.abs(x[i]), b = i + 1 < x.length ? Math.abs(x[i + 1]) : 0;
  let top = a > b ? a : b;
  // Between two samples a wave of music never goes to twice their height
  if (top * 2 < matters) return top;
  for (const taps of BETWEEN) {
    let v = 0;
    for (let k = 0; k < 2 * SIDE; k++) v += (x[i + k - SIDE + 1] ?? 0) * taps[k];
    if (v < 0) v = -v;
    if (v > top) top = v;
  }
  return top;
}

/** The highest peak of a sound, between its samples too. */
export function truePeakOf(channels: readonly Float32Array[]): number {
  let top = 0;
  for (const x of channels) for (let i = 0; i < x.length; i++) { const v = crest(x, i, top); if (v > top) top = v; }
  return top;
}

/** How far ahead of a peak the sound starts to go down, and how long it takes to come most of the way back, in seconds. */
const AHEAD = 0.004, BACK = 0.12;

/**
 * A sound made louder by `gain`, its peaks held under the ceiling: the level goes down smoothly before a peak and comes back after it, the same
 * in all channels, so that nothing is cut off and nothing moves sideways. held: the most it went down, in dB.
 */
export function heldUnder(channels: readonly Float32Array[], rate: number, gain: number, ceiling = CEILING): { channels: Float32Array[]; held: number } {
  const n = channels[0]?.length ?? 0, ahead = Math.max(1, Math.round(AHEAD * rate)), back = 1 - Math.exp(-1 / (BACK * rate));
  // The level each sample may have at most
  const level = new Float32Array(n).fill(1);
  for (const x of channels) for (let i = 0; i < n; i++) {
    const v = crest(x, i, ceiling / gain) * gain;
    if (v > ceiling) { const g = ceiling / v; if (g < level[i]) level[i] = g; if (i + 1 < n && g < level[i + 1]) level[i + 1] = g; }
  }
  let least = 1;
  for (let i = 0; i < n; i++) if (level[i] < least) least = level[i];
  if (least < 1) {
    // The least of what comes within reach, by a queue of places whose levels rise; then slowly back up
    const queue = new Int32Array(n);
    let first = 0, end = 0, next = 0, now = 1;
    const low = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      for (; next < n && next <= i + ahead; next++) { while (end > first && level[queue[end - 1]] >= level[next]) end--; queue[end++] = next; }
      while (queue[first] < i) first++;
      now = Math.min(level[queue[first]], now + (1 - now) * back);
      low[i] = now;
    }
    // The mean of the places just before, each of which already knows of the peak here, makes the way down smooth
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += low[i];
      if (i > ahead) sum -= low[i - ahead - 1];
      level[i] = sum / Math.min(i + 1, ahead + 1);
    }
  }
  return { channels: channels.map(x => { const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = x[i] * gain * level[i]; return y; }), held: -dbOf(least) };
}

/** Tries to reach a loudness, as holding peaks back makes a sound softer again; and how near is near enough, in dB. */
const TRIES = 4, NEAR = 0.1;

/** Measures a sound, and brings it to the loudness asked for. */
export function mastered({ channels: given, rate, mono, target }: MasterJob): Mastered {
  let channels = given;
  if (mono && given.length > 1) { const [l, r] = given, both = l.map((v, i) => (v + r[i]) / 2); channels = [both, both]; }
  const before: SoundLevel = { loudness: loudnessOf(channels, rate), peak: truePeakOf(channels) };
  if (target === undefined || before.loudness === -Infinity) return { before, after: before, held: 0 };
  let db = target - before.loudness, made = heldUnder(channels, rate, 10 ** (db / 20)), loudness = loudnessOf(made.channels, rate);
  for (let i = 1; i < TRIES && made.held > 0 && target - loudness > NEAR; i++) {
    db += target - loudness;
    made = heldUnder(channels, rate, 10 ** (db / 20));
    loudness = loudnessOf(made.channels, rate);
  }
  // The level still moves a little within a wave, so its new peak may lie a hair over
  let peak = truePeakOf(made.channels);
  if (peak > CEILING) { const g = CEILING / peak; for (const y of made.channels) for (let i = 0; i < y.length; i++) y[i] *= g; loudness += dbOf(g); peak = CEILING; }
  return { before, after: { loudness, peak }, held: made.held, channels: made.channels };
}

/** How much louder the limiter at the app's output makes all that goes through it, also what it does not hold back: browsers' compressors do that by themselves. */
export const LIMITER_LIFT = 1.2509;

/** What the limiter at the app's output does with a mix that peaks at this before it: nothing, touches its highest peaks, or presses it so that it can be heard. */
export function limiterWork(peak: number): 'idle' | 'touches' | 'presses' {
  const db = dbOf(peak);
  return db > 4 ? 'presses' : db > -2 ? 'touches' : 'idle';
}

/** Peaks held back by more than this many dB are heard. */
const PLAIN = 6;
const db = (x: number) => `${Math.abs(x).toFixed(1)} dB`;

/** A loudness in words, as "−14.0 LUFS". */
export const loudnessText = (l: number) => (l === -Infinity ? 'silent' : `${l < 0 ? '−' : ''}${Math.abs(l).toFixed(1)} LUFS`);

/** What the measuring means, in sentences for the user. mixPeak: the peak before the app's limiter. */
export function masteringAdvice({ before, after, held }: Mastered, target: number | undefined, mixPeak: number): string[] {
  if (before.loudness === -Infinity) return ['Nothing is heard in it.'];
  const says: string[] = [], off = before.loudness - STREAMING, up = after.loudness - before.loudness;
  if (target === undefined) {
    says.push(Math.abs(off) < 1 ? 'It is about as loud as streaming services play music.'
      : off < 0 ? `It is ${db(off)} quieter than streaming services play music. Choose a loudness above to make the file louder.`
        : `It is ${db(off)} louder than streaming services play music, so they turn it down.`);
    if (before.peak > 1) says.push('Its highest peaks go over full scale, where most players cut them off. Choose a loudness above, and they are held back instead.');
  } else {
    says.push(Math.abs(up) < 0.05 ? 'It already has the loudness you chose.' : `The file is ${db(up)} ${up > 0 ? 'louder' : 'softer'} than the mix.`);
    if (target - after.loudness > 0.5) says.push('It cannot be made as loud as you chose without spoiling the sound.');
    if (held > PLAIN) says.push(`Its highest peak is held back by ${db(held)}, which can take the punch out of drums. Choose a softer loudness, or turn down what peaks most in the mix.`);
    else if (held >= 0.05) says.push(`Its highest peak is held back by ${db(held)}, which is hardly heard.`);
  }
  const work = limiterWork(mixPeak);
  if (work === 'presses') says.push(`The mix is so loud that the limiter at its output presses it hard. Turn down the tracks or the master volume for a cleaner sound${target === undefined ? '' : ': the loudness you chose makes up for it'}.`);
  return says;
}
