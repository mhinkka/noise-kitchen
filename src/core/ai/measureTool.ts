// The assistant's tool that measures the song, as it cannot hear it: how loud each track and the whole are over a few bars, and how heavy the
// song is for this computer. Here are the tool, the bars chosen, and the words for what was measured; ai/songMeasurer.ts does the
// measuring. See decision 71.
import { barAt, barNumberAt, barOf, barsBetween, beatOfBar } from '../bars';
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { isOn } from '../groups';
import { dbText } from '../levels';
import { HIGH_START, LOW_END, type Tone } from '../loudness';
import { LIMITER_LIFT, limiterWork } from '../mastering';
import { isEffectTrack } from '../sends';
import { barCount, type Song, type Track } from '../song';
import { trackNotes } from '../songPlayback';
import { secondsBetween } from '../songTime';
import { Fields } from './opFields';
import { pct } from './songReader';
import { ToolInputError } from './toolInput';

/** About how many seconds are measured if no bars are named, the most bars of them, and the most seconds that may be named. */
const SECONDS = 8, MOST_BARS = 8, MOST_SECONDS = 20;

/** The tool. */
export const MEASURE_TOOL: BetaTool = {
  name: 'measure_song', eager_input_streaming: true,
  description: `Measures the song, as you cannot hear it: plays a few bars silently, faster than real time, and gives the loudness (LUFS), peak (dB) and share of lows, middle and highs of the whole and of each track as it goes into the mix (shared effects and groups have lines of their own), and how much of this computer the sound takes (freeze in edit_song makes a heavy track light). Changes nothing. Exporting the song as audio can bring the whole file to a usual loudness (−14, −16 or −10 LUFS), so do not raise the master volume only for that. It takes the bars where most happens, or those you name; a track that rests there is measured where it plays. It takes from a few seconds to a minute, so use it after setting a mix, not between small changes.`,
  input_schema: {
    type: 'object', additionalProperties: false,
    properties: {
      bar: { type: 'integer', description: 'The first bar to measure, from 1. Left out: where most happens.' },
      bars: { type: 'integer', description: `How many bars, at most ${MOST_SECONDS} seconds of them. Left out: about ${SECONDS} seconds.` },
    },
  },
};

/** A stretch of the song, in beats. */
export interface Stretch { from: number; to: number }

/** The stretch as bars, for the assistant. */
export function barsText(s: Song, { from, to }: Stretch): string {
  const first = barNumberAt(s, from), last = barNumberAt(s, to) - 1;
  return last > first ? `bars ${first} to ${last}` : `bar ${first}`;
}

/** So many whole bars where most of these tracks play, and of those, where they play most; the start of the song if none plays notes. */
export function busiest(s: Song, tracks: readonly Track[], bars: number): Stretch {
  const count = Math.max(1, barCount(s) - bars + 1), playing = new Array<number>(count).fill(0), played = new Array<number>(count).fill(0);
  for (const t of tracks) {
    const perBar = new Map<number, number>();
    for (const n of trackNotes(s, t)) { const bar = barAt(s, n.start).index; perBar.set(bar, (perBar.get(bar) ?? 0) + n.vel); }
    for (const c of t.clips) if (c.kind === 'audio') for (const { index: b } of barsBetween(s, c.start, c.start + c.length)) perBar.set(b, (perBar.get(b) ?? 0) + 1);
    if (!perBar.size) continue;
    for (let at = 0; at < count; at++) {
      let sum = 0;
      for (let b = at; b < at + bars; b++) sum += perBar.get(b) ?? 0;
      if (sum) { playing[at]++; played[at] += sum; }
    }
  }
  let best = 0;
  for (let at = 1; at < count; at++) if (playing[at] > playing[best] || (playing[at] === playing[best] && played[at] > played[best])) best = at;
  return { from: barOf(s, best).start, to: barOf(s, best + bars).start };
}

/** Whether a track starts anything in a stretch; one with nothing in its clips makes its own music, always. */
export const playsIn = (s: Song, t: Track, { from, to }: Stretch) => !t.clips.length || trackNotes(s, t, from, to).length > 0
  || t.clips.some(c => c.kind === 'audio' && c.start < to && c.start + c.length > from);

/** What to measure: the stretch for the whole song, and the one for a track, which is its own where it rests in the first. */
export interface MeasurePlan { whole: Stretch; of(t: Track): Stretch }

/** Reads the tool's input for a song. */
export function measurePlan(s: Song, input: unknown): MeasurePlan {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ToolInputError('The input must be an object.');
  const f = new Fields(input as Record<string, unknown>, 'measure_song'), last = Math.max(1, barCount(s));
  const bar = f.has('bar') ? f.whole('bar', 1, last) : undefined, named = f.has('bars') ? f.whole('bars', 1, last - (bar ?? 1) + 1) : undefined;
  f.done();
  const start = beatOfBar(s, bar ?? 1), around = secondsBetween(s, start, barAt(s, start).end);
  const bars = named ?? Math.max(1, Math.min(MOST_BARS, last - (bar ?? 1) + 1, Math.round(SECONDS / around)));
  const whole = bar === undefined ? busiest(s, s.tracks.filter(t => isOn(s, t) && !t.mute), bars) : { from: start, to: beatOfBar(s, bar + bars) };
  if (named !== undefined && secondsBetween(s, whole.from, whole.to) > MOST_SECONDS) throw new ToolInputError(`${named} bars are more than ${MOST_SECONDS} seconds of this song. Measure fewer at a time.`);
  return { whole, of: t => (bar !== undefined || isEffectTrack(t) || playsIn(s, t, whole) ? whole : busiest(s, [t], bars)) };
}

/** What is measured of a sound. loudness: in LUFS; peak: 1 is full scale. */
export interface Reading { loudness: number; peak: number; tone: Tone | null }

/** All that was measured. left: names of tracks there was no time for; heaviest: the tracks that take most, as shares of real time. */
export interface Measured {
  whole: Reading;
  /** shared: an effect track, or a group. */
  tracks: { id: string; name: string; at: Stretch; reading: Reading; shared?: 'effects' | 'group' }[];
  left: string[];
  /** As a share of real time, with every voice sounding; undefined where it could not be timed. */
  load?: number;
  /** How many frozen tracks the load leaves out. */
  frozen?: number;
  heaviest: { name: string; load: number }[];
}

/** The share of real time from which a song may crackle. */
const TOO_HEAVY = 0.7;
/** The load from which the heaviest tracks are told. */
export const HEAVY = 0.4;

const loudText = (l: number) => (l === -Infinity ? 'silent' : `${l.toFixed(1)} LUFS`);
const toneText = (t: Tone) => `low ${pct(t.low)}, middle ${pct(t.mid)}, high ${pct(t.high)}`;
const reading = (r: Reading) => ({ loudness: loudText(r.loudness), ...(r.peak ? { peak: `${dbText(r.peak)} dB` } : {}), ...(r.tone ? { tone: toneText(r.tone) } : {}) });

/** What was measured, in words and numbers for the assistant. */
export function measuredText(s: Song, plan: MeasurePlan, m: Measured): string {
  const work = limiterWork(m.whole.peak / LIMITER_LIFT), pressed = work === 'presses' ? 'The limiter presses the sound hard: lower the tracks or the master volume.'
    : work === 'touches' ? 'The limiter touches the highest peaks, which is fine.' : 'The limiter has nothing to do.';
  return JSON.stringify({
    measured: barsText(s, plan.whole),
    whole: { ...reading(m.whole), limiter: pressed },
    tracks: m.tracks.map(({ id, name, at, reading: r, shared }) => ({
      track: name, id, ...(shared ? { is: shared === 'group' ? 'a group: all its tracks together' : 'shared effects: what they add for all tracks' } : {}), ...reading(r),
      ...(r.loudness > -Infinity && m.whole.loudness > -Infinity && at.from === plan.whole.from ? { againstWhole: `${(r.loudness - m.whole.loudness).toFixed(1)} LU` } : {}),
      ...(at.from !== plan.whole.from ? { measuredAt: barsText(s, at) } : {}),
    })),
    ...(m.left.length ? { notMeasured: `There was no time for ${m.left.join(', ')}.` } : {}),
    ...(m.load !== undefined ? { computer: `The sound takes about ${pct(m.load)} of this computer with every voice sounding.${m.load > TOO_HEAVY ? ' That is so much that it may crackle: make it lighter.' : ''}${m.frozen ? ' Frozen tracks are left out, as they play as recordings once those are made.' : ''}` } : {}),
    ...(m.heaviest.length ? { heaviestTracks: m.heaviest.map(h => `${h.name} ${pct(h.load)}`) } : {}),
    howToRead: `Levels are as heard, had the limiter at the output nothing to hold back. A track counts with its own effects, before the shared ones and before its group; muted tracks are left out. Lows are below ${LOW_END} Hz, highs above ${HIGH_START} Hz. These are numbers, not hearing.`,
  });
}
