// The assistant's tool that analyses sounds, as it cannot hear them: samples, or a few bars of a track against another or the rest of the mix. Here are
// the tool, the check of its input, and the words for what was measured (core/analysis/soundFacts.ts); ai/soundAnalyst.ts does the work.
// Numbers and words rather than a picture: they are more exact and stay in the conversation. See decision 92.
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { Melody } from '../analysis/melody';
import { FLOOR_DB, hzText } from '../analysis/scale';
import { OCTAVES, type SoundFacts } from '../analysis/soundFacts';
import { pitchWords, timeText } from '../analysis/words';
import { dbText } from '../levels';
import { guessBeats } from '../loopTempo';
import { trackName, type Song } from '../song';
import { flatten } from '../subpatch';
import type { SongPiece } from '../analysis/songParts';
import type { Loop } from '../wavFile';
import { barsText, measurePlan, type Stretch } from './measureTool';
import { melodyFacts } from './melodyOps';
import { Fields } from './opFields';
import { ToolInputError, trackIn } from './toolInput';

/** The most samples in one call. */
export const MOST_SAMPLES = 8;

/** The tool. */
export const ANALYSIS_TOOL: BetaTool = {
  name: 'analyze_sound', eager_input_streaming: true,
  description: `Analyses sound, as you cannot hear it. Changes nothing. Give either
- samples: up to ${MOST_SAMPLES} samples by id or name (list_saved and read_instrument name them). For each: length, loudness, clipping, silence at its ends, its note and how sure that is, the level in each of ten octaves, the strongest partials, how noisy it is, attack and decay, when things start in it, and its course in time. If one voice hums, sings, whistles or plays a melody in it, also that melody: its notes, a guess at its tempo and its likely keys; then addMelody of edit_song writes it. Also whether its waves can become a wavetable for WAVE.
- or track, and perhaps against: a track of the song over a few bars, in which octaves it is loud, and where another track or the rest of the mix covers it. For loudness and balance alone use measure_song.
These are numbers, not hearing: say what they suggest (“probably a snare”) as a guess, and what was measured as measured.`,
  input_schema: {
    type: 'object', additionalProperties: false,
    properties: {
      samples: { type: 'array', items: { type: 'string' }, description: `Samples by id or name, at most ${MOST_SAMPLES}.` },
      track: { type: 'string', description: 'A track (id or name), or "mix" for the whole song.' },
      against: { type: 'string', description: 'With a track: another track to compare it with, or "rest" for the rest of the mix. Left out: the rest.' },
      bar: { type: 'integer', description: 'With a track: the first bar, from 1. Left out: where most happens.' },
      bars: { type: 'integer', description: 'With a track: how many bars, at most 20 seconds of them.' },
    },
  },
};

/** What is asked: samples as they were named, or pieces of the song over some bars. */
export type AnalysisAsked =
  | { samples: string[] }
  | { piece: SongPiece; name: string; over?: { piece: SongPiece; name: string }; at: Stretch };

/** Reads the tool's input. */
export function analysisAsked(s: Song, input: unknown): AnalysisAsked {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ToolInputError('The input must be an object.');
  const f = new Fields(input as Record<string, unknown>, 'analyze_sound');
  if (f.has('samples')) {
    const samples = f.strings('samples');
    f.done();
    if (!samples.length || samples.length > MOST_SAMPLES) throw new ToolInputError(`“samples” must name 1 to ${MOST_SAMPLES} samples.`);
    return { samples };
  }
  if (!f.has('track')) throw new ToolInputError('analyze_sound needs samples, or a track.');
  const key = f.str('track'), other = f.optStr('against'), plan = measurePlan(s, { bar: f.raw('bar'), bars: f.raw('bars') });
  f.done();
  const mix = key.trim().toLowerCase() === 'mix' && !s.tracks.some(t => trackName(t).toLowerCase() === 'mix');
  if (mix) {
    if (other !== undefined) throw new ToolInputError('The whole mix cannot be compared with a part of itself: name a track.');
    return { piece: 'mix', name: 'the whole mix', at: plan.whole };
  }
  const t = trackIn(s, key), at = plan.of(t);
  if (other === undefined || other.trim().toLowerCase() === 'rest') {
    return { piece: { track: t.id }, name: trackName(t), at, ...(s.tracks.length > 1 ? { over: { piece: { without: t.id }, name: 'the rest of the mix' } } : {}) };
  }
  const o = trackIn(s, other);
  if (o.id === t.id) throw new ToolInputError('“against” must be another track.');
  return { piece: { track: t.id }, name: trackName(t), over: { piece: { track: o.id }, name: trackName(o) }, at };
}

/** The first loop that a MULTI of the song plays a sample with, in samples of its file. */
export function loopOf(s: Song, sample: string): Loop | undefined {
  for (const t of s.tracks) for (const m of flatten(t.instrument).modules) for (const z of m.multi?.zones ?? []) if (z.sample === sample && z.loop) return z.loop;
  return undefined;
}

/** A sample analysed. rate: the sample rate of its file, if known; jump: how far its wave jumps where its loop goes round; melody: null if none could be followed, undefined where it was not looked for; waves: whether WAVE can play it as a wavetable. */
export interface AnalysedSampleFacts { id: string; name: string; rate?: number; facts: SoundFacts; jump?: number; melody?: Melody | null; waves?: boolean }

const db = (v: number) => (v <= FLOOR_DB + 20 ? '-' : `${Math.round(v)}`);
const row = (levels: readonly number[]) => levels.map(db).join(' ');
/** The octaves as they are told. */
const octaveText = (i: number) => `${hzText(OCTAVES[i])} to ${hzText(OCTAVES[i] * 2)}`;
/** How even a spectrum is, in words. The numbers: a saw is under 0.05, white noise about 0.6 to 0.9. */
const characterText = (n: number) => (n < 0.12 ? 'made of tones' : n < 0.35 ? 'tones and noise' : 'mostly noise');
const HOW_TO_READ = `Levels in dB, 0 is as loud as can be, - is nothing. The ten octaves start at ${OCTAVES.map(hzText).join(', ')}. These are numbers, not hearing.`;

/** Attacks told by their times before the rest are only counted, and the fewest for which a tempo is guessed. */
const ATTACKS = 12, RHYTHM = 4;

/** What was measured of one sample, as an object of short texts: about 1,500 characters. */
function sampleObject(s: Song, { id, name, rate, facts: f, jump, melody, waves }: AnalysedSampleFacts) {
  if (!f.peak) return { sample: name, id, length: timeText(f.secs), level: 'silent' };
  const beats = f.hits.length >= RHYTHM && f.secs > 0.8 ? guessBeats(f.secs, s.bpm, s.beatsPerBar, name) : undefined;
  return {
    sample: name, id,
    length: `${timeText(f.secs)}, ${f.channels > 1 ? `stereo${f.alike === undefined ? '' : f.alike > 0.99 ? ' (both sides the same)' : `, sides alike ${f.alike.toFixed(2)}`}` : 'mono'}${rate ? `, a file at ${rate} Hz, which can hold nothing above ${hzText(rate / 2)}` : ''}`,
    level: `${f.loudness.toFixed(1)} LUFS, peak ${dbText(f.peak)} dB${f.clipped ? `, cut off flat in ${f.clipped} place${f.clipped === 1 ? '' : 's'}` : ''}`,
    silence: `${timeText(f.before)} before, ${timeText(f.after)} after`,
    ...(melody ? { melody: melodyFacts(melody) } : {}),
    [melody ? 'oneNote' : 'note']: melody ? 'none: it is a melody' : `${pitchWords(f.pitch)}${f.pitch ? (f.pitch.sure ? ' (sure)' : ' (not sure)') : ''}`,
    ...(melody === null ? { melody: 'none that could be followed: it works for one voice at a time, without much noise' } : {}),
    ...(waves ? { wavetable: 'setWavetable of edit_instrument can make one of it' } : {}),
    octaves: row(f.octaves),
    ...(f.centre ? { centre: hzText(f.centre) } : {}),
    character: `${characterText(f.noise)} (${f.noise.toFixed(2)})`,
    ...(f.partials.length ? { partials: f.partials.map(p => `${hzText(p.hz)} ${Math.round(p.db)}`).join(', ') } : {}),
    time: `attack ${timeText(f.attack)}, ${f.decay === undefined ? 'never 20 dB quieter than its loudest' : `20 dB quieter ${timeText(f.decay)} after its loudest`}`,
    ...(f.hits.length > 1 ? { startsAt: `${f.hits.slice(0, ATTACKS).map(h => h.at.toFixed(2)).join(', ')} s${f.hits.length > ATTACKS ? ` and ${f.hits.length - ATTACKS} more` : ''}` } : {}),
    ...(beats ? { ifItIsALoop: `${+beats.beats.toFixed(2)} beats at ${beats.bpm.toFixed(1)} bpm (a guess)` } : {}),
    course: f.course.map(m => `${m.at.toFixed(2)} s: ${row(m.octaves)}`),
    ...(jump === undefined ? {} : { loop: `its wave jumps by ${Math.round(jump * 100)}% of its peak where the loop goes round${jump > 0.1 ? ', which may click' : ''}` }),
  };
}

/** What was measured of samples, for the assistant. missing: those not in this browser. */
export const samplesText = (s: Song, found: readonly AnalysedSampleFacts[], missing: readonly string[]) => JSON.stringify({
  samples: found.map(x => sampleObject(s, x)),
  ...(missing.length ? { notInThisBrowser: missing } : {}),
  howToRead: HOW_TO_READ,
});

/** An octave belongs to a sound if it is at most this far below its loudest, and is covered if the other is at least about as loud there, in dB. */
const MATTERS = 12, NEAR = 3;

/** Where one sound is covered by another: the octaves that matter to it in which the other is as loud, with how much louder that is. */
export const coveredIn = (of: readonly number[], by: readonly number[]): { octave: number; louder: number }[] => {
  const top = Math.max(...of);
  return of.flatMap((v, octave) => (v > FLOOR_DB && v >= top - MATTERS && by[octave] >= v - NEAR ? [{ octave, louder: by[octave] - v }] : []));
};

/** What was measured of a piece of the song, and of another over the same bars. */
export function pieceText(s: Song, asked: Extract<AnalysisAsked, { piece: SongPiece }>, of: SoundFacts, over?: SoundFacts): string {
  const one = (name: string, f: SoundFacts) => ({ sound: name, level: f.peak ? `${f.loudness.toFixed(1)} LUFS, peak ${dbText(f.peak)} dB` : 'silent', octaves: row(f.octaves), ...(f.centre ? { centre: hzText(f.centre) } : {}) });
  const covered = over && of.peak ? coveredIn(of.octaves, over.octaves) : [];
  return JSON.stringify({
    analysed: barsText(s, asked.at), ...one(asked.name, of),
    ...(over && asked.over ? {
      against: one(asked.over.name, over),
      covered: covered.length ? covered.map(c => `${octaveText(c.octave)}: ${asked.over!.name} is ${Math.abs(c.louder) < 1 ? 'as loud' : `${Math.abs(Math.round(c.louder))} dB ${c.louder > 0 ? 'louder' : 'quieter'}`}`) : `Nowhere: where ${asked.name} is loud, ${asked.over.name} is quieter.`,
    } : {}),
    howToRead: `${HOW_TO_READ} Averages over the bars: sounds that take turns do not cover each other, however loud.`,
  });
}

/** One line on a sample, for a question that tells of many. */
export function sampleLine({ name, facts: f }: AnalysedSampleFacts): string {
  if (!f.peak) return `“${name}”: silent`;
  const top = f.octaves.indexOf(Math.max(...f.octaves)), words = pitchWords(f.pitch);
  return `“${name}”: ${timeText(f.secs)}, ${f.pitch?.sure ? words : words[0].toLowerCase() + words.slice(1)}, ${characterText(f.noise)}, strongest ${octaveText(top)}, centre ${hzText(f.centre ?? 0)}, attack ${timeText(f.attack)}${f.decay === undefined ? '' : `, falls 20 dB in ${timeText(f.decay)}`}`;
}
