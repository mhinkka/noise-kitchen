// The sounds of a recording that stand alone: for each drum, and for some notes of its bass or lead, the moments at which it is heard with the least of
// everything else, cut out so that a MULTI can play them. Nothing is separated: what else sounds at that moment stays in it, so each says how clear it is. See decision 165.
import { filtered, pass } from '../filters';
import { peakOf } from '../loudness';
import type { Loop } from '../wavFile';
import { nearestSize, Spectrum } from './fft';
import type { HeardNote } from './partsHeard';
import { pitchOf } from './pitch';
import { hzOf } from './scale';
import { oneChannel } from './spectrogram';
import { steadyLoop } from './steadyLoop';

/** A moment cut out. at: when it is, in seconds; clear: how far above everything else it is, in dB, about; vel: how hard it was struck; peak: how loud it is as recorded; channels: its sound, as loud as can be; note: the pitch it has, if any. */
export interface AloneMoment { at: number; clear: number; vel: number; peak: number; channels: Float32Array[]; note?: number; loop?: Loop }
/** One sound with its moments, the clearest first. pitch: the note of the part that it is for. */
export interface AloneSound { pitch: number; moments: AloneMoment[] }

/** From how many dB on a moment counts as standing alone: a drum, and a note. */
export const CLEAR_DRUM = 14, CLEAR_NOTE = 12;
/** How many moments of a sound are given to choose from, how far apart they are at least, in seconds, and how many notes of a line. */
const MOMENTS = 3, APART = 0.3, MOST_NOTES = 6;
/** How long before its stroke a sound is cut, and over how long it fades in and out, in seconds. */
const EARLY = 0.004, FADE_IN = 0.002, FADE_OUT = 0.02;
/** How long one look is for drums, in seconds. */
const LOOK = 0.023;
/** How many times the energy under a drum may grow before something else must have been struck. */
const JUMP = 2;

/**
 * How a drum is cut out. least, most: how long it is, in seconds; above: what is below this many Hz is taken out, as none of it is the drum's; over: by when it has rung out in
 * the range `others`, in Hz, so that what is there then is something else. An open hi-hat rings too long for that.
 * under: a range where the drum has little itself, so that a jump there tells of something else struck with it.
 */
interface DrumCut { least: number; most: number; above?: number; over?: number; under?: readonly [number, number]; others: readonly [number, number] }
/** Where hi-hats have little. */
const UNDER = [60, 1500] as const;
const DRUMS: Readonly<Record<number, DrumCut>> = {
  36: { least: 0.1, most: 0.45, over: 0.15, others: [160, 8000] },
  38: { least: 0.1, most: 0.45, above: 110, over: 0.22, others: [110, 2000] },
  42: { least: 0.04, most: 0.14, above: 3500, over: 0.1, under: UNDER, others: [3500, 16000] },
  46: { least: 0.12, most: 0.6, above: 3500, under: UNDER, others: [3500, 16000] },
};

/** The energy of a sound between two frequencies, at a time. */
class Ranges {
  private readonly spectrum: Spectrum;
  private readonly found: Float32Array;
  constructor(private readonly x: Float32Array, private readonly rate: number, secs: number) {
    this.spectrum = new Spectrum(nearestSize(secs * rate));
    this.found = new Float32Array(this.spectrum.bins);
  }
  /** How long a look is, in seconds. */
  get secs() { return this.spectrum.size / this.rate; }
  /** The energies from a time on. */
  all(at: number) { return this.spectrum.energies(this.x, Math.round(at * this.rate), this.found); }
  /** Their sum in a range. */
  sum(at: number, [low, high]: readonly [number, number]): number {
    const e = this.all(at), step = this.rate / this.spectrum.size;
    let v = 0;
    for (let k = Math.max(1, Math.round(low / step)); k <= Math.min(e.length - 1, high / step); k++) v += e[k];
    return v;
  }
}

const db = (share: number) => 10 * Math.log10(share + 1e-12);

/** Below what a drum has nothing of its own, in Hz, by its note; undefined for one that is kept whole. */
export const drumAbove = (pitch: number): number | undefined => DRUMS[pitch]?.above;

/** Cuts a stretch out, as loud as can be and with its ends faded. above: what is below this many Hz is taken out. */
export function cutOut(channels: readonly Float32Array[], rate: number, at: number, secs: number, above?: number): Pick<AloneMoment, 'channels' | 'peak'> {
  const from = Math.max(0, Math.round((at - EARLY) * rate)), to = Math.min(channels[0].length, Math.round((at + secs) * rate)), lead = Math.min(from, Math.round(0.05 * rate));
  const out = channels.map(c => {
    let x = c.slice(from - lead, to);
    // Twice, so that little is left of what is below
    if (above) x = filtered(filtered(x, pass(rate, above, true)), pass(rate, above, true));
    return x.slice(lead);
  });
  const peak = peakOf(out) || 1, up = Math.round(FADE_IN * rate), down = Math.round(FADE_OUT * rate), n = to - from;
  for (const c of out) for (let i = 0; i < n; i++) c[i] *= (0.98 / peak) * Math.min(1, (i + 1) / up, (n - i) / down);
  return { channels: out, peak };
}

/** The clearest of some places, none near another. */
function clearest<P extends { at: number; clear: number }>(all: readonly P[]): P[] {
  const out: P[] = [];
  for (const p of [...all].sort((a, b) => b.clear - a.clear)) { if (out.length === MOMENTS) break; if (out.every(o => Math.abs(o.at - p.at) >= APART)) out.push(p); }
  return out;
}

/** Struck together, in seconds. */
const SAME = 0.04;

/** The drums of a recording, each at its clearest moments. notes: those written for the drums. */
export function drumsAlone(channels: readonly Float32Array[], rate: number, notes: readonly HeardNote[]): AloneSound[] {
  const looks = new Ranges(oneChannel(channels), rate, LOOK), secs = channels[0].length / rate;
  return [...new Set(notes.map(n => n.pitch))].filter(p => p in DRUMS).sort((a, b) => a - b).flatMap(pitch => {
    const { least, most, above, over, under, others } = DRUMS[pitch], keep: readonly [number, number] = [above ?? 20, 16000];
    const places = notes.filter(n => n.pitch === pitch).flatMap(n => {
      const next = notes.reduce((t, o) => (o.at > n.at + SAME && o.at < t ? o.at : t), secs), long = Math.min(most, next - n.at - 0.012);
      if (long < least) return [];
      const on = Math.max(...[0, 0.01, 0.02].map(d => looks.sum(n.at - 0.002 + d, keep))), before = looks.sum(n.at - 0.006 - looks.secs, keep);
      // With the next stroke too near to hear whether it has rung out, that counts from where it is cut
      const after = over === undefined ? 0 : looks.sum(n.at + Math.min(over, long - looks.secs), others), struck = !!under && looks.sum(n.at + 0.01, under) > JUMP * looks.sum(n.at - 0.006 - looks.secs, under) + on, together = struck || notes.some(o => o !== n && Math.abs(o.at - n.at) <= SAME);
      return [{ at: n.at, vel: n.vel, long, clear: db(on / (before + after + 1e-12)) - (together ? CLEAR_DRUM : 0) }];
    });
    const moments = clearest(places).map(({ long, ...p }): AloneMoment => ({ ...p, ...cutOut(channels, rate, p.at, long, above) }));
    return moments.length ? [{ pitch, moments }] : [];
  });
}

/** The shortest and the longest a note is cut, how long its attack is, and how long one look at it is, in seconds. */
const LEAST_NOTE = 0.16, MOST_NOTE = 2, ATTACK = 0.05, LOOK_NOTE = 0.186;
/** Up to where a note is looked at, in Hz; how far from its harmonics what sounds counts as something else, in Hz and in semitones; and from which harmonic on there is hardly anything of a bass. */
const TOP = 5000, NEAR_HZ = 13, NEAR_NOTE = 0.35, HIGH = 6;
/** How near a chosen note another may be, in semitones, and how much less clear than the best one, in dB. */
const STEP = 2, WORSE = 10;

/**
 * Some notes of a line, each at its clearest moments, from low to high. strokes: when drums are struck. What lies between the harmonics of a note is not its own. Notes of a chord may lie on
 * them, but then the harmonics above are stronger than where the line is alone.
 */
export function notesAlone(channels: readonly Float32Array[], rate: number, notes: readonly HeardNote[], strokes: readonly number[]): AloneSound[] {
  const x = oneChannel(channels), looks = new Ranges(x, rate, LOOK_NOTE), step = 1 / looks.secs;
  const places = notes.flatMap(n => {
    const next = strokes.reduce((t, s) => (s > n.at + SAME && s < t ? s : t), Infinity), long = Math.min(MOST_NOTE, n.secs, next - n.at - 0.012);
    if (long < LEAST_NOTE) return [];
    const hz = hzOf(n.pitch), near = Math.max(NEAR_HZ, hz * (2 ** (NEAR_NOTE / 12) - 1)), e = looks.all(n.at + Math.min(ATTACK, Math.max(0, long - looks.secs)));
    let own = 0, high = 0, other = 0;
    for (let k = Math.ceil(30 / step); k <= Math.min(e.length - 1, TOP / step); k++) {
      const h = Math.max(1, Math.round((k * step) / hz));
      if (Math.abs(k * step - h * hz) > near) other += e[k]; else if (h < HIGH) own += e[k]; else high += e[k];
    }
    return [{ n, long, at: n.at, own, other, high: high / (own + 1e-12), struck: strokes.some(s => Math.abs(s - n.at) <= SAME) }];
  });
  if (!places.length) return [];
  const usualHigh = places.map(p => p.high).sort((a, b) => a - b)[Math.floor(places.length * 0.1)];
  const rated = places.map(p => ({ ...p, clear: db(p.own / (p.other + p.own * Math.max(0, p.high - usualHigh * 1.5) + 1e-12)) - (p.struck ? 3 : 0) }));
  const byPitch = [...new Set(notes.map(n => n.pitch))].flatMap(pitch => { const own = clearest(rated.filter(p => p.n.pitch === pitch)); return own.length ? [{ pitch, own }] : []; }).sort((a, b) => b.own[0].clear - a.own[0].clear);
  const chosen: typeof byPitch = [];
  for (const p of byPitch) if (chosen.length < MOST_NOTES && p.own[0].clear >= byPitch[0].own[0].clear - WORSE && chosen.every(c => Math.abs(c.pitch - p.pitch) >= STEP)) chosen.push(p);
  return chosen.sort((a, b) => a.pitch - b.pitch).map(({ pitch, own }) => ({
    pitch, moments: own.map(({ at, long, clear, n }): AloneMoment => {
      const plain = cutOut(channels, rate, at, long), one = oneChannel(plain.channels), found = pitchOf(one, rate, Math.round(ATTACK * rate)), note = found && Math.abs(found.note - pitch) < 0.8 ? found.note : pitch;
      // The loop is sought before the end, which fades out
      const end = one.length - Math.round(FADE_OUT * rate), looped = steadyLoop(one.subarray(0, end), plain.channels, rate, note);
      return { at, clear, vel: n.vel, peak: plain.peak, note, channels: plain.channels, ...looped };
    }),
  }));
}

/** Cutting them out as a job for a worker. drums, lines: the notes written for the drums, and for each other part. */
export interface AloneJob { alone: true; channels: readonly Float32Array[]; rate: number; drums: readonly HeardNote[]; lines: readonly (readonly HeardNote[])[] }
export interface AloneFound { sounds: { drums: AloneSound[]; lines: AloneSound[][] } }
/** Does that job. */
export const aloneFound = ({ channels, rate, drums, lines }: AloneJob): AloneFound => { const strokes = drums.map(d => d.at); return { sounds: { drums: drumsAlone(channels, rate, drums), lines: lines.map(l => (l.length ? notesAlone(channels, rate, l, strokes) : [])) } }; };
