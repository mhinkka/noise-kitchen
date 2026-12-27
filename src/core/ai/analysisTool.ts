// The assistant's tool that analyses sounds, as it cannot hear them: samples, a few bars of a track against another or the rest of the mix, or one
// test note on the instrument of a track. Here are
// the tool, the check of its input, and the words for what was measured (core/analysis/soundFacts.ts); ai/soundAnalyst.ts does the work.
// Numbers and words rather than a picture: they are more exact and stay in the conversation. See decisions 92 and 151.
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { Likeness } from '../analysis/likeness';
import type { Melody } from '../analysis/melody';
import type { DrumHit } from '../analysis/drumsHeard';
import type { MusicHeard } from '../analysis/musicHeard';
import type { Pitch } from '../analysis/pitch';
import { FLOOR_DB, hzText } from '../analysis/scale';
import { OCTAVES, type SoundFacts } from '../analysis/soundFacts';
import { pitchWords, timeText } from '../analysis/words';
import { withoutLines } from '../automation';
import { dbText } from '../levels';
import { guessBeats } from '../loopTempo';
import { noteName } from '../params';
import { letGo } from '../silence';
import { makeClip, songFromPatch, trackName, type Song, type Track } from '../song';
import { noteRoute } from '../songPlayback';
import { heardTracks } from '../songShare';
import { flatten } from '../subpatch';
import type { SongPiece } from '../analysis/songParts';
import type { Loop } from '../wavFile';
import { barsText, measurePlan, type Stretch } from './measureTool';
import { melodyFacts } from './melodyOps';
import { musicFacts, partFacts } from './heardOps';
import { sampleInSong } from './playedAt';
import { Fields } from './opFields';
import { pitchOf as pitchGiven } from './operations';
import { ToolInputError, trackIn } from './toolInput';

/** The most samples in one call. */
export const MOST_SAMPLES = 8;

/** The longest a test note is held, and how long it is left to ring after that, in seconds. */
const MOST_HOLD = 4, RINGS = 3;

/** The tool. */
export const ANALYSIS_TOOL: BetaTool = {
  name: 'analyze_sound', eager_input_streaming: true,
  description: `Analyses sound, as you cannot hear it. Changes nothing. Give either
- samples: up to ${MOST_SAMPLES} samples by id or name (list_saved and read_instrument name them). For each: length, loudness, clipping, silence at its ends, its note and how sure that is, the level in each of ten octaves, the strongest partials, how noisy it is, attack and decay, when things start in it, and its course in time; and at which note the song plays it, which makes it faster and shorter or slower and longer than measured. If one voice hums, sings, whistles or plays a melody in it, also that melody: its notes, a guess at its tempo and its likely keys; then addMelody of edit_song writes it. Of one of 6 seconds or more also its music: tempos that fit with the likeliest first, bars, keys and chords bar by bar, as guesses; then useHeard of edit_song makes the song fit it. And its drums (kick, snare or clap, hi-hat, each with its pattern in the bar) and its bass line, if it has them; then addPart of edit_song writes them. Also whether its waves can become a wavetable for WAVE.
- or track, and perhaps against: a track of the song over a few bars: its level, octaves, partials, how wide it is, its first attack, when things start and its course in time, and where another track or the rest of the mix covers it. For loudness and balance alone use measure_song.
- or track and note: that one note played on the track's instrument alone, apart from the song, without the track's volume, pan, sends and lines. It tells the most of a sound you shape with edit_instrument: how far it is in tune, its attack and what it does when let go, its partials and course, which notes that overlap would blur. Use it before and after a change to see what it did, at a note and length the clips play (read_instrument tells them). With against, another track plays the same note, to compare two instruments; tracks that are off or muted can be tested too.
With track, like names a sample to come near to, such as one note of a recorded instrument, or some seconds of a recording where a part stands alone: you get how alike the two are, 0 to 100, whatever their levels, and where they differ. Play the note the sample has. Change the knobs that would mend the largest difference, and measure again: the number is there to climb by, each time the same way. Over about 85 is close, under 50 another sound. Sounds with chorus, noise or slow movement never reach 100. against a track with a note tells the same of that track.
These are numbers, not hearing: say what they suggest (“probably a snare”) as a guess, and what was measured as measured.`,
  input_schema: {
    type: 'object', additionalProperties: false,
    properties: {
      samples: { type: 'array', items: { type: 'string' }, description: `Samples by id or name, at most ${MOST_SAMPLES}.` },
      track: { type: 'string', description: 'A track (id or name), or "mix" for the whole song.' },
      against: { type: 'string', description: 'With a track: another track to compare it with, or "rest" for the rest of the mix. Left out: the rest. With a note: a track that plays the same note.' },
      note: { type: 'string', description: 'With a track: a test note, such as “C4”, or the pitch of a drum. No bars then.' },
      hold: { type: 'number', description: `With a note: how many seconds it is held, up to ${MOST_HOLD}; 1 if left out. What rings on after it is heard too.` },
      velocity: { type: 'integer', description: 'With a note: how hard it is struck, 1 to 100; 80 if left out.' },
      like: { type: 'string', description: 'With a track: a sample (id or name) to compare it with. For bars, of the same music.' },
      likeFrom: { type: 'number', description: 'With like: from which second of the sample; its start if left out.' },
      likeTo: { type: 'number', description: 'With like: up to which second.' },
      bar: { type: 'integer', description: 'With a track: the first bar, from 1. Left out: where most happens.' },
      bars: { type: 'integer', description: 'With a track: how many bars, at most 20 seconds of them.' },
    },
  },
};

/** A test note: the song that plays only it, where in that it starts and ends with what rings on, and how long it is held, in seconds. */
export interface TestNote { song: Song; name: string; pitch: number; at: Stretch; hold: number }
/** A sample to compare with, as it was named, and the seconds of it. */
export interface LikeAsked { sample: string; from?: number; to?: number }
/** What came of that. */
export interface LikeTold { name: string; asked: LikeAsked; pitch: Pitch | null; found: Likeness | null }
/** What is compared: the same note on another track, or a sample. */
export interface TestAsked { test: TestNote; over?: TestNote; like?: LikeAsked }

/** What is asked: samples as they were named, one note on a track's instrument, or pieces of the song over some bars. */
export type AnalysisAsked =
  | { samples: string[] }
  | TestAsked
  | { piece: SongPiece; name: string; over?: { piece: SongPiece; name: string }; at: Stretch; like?: LikeAsked };

/** Reads the sample to compare with. */
export function likeAsked(f: Fields): LikeAsked | undefined {
  const sample = f.optStr('like'), from = f.optNum('likeFrom', 0, 36_000), to = f.optNum('likeTo', 0, 36_000);
  if (sample === undefined) { if (from !== undefined || to !== undefined) throw new ToolInputError('“likeFrom” and “likeTo” need “like”.'); return undefined; }
  if (to !== undefined && to <= (from ?? 0)) throw new ToolInputError('“likeTo” must be after “likeFrom”.');
  return { sample, ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) };
}

/** Reads a test note on a track's instrument, and on another to compare it with: each a song of that alone, at the tempo of the song, in whose second bar the note is played. */
function testNotes(s: Song, f: Fields): TestAsked {
  const t = trackIn(s, f.str('track')), other = f.optStr('against'), o = other === undefined ? undefined : trackIn(s, other), given = f.raw('note'), pitch = pitchGiven(given), hold = f.optNum('hold', 0.05, MOST_HOLD) ?? 1, vel = (f.optNum('velocity', 1, 100) ?? 80) / 100, like = likeAsked(f);
  f.done();
  if (pitch === undefined) throw new ToolInputError(`“note” must be a pitch such as “C4”, not ${JSON.stringify(given)}.`);
  if (o?.id === t.id) throw new ToolInputError('“against” must be another track.');
  const on = (x: Track) => testNoteOn(s, x, pitch, hold, vel);
  return { test: on(t), ...(o ? { over: on(o) } : {}), ...(like ? { like } : {}) };
}

/** That note on one track. */
function testNoteOn(s: Song, t: Track, pitch: number, hold: number, vel: number): TestNote {
  if (!noteRoute(t.instrument).names.length) throw new ToolInputError(`Nothing in the instrument of ${trackName(t)} plays notes, so it cannot play a test note. Analyse the track over some bars instead.`);
  const plain = songFromPatch(withoutLines(t.instrument)), beats = (secs: number) => (secs * s.bpm) / 60, from = plain.beatsPerBar, length = beats(hold + RINGS);
  const song: Song = { ...plain, bpm: s.bpm, tracks: [{ ...plain.tracks[0], id: t.id, vol: 1, pan: 0, clips: [makeClip(from, length, [{ pitch, start: 0, length: beats(hold), vel }])] }] };
  if (!heardTracks(song).length) throw new ToolInputError(`The instrument of ${trackName(t)} has no AUDIO module that sounds, so nothing of it can be heard.`);
  return { song, name: trackName(t), pitch, at: { from, to: from + length }, hold };
}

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
  if (f.has('note')) return testNotes(s, f);
  const key = f.str('track'), other = f.optStr('against'), plan = measurePlan(s, { bar: f.raw('bar'), bars: f.raw('bars') }), asked = likeAsked(f), like = asked ? { like: asked } : {};
  f.done();
  const mix = key.trim().toLowerCase() === 'mix' && !s.tracks.some(t => trackName(t).toLowerCase() === 'mix');
  if (mix) {
    if (other !== undefined) throw new ToolInputError('The whole mix cannot be compared with a part of itself: name a track.');
    return { piece: 'mix', name: 'the whole mix', at: plan.whole, ...like };
  }
  const t = trackIn(s, key), at = plan.of(t);
  if (other === undefined || other.trim().toLowerCase() === 'rest') {
    return { piece: { track: t.id }, name: trackName(t), at, ...like, ...(s.tracks.length > 1 ? { over: { piece: { without: t.id }, name: 'the rest of the mix' } } : {}) };
  }
  const o = trackIn(s, other);
  if (o.id === t.id) throw new ToolInputError('“against” must be another track.');
  return { piece: { track: t.id }, name: trackName(t), over: { piece: { track: o.id }, name: trackName(o) }, at, ...like };
}

/** The first loop that a MULTI of the song plays a sample with, in samples of its file. */
export function loopOf(s: Song, sample: string): Loop | undefined {
  for (const t of s.tracks) for (const m of flatten(t.instrument).modules) for (const z of m.multi?.zones ?? []) if (z.sample === sample && z.loop) return z.loop;
  return undefined;
}

/** A sample analysed. rate: the sample rate of its file, if known; jump: how far its wave jumps where its loop goes round; melody: null if none could be followed, undefined where it was not looked for; waves: whether WAVE can play it as a wavetable. */
export interface AnalysedSampleFacts { id: string; name: string; rate?: number; facts: SoundFacts; jump?: number; melody?: Melody | null; waves?: boolean; /** Its beat and harmony, where it was listened to for them. */ music?: MusicHeard; /** The drums struck in it, sure or not. */ drums?: readonly DrumHit[] }

const db = (v: number) => (v <= FLOOR_DB + 20 ? '-' : `${Math.round(v)}`);
const row = (levels: readonly number[]) => levels.map(db).join(' ');
/** The octaves as they are told. */
const octaveText = (i: number) => `${hzText(OCTAVES[i])} to ${hzText(OCTAVES[i] * 2)}`;
/** How even a spectrum is, in words. The numbers: a saw is under 0.05, white noise about 0.6 to 0.9. */
const characterText = (n: number) => (n < 0.12 ? 'made of tones' : n < 0.35 ? 'tones and noise' : 'mostly noise');
const HOW_TO_READ = `Levels in dB, 0 is as loud as can be, - is nothing. The ten octaves start at ${OCTAVES.map(hzText).join(', ')}. These are numbers, not hearing.`;

/** Attacks told by their times before the rest are only counted, and the fewest for which a tempo is guessed. */
const ATTACKS = 12, RHYTHM = 4;

/** Whether left and right differ, in words. */
const sidesText = (f: SoundFacts) => (f.channels > 1 ? `stereo${f.alike === undefined ? '' : f.alike > 0.99 ? ' (both sides the same)' : `, sides alike ${f.alike.toFixed(2)}`}` : 'mono');
/** What makes up the sound: its octaves, how noisy it is, and its strongest partials. many: of many sounds, whose notes together look like noise, so that this is not told. */
const madeOf = (f: SoundFacts, many = false) => ({
  octaves: row(f.octaves), ...(f.centre ? { centre: hzText(f.centre) } : {}), ...(many ? {} : { character: `${characterText(f.noise)} (${f.noise.toFixed(2)})` }),
  ...(f.partials.length ? { partials: f.partials.map(p => `${hzText(p.hz)} ${Math.round(p.db)}`).join(', ') } : {}),
});
/** When things start in a sound, where there is more than one. */
const startsIn = (f: SoundFacts) => (f.hits.length > 1 ? { startsAt: `${f.hits.slice(0, ATTACKS).map(h => h.at.toFixed(2)).join(', ')} s${f.hits.length > ATTACKS ? ` and ${f.hits.length - ATTACKS} more` : ''}` } : {});
/** The octaves of a sound along the way, as far as there is any. */
const courseOf = (f: SoundFacts) => f.course.filter((_, i) => f.course.slice(i).some(m => m.octaves.some(v => db(v) !== '-'))).map(m => `${m.at.toFixed(2)} s: ${row(m.octaves)}`);

/** What was measured of one sample, as an object of short texts: about 1,500 characters. */
function sampleObject(s: Song, { id, name, rate, facts: f, jump, melody, waves, music, drums }: AnalysedSampleFacts) {
  if (!f.peak) return { sample: name, id, length: timeText(f.secs), level: 'silent' };
  const inSong = sampleInSong(s, id, f.secs);
  const beats = f.hits.length >= RHYTHM && f.secs > 0.8 ? guessBeats(f.secs, s.bpm, s.beatsPerBar, name) : undefined;
  return {
    sample: name, id, ...(inSong.length ? { inTheSong: inSong } : {}),
    length: `${timeText(f.secs)}, ${sidesText(f)}${rate ? `, a file at ${rate} Hz, which can hold nothing above ${hzText(rate / 2)}` : ''}`,
    level: `${f.loudness.toFixed(1)} LUFS, peak ${dbText(f.peak)} dB${f.clipped ? `, cut off flat in ${f.clipped} place${f.clipped === 1 ? '' : 's'}` : ''}`,
    silence: `${timeText(f.before)} before, ${timeText(f.after)} after`,
    ...(melody ? { melody: melodyFacts(melody) } : {}),
    [melody ? 'oneNote' : 'note']: melody ? 'none: it is a melody' : `${pitchWords(f.pitch)}${f.pitch ? (f.pitch.sure ? ' (sure)' : ' (not sure)') : ''}`,
    ...(melody === null ? { melody: 'none that could be followed: it works for one voice at a time, without much noise' } : {}),
    ...(music ? { music: musicFacts(music), ...partFacts(music, drums) } : {}),
    ...(waves ? { wavetable: 'setWavetable of edit_instrument can make one of it' } : {}),
    ...madeOf(f),
    time: `attack ${timeText(f.attack)}, ${f.decay === undefined ? 'never 20 dB quieter than its loudest' : `20 dB quieter ${timeText(f.decay)} after its loudest`}`,
    ...startsIn(f),
    ...(beats && !music?.ways.length ? { ifItIsALoop: `${+beats.beats.toFixed(2)} beats at ${beats.bpm.toFixed(1)} bpm (a guess)` } : {}),
    course: courseOf(f),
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

/** How far a sound falls to count as gone, in dB, and how far below its loudest it has died away. */
const FALLS = 20, DEAD = 40;

/** What a test note does when it is let go, in words. */
function releaseText(f: SoundFacts, hold: number): string {
  const { down, fell } = letGo(f.levels, hold, FALLS);
  if (down >= DEAD) return 'it had died away before it was let go';
  return `${down < 1 ? 'as loud as ever' : `${Math.round(down)} dB below its loudest`} when let go after ${timeText(hold)}, ${fell === undefined ? `and not ${FALLS} dB quieter ${RINGS} s later: it rings on, or never stops` : `then ${FALLS} dB quieter in ${timeText(fell)}`}`;
}

/** How far apart two notes may be to be compared as the same, in semitones. */
const SAME_NOTE = 0.6;

/** How alike a sound is to the one it is to come near to. */
function alikeObject(l: Likeness | null) {
  if (!l) return { alike: 'not known: one of the two is silent' };
  const parts = [`tone ${l.tone}`, ...(l.course === undefined ? [] : [`course in time ${l.course}`]), ...(l.attack === undefined ? [] : [`attack ${l.attack}`])];
  return { alike: `${l.score} of 100 (${parts.join(', ')})`, thisSoundBesideIt: l.differs.length ? l.differs.map(d => d.text) : ['no difference worth telling'] };
}
/** The same beside a sample. note: the pitch that was played, to warn where the sample has another. */
function likeObject({ name, asked, pitch, found }: LikeTold, note?: number) {
  const at = asked.from === undefined && asked.to === undefined ? '' : `, ${asked.from ?? 0} s to ${asked.to === undefined ? 'its end' : `${asked.to} s`}`;
  return { like: { sample: `${name}${at}`, ...alikeObject(found),
    ...(note !== undefined && pitch?.sure && Math.abs(pitch.note - note) > SAME_NOTE ? { note: `the sample sounds at ${pitchWords(pitch)}: play that note for a fair comparison` } : {}) } };
}

/** What was measured of a test note. over: another track that played it; like: the sample it was compared with. */
export function testNoteText(note: TestNote, f: SoundFacts, over?: { note: TestNote; facts: SoundFacts; found: Likeness | null }, like?: LikeTold): string {
  return JSON.stringify({ ...testNoteObject(note, f), ...(like ? likeObject(like, note.pitch) : {}), ...(over ? { against: { ...testNoteObject(over.note, over.facts), ...alikeObject(over.found) } } : {}),
    howToRead: `${HOW_TO_READ} The track's volume, pan, sends and lines are left out, and knobs with a line stand at their own values.` });
}

/** The same for one of them, as an object. */
function testNoteObject({ song, name, pitch, hold }: TestNote, f: SoundFacts) {
  const played = { sound: `${noteName(pitch - 60)} on the instrument of ${name} (${song.tracks[0].id}), by itself` };
  if (!f.peak) return { ...played, level: 'silent: at this note, held this long, nothing comes out' };
  return {
    ...played, level: `${f.loudness.toFixed(1)} LUFS, peak ${dbText(f.peak)} dB, ${sidesText(f)}`,
    note: `${pitchWords(f.pitch)}${f.pitch ? (f.pitch.sure ? ' (sure)' : ' (not sure)') : ''}`,
    ...madeOf(f), attack: timeText(f.attack), release: releaseText(f, hold), ...startsIn(f), course: courseOf(f),
  };
}

/** What was measured of a piece of the song, and of another over the same bars. */
export function pieceText(s: Song, asked: Extract<AnalysisAsked, { piece: SongPiece }>, of: SoundFacts, over?: SoundFacts, like?: LikeTold): string {
  const one = (name: string, f: SoundFacts) => ({ sound: name, level: f.peak ? `${f.loudness.toFixed(1)} LUFS, peak ${dbText(f.peak)} dB` : 'silent', octaves: row(f.octaves), ...(f.centre ? { centre: hzText(f.centre) } : {}) });
  const covered = over && of.peak ? coveredIn(of.octaves, over.octaves) : [];
  return JSON.stringify({
    analysed: barsText(s, asked.at), ...one(asked.name, of),
    ...(of.peak ? { sides: sidesText(of), ...madeOf(of, true), firstAttack: timeText(of.attack), ...startsIn(of), course: courseOf(of) } : {}),
    ...(like ? likeObject(like) : {}),
    ...(over && asked.over ? {
      against: one(asked.over.name, over),
      covered: covered.length ? covered.map(c => `${octaveText(c.octave)}: ${asked.over!.name} is ${Math.abs(c.louder) < 1 ? 'as loud' : `${Math.abs(Math.round(c.louder))} dB ${c.louder > 0 ? 'louder' : 'quieter'}`}`) : `Nowhere: where ${asked.name} is loud, ${asked.over.name} is quieter.`,
    } : {}),
    howToRead: `${HOW_TO_READ} Averages over the bars: sounds that take turns do not cover each other, however loud. Partials are of all the notes around the loudest moment; for one sound by itself give a note.`,
  });
}

/** One line on a sample, for a question that tells of many. */
export function sampleLine({ name, facts: f }: AnalysedSampleFacts): string {
  if (!f.peak) return `“${name}”: silent`;
  const top = f.octaves.indexOf(Math.max(...f.octaves)), words = pitchWords(f.pitch);
  return `“${name}”: ${timeText(f.secs)}, ${f.pitch?.sure ? words : words[0].toLowerCase() + words.slice(1)}, ${characterText(f.noise)}, strongest ${octaveText(top)}, centre ${hzText(f.centre ?? 0)}, attack ${timeText(f.attack)}${f.decay === undefined ? '' : `, falls 20 dB in ${timeText(f.decay)}`}`;
}
