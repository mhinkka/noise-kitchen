// The assistant's operations that copy, cut, mix, fade and fit clips (part of edit_song): copies of a clip, linked or not, splitting a clip at a
// place, the order of the pieces of a recording, the volume and pitch painted along it, the volume, fades, pitch and direction of a recording, and fitting one to the song's tempo. The rules are in core/clipLinks.ts, core/clipCut.ts, core/clipFades.ts and core/audioTime.ts.
import { barAt, barOfBeat, beatOfBar } from '../bars';
import { isAudioClip, MAX_GAIN_DB, MAX_TAKE_SECS, MIN_GAIN_DB, withGainDb } from '../audioClips';
import { MAX_SPEED, MIN_SPEED, shownOf, speedAt, SPEEDS_TEXT, withBpm } from '../audioTime';
import { MAX_SEMIS, semisText, withBack, withSemis } from '../audioTurn';
import { lookOf, showClips } from '../clipLook';
import { splitClips, splitsAt } from '../clipCut';
import { painted, settledLine, withoutLine } from '../clipPainting';
import { withFades } from '../clipFades';
import { asLinks, linkOrigin, unlinkClips, type LinkedCopy } from '../clipLinks';
import { gapsClosedIn, putBefore, runOf } from '../clipOrder';
import { bringing, broughtBy, linesCarried, type Brought } from '../lineMoves';
import { stretchToGrid } from '../hitStretch';
import { cutAtAll, hitPlaces, hitsAt, MOST_CUTS, putOnBeat, strongest, type Hit } from '../hits';
import { dbOf, MAX_CLIP_GAIN } from '../levels';
import { bpmOf, guessBeats } from '../loopTempo';
import { tempoAt } from '../songTime';
import type { Melody } from '../analysis/melody';
import type { MusicHeard } from '../analysis/musicHeard';
import { heardMusic } from './heardOps';
import { tuneChoices, tuned, TUNE_TO, type TuneTo } from '../takeTuning';
import { guessUnder, MAX_QUIET, MAX_UNDER, MIN_QUIET, MIN_UNDER, USUAL_QUIET, withoutSilence, type LevelCourse } from '../silence';
import { LINES, MAX_BEND_ST, type LineKind } from '../takeLines';
import { putClip, trackName, type Clip, type Song, type Track } from '../song';
import { copyClips } from '../timeline';
import { Fields } from './opFields';
import { ToolInputError, trackIn } from './toolInput';

/** The names of these operations. */
export const CLIP_OPS = ['copyClip', 'unlinkClip', 'splitClip', 'movePiece', 'closeGaps', 'setFades', 'clipVolume', 'setClipVolumeLine', 'setClipPitchLine', 'fitTempo', 'useHeard', 'transposeRecording', 'tuneRecording', 'reverseRecording', 'splitAtHits', 'removeSilence', 'putOnBeat', 'stretchToBeat', 'showClip'] as const;
/** One of them. */
export type ClipOp = typeof CLIP_OPS[number];
/** Whether an operation is one of them. */
export const isClipOp = (op: string): op is ClipOp => (CLIP_OPS as readonly string[]).includes(op);

/** What analyze_sound found in samples, by their ids; undefined for one it was not called with. */
export interface HeardSamples { hits?(sample: string): readonly Hit[] | undefined; melody?(sample: string): Melody | undefined; levels?(sample: string): LevelCourse | undefined; music?(sample: string): MusicHeard | undefined }

/** Applies one of these to a clip: the song after it, what it did in the user's words, and the ids of the clips it made. heard: what is known of a sample by its sound. */
export function applyClipOp(s: Song, op: ClipOp, { track, clip }: { track: Track; clip: Clip }, f: Fields, { hits, melody, levels, music }: HeardSamples = {}): { song: Song; text: string; made: string[] } {
  const where = `on “${trackName(track)}”`, along = (next: Song) => withLinesAlong(s, next, f);
  if (op === 'copyClip') return copyClip(s, track, clip, f);
  if (op === 'showClip') {
    const as = f.str('as');
    if (as !== 'waves' && as !== 'notes') throw new ToolInputError('“as” must be "waves" or "notes".');
    if (!lookOf(s, [clip.id], clip.id)) throw new ToolInputError(`The clip ${clip.id} looks only one way: waves are for notes played by a MULTI that is all that sounds in its instrument.`);
    return { song: showClips(s, [clip.id], as), text: `Showed a clip ${where} as ${as}`, made: [] };
  }
  if (op === 'unlinkClip') {
    if (!clip.link) throw new ToolInputError(`The clip ${clip.id} is not linked.`);
    return { song: unlinkClips(s, [clip.id]), text: `Unlinked a clip ${where}`, made: [] };
  }
  if (op === 'splitClip') {
    const bar = f.num('bar', 1, 10_000), beat = beatOfBar(s, bar);
    if (!splitsAt(clip, beat)) {
      throw new ToolInputError(`Bar ${bar} is not inside the clip ${clip.id}, which goes from bar ${tidyBar(s, clip.start)} to ${tidyBar(s, clip.start + clip.length)}.`);
    }
    const { song, after } = splitClips(s, [clip.id], beat);
    return { song, text: `Split a clip ${where} at bar ${bar}`, made: after };
  }
  if (op === 'movePiece') {
    const run = runOf([...track.clips].sort((a, b) => a.start - b.start), clip.id), before = f.str('before');
    if (before === clip.id || (before !== 'end' && !run.some(c => c.id === before))) {
      throw new ToolInputError(`“before” must be another clip in the same row without gaps, or "end". ${run.length > 1 ? `The row: ${run.map(c => c.id).join(', ')}.` : 'No other clip touches this one: use moveClip.'}`);
    }
    const moved = putBefore(run, [clip.id], before === 'end' ? null : before);
    return { song: along(moved.reduce((x, c) => putClip(x, track.id, c), s)), text: `Changed the order of clips ${where}`, made: [] };
  }
  if (op === 'closeGaps') {
    const to = f.str('to');
    if (to === clip.id || !track.clips.some(c => c.id === to)) throw new ToolInputError(`“to” must be another clip ${where}.`);
    return { song: along(gapsClosedIn(s, [clip.id, to]).reduce((x, p) => putClip(x, p.trackId, p.clip), s)), text: `Closed the gaps between clips ${where}`, made: [] };
  }
  if (op === 'fitTempo') return fitTempo(s, track, clip, f);
  if (op === 'useHeard') return heardMusic(s, track, clip, f, music);
  if (op === 'tuneRecording') return tuneRecording(s, track, clip, f, melody);
  if (op === 'transposeRecording' || op === 'reverseRecording') {
    if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes. ${op === 'reverseRecording' ? 'Turn it into a recording with record_sound first.' : 'Move them with changeNotes and “transpose”.'}`);
    if (op === 'reverseRecording') {
      const back = f.optBool('on') ?? true;
      return { song: putClip(s, track.id, withBack(clip, back, s)), text: `Turned a recording ${where} ${back ? 'round' : 'forwards again'}`, made: [] };
    }
    const semis = f.num('semitones', -MAX_SEMIS, MAX_SEMIS);
    return { song: putClip(s, track.id, withSemis(clip, semis)), text: `Transposed a recording ${where} by ${semisText(semis)} semitones`, made: [] };
  }
  if (op === 'splitAtHits') return splitAtHits(s, track, clip, f, hits);
  if (op === 'removeSilence') return removeSilence(s, track, clip, f, levels);
  if (op === 'putOnBeat') return onTheBeat(s, track, clip, f);
  if (op === 'stretchToBeat') return stretchToBeat(s, track, clip, f, hits);
  if (op === 'clipVolume') {
    if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes; only recordings have a volume of their own. For notes, change their velocity with changeNotes, or the track with mix.`);
    const db = f.num('volume', MIN_GAIN_DB, MAX_GAIN_DB);
    return { song: putClip(s, track.id, withGainDb(clip, db)), text: `Set a recording ${where} to ${db} dB`, made: [] };
  }
  if (op === 'setClipVolumeLine' || op === 'setClipPitchLine') return clipLine(s, op, track, clip, f);
  if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes; only recordings fade. For notes, draw a line for the volume of the track with setLine.`);
  const fadeIn = f.optNum('in', 0, MAX_TAKE_SECS), fadeOut = f.optNum('out', 0, MAX_TAKE_SECS);
  if (fadeIn === undefined && fadeOut === undefined) throw new ToolInputError('setFades needs “in” or “out”, in seconds.');
  return { song: putClip(s, track.id, withFades(clip, { in: fadeIn, out: fadeOut })), text: `Changed the fades of a recording ${where}`, made: [] };
}

/** The most points a line may be given, and the softest a point says in decibels: from there down is silence. */
const MOST_POINTS = 500, SILENCE_DB = -60;

/** Puts a recording in tune, by the melody analyze_sound found in it. */
function tuneRecording(s: Song, track: Track, clip: Clip, f: Fields, melody?: (sample: string) => Melody | undefined) {
  if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes, which are in tune: change them with changeNotes.`);
  const can = tuneChoices(s), to = (f.optStr('to') ?? can[0]) as TuneTo, strength = f.optNum('strength', 10, 100) ?? 100;
  if (!TUNE_TO.includes(to)) throw new ToolInputError(`“to” must be one of ${TUNE_TO.map(t => `"${t}"`).join(', ')}.`);
  if (!can.includes(to)) throw new ToolInputError(`The song has no ${to === 'key' ? 'key: set it with setKey first' : 'chords there'}, or use "semitones" for the nearest note of the keyboard.`);
  if (!melody?.(clip.audio.sample)) throw new ToolInputError(`No melody of the sample ${clip.audio.sample} is known: call analyze_sound with it first. If it tells of no melody, it cannot be put in tune.`);
  const done = tuned(s, [clip.id], melody, { to, strength: strength / 100 });
  if (!done.notes && done.late) throw new ToolInputError(`Only the first three minutes of a recording are listened to, and the clip ${clip.id} plays what comes after them.`);
  if (!done.notes) throw new ToolInputError(`The part of the recording that the clip ${clip.id} plays has no notes that are sure.`);
  if (done.same) throw new ToolInputError(`Its ${done.notes} notes are in tune already, on average ${Math.round(done.off * 100)} cents off.`);
  return { song: done.song, text: `Put ${done.notes === 1 ? 'a note' : `${done.notes} notes`} of a recording on “${trackName(track)}” in tune`, made: [] };
}

/** A gain given in decibels. */
const gainFrom = (db: number) => (db <= SILENCE_DB ? 0 : 10 ** (db / 20));

/** Paints the volume or the pitch along a recording, from the first point given to the last, or clears it. */
function clipLine(s: Song, op: 'setClipVolumeLine' | 'setClipPitchLine', track: Track, clip: Clip, f: Fields) {
  const kind: LineKind = op === 'setClipPitchLine' ? 'bends' : 'levels', { name, downOf } = LINES[kind];
  const where = `on “${trackName(track)}”`, list = f.list('points');
  if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes; only recordings have a ${name} painted along them. ${kind === 'bends' ? 'For notes, change them with changeNotes.' : 'For notes, change their velocity, or draw a line for the volume of the track with setLine.'}`);
  if (!list.length) {
    if (!clip.audio[kind]) throw new ToolInputError(`No ${name} is painted on the clip ${clip.id}.`);
    return { song: putClip(s, track.id, withoutLine(clip, kind)), text: `Cleared the painted ${name} of a recording ${where}`, made: [] };
  }
  if (list.length === 1 || list.length > MOST_POINTS) throw new ToolInputError(`${op} takes 2 to ${MOST_POINTS} points, or none to clear it.`);
  const end = clip.start + clip.length, spots = list.map((x, i) => {
    const p = new Fields((x && typeof x === 'object' && !Array.isArray(x) ? x : {}) as Record<string, unknown>, `${op}, point ${i + 1}`);
    const bar = p.num('bar', 1, 10_000), value = kind === 'bends' ? p.num('semitones', -MAX_BEND_ST, MAX_BEND_ST) : gainFrom(p.num('volume', SILENCE_DB, dbOf(MAX_CLIP_GAIN))), beat = beatOfBar(s, bar);
    p.done();
    if (beat < clip.start - 1e-3 || beat > end + 1e-3) throw new ToolInputError(`Bar ${bar} is not in the clip ${clip.id}, which goes from bar ${tidyBar(s, clip.start)} to ${tidyBar(s, end)}.`);
    return { beat, down: downOf(value) };
  });
  if (spots.some((p, i) => i && p.beat < spots[i - 1].beat)) throw new ToolInputError('The points must be in order, from the first bar to the last.');
  const drawn = settledLine(spots.slice(1).reduce((c, p, i) => painted(c, s, spots[i], p, kind), clip), kind);
  return { song: putClip(s, track.id, drawn), text: `Painted the ${name} of a recording ${where}`, made: [] };
}

/** A beat as a bar, for a message. */
const tidyBar = (s: Song, beat: number) => Math.round(barOfBeat(s, beat) * 1000) / 1000;

/** Splits a recording at its hits, all or the strongest. */
function splitAtHits(s: Song, track: Track, clip: Clip, f: Fields, hits?: (sample: string) => readonly Hit[] | undefined) {
  if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes; only recordings have hits.`);
  const most = f.optNum('most', 1, MOST_CUTS) ?? MOST_CUTS, known = hits?.(clip.audio.sample);
  if (!known) throw new ToolInputError(`The hits of ${clip.id} are not known yet: call analyze_sound with its sample “${clip.audio.sample}” first.`);
  const beats = strongest(hitPlaces(clip, s, known), Math.floor(most)).map(p => p.beat);
  if (!beats.length) throw new ToolInputError(`No hit was found inside the clip ${clip.id}. Split it at bars with splitClip instead.`);
  const { song, parts } = cutAtAll(s, [{ id: clip.id, beats }]);
  return { song, text: `Split a recording on “${trackName(track)}” at ${beats.length === 1 ? 'a hit' : `${beats.length} hits`}`, made: parts };
}

/** Takes the silence out of a recording: what sounds stays where it was. */
function removeSilence(s: Song, track: Track, clip: Clip, f: Fields, levels?: (sample: string) => LevelCourse | undefined) {
  if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes; only recordings have silence to take out.`);
  const known = levels?.(clip.audio.sample), least = f.optNum('atLeast', MIN_QUIET, MAX_QUIET) ?? USUAL_QUIET, asked = f.optNum('under', MIN_UNDER, MAX_UNDER);
  if (!known) throw new ToolInputError(`The sound of ${clip.id} is not known yet: call analyze_sound with its sample “${clip.audio.sample}” first.`);
  const under = asked ?? guessUnder([known]), done = withoutSilence(s, [clip.id], levels!, { under, least });
  if (done.silent) throw new ToolInputError(`All that the clip ${clip.id} plays is more than ${under} dB below the loudest of its recording. Give a larger “under”, or remove the clip.`);
  if (!done.gone) throw new ToolInputError(`Nothing in the clip ${clip.id} is ${under} dB below the loudest of its recording for ${least} seconds. A smaller “under” or “atLeast” finds more.`);
  if (done.parts.length > MOST_CUTS) throw new ToolInputError(`That would leave ${done.parts.length} pieces, and ${MOST_CUTS} is the most. Give a larger “atLeast”.`);
  return { song: done.song, text: `Took ${done.gone === 1 ? 'a silence' : `${done.gone} silences`} (${done.secs.toFixed(1)} seconds) out of a recording on “${trackName(track)}”`, made: done.parts.slice(1) };
}

/** The recordings of a track from one to another, or only the one, and the grid they are put on. */
function rowAndGrid(track: Track, clip: Clip, f: Fields): { ids: string[]; grid: number; what: string } {
  const grid = f.num('grid', 1 / 8 - 1e-3, 16), to = f.has('to') ? f.str('to') : clip.id, last = track.clips.find(c => c.id === to);
  if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes: quantize them with changeNotes.`);
  if (!last || last.start < clip.start) throw new ToolInputError(`“to” must be a later clip on “${trackName(track)}”.`);
  const ids = track.clips.filter(c => isAudioClip(c) && c.start >= clip.start && c.start <= last.start).map(c => c.id);
  return { ids, grid, what: `${ids.length === 1 ? 'a recording' : `${ids.length} recordings`} on “${trackName(track)}”` };
}

/** Puts a recording on the grid, or all from it to another. */
function onTheBeat(s: Song, track: Track, clip: Clip, f: Fields) {
  const { ids, grid, what } = rowAndGrid(track, clip, f);
  return { song: putOnBeat(s, ids, grid), text: `Put ${what} on the beat`, made: [] };
}

/** Stretches a recording, or all from it to another, so that their hits come to the grid. */
function stretchToBeat(s: Song, track: Track, clip: Clip, f: Fields, hits?: (sample: string) => readonly Hit[] | undefined) {
  const { ids, grid, what } = rowAndGrid(track, clip, f), share = (f.optNum('share', 0, 100) ?? 70) / 100;
  const unknown = track.clips.find(c => ids.includes(c.id) && !hits?.(c.audio!.sample));
  if (unknown) throw new ToolInputError(`The hits of ${unknown.id} are not known yet: call analyze_sound with its sample “${unknown.audio!.sample}” first.`);
  const song = stretchToGrid(s, ids, id => hitsAt(hits!(id)!, share), grid);
  if (song === s) throw new ToolInputError('Nothing to stretch: no hit was found inside, or all are on that grid already.');
  return { song, text: `Stretched ${what} to the beat`, made: [] };
}

/** The most copies made at once. */
const MOST_COPIES = 200;

/** The song after clips were moved or copied, with the lines under them, unless the operation says “lines: false”. */
export const withLinesAlong = (before: Song, after: Song, f: Fields, brought?: ReadonlyMap<string, Brought>) => ((f.optBool('lines') ?? true) ? linesCarried(before, after, brought) : after);

/** Puts copies of a clip at the starts of bars, linked to it if asked to. */
function copyClip(s: Song, from: Track, clip: Clip, f: Fields): { song: Song; text: string; made: string[] } {
  const bars = f.list('bars'), linked = f.optBool('linked') ?? false, to = f.has('track') ? trackIn(s, f.str('track')) : from;
  if (!bars.length || bars.length > MOST_COPIES || bars.some(b => typeof b !== 'number' || !(b >= 1 && b <= 10_000))) throw new ToolInputError(`copyClip needs “bars”, a list of 1 to ${MOST_COPIES} bars to put copies at.`);
  if (to.isGroup) throw new ToolInputError(`“${trackName(to)}” is a group, which has no clips.`);
  if (linked && isAudioClip(clip)) throw new ToolInputError('Only clips of notes can be linked. Copies of a recording play the same sample anyway.');
  const [made] = bringing(s, [{ trackId: from.id, clip }]);
  const plain = (bars as number[]).flatMap(bar => copyClips([{ ...made, trackId: to.id, clip: { ...clip, start: beatOfBar(s, bar) } }]));
  const copies: LinkedCopy[] = linked ? asLinks(s, plain, plain.map(() => clip.id)) : plain;
  return {
    song: withLinesAlong(s, copies.reduce((x, p) => putClip(linkOrigin(x, p), p.trackId, p.clip), s), f, broughtBy(copies)), made: copies.map(p => p.clip.id),
    text: `Copied a clip ${`on “${trackName(from)}”`} to ${bars.length === 1 ? `bar ${bars[0]}` : `${bars.length} places`}${to === from ? '' : ` on “${trackName(to)}”`}${linked ? ', linked' : ''}`,
  };
}

/** Fits a recording to the song's tempo, or gives it its own speed back. */
function fitTempo(s: Song, track: Track, clip: Clip, f: Fields): { song: Song; text: string; made: string[] } {
  const where = `on “${trackName(track)}”`, own = f.optBool('own'), given = f.optNum('beats', 0.25, 10_000), shown = shownOf(clip, s);
  if (!isAudioClip(clip) || !shown) throw new ToolInputError(`The clip ${clip.id} holds no recording; notes follow the tempo as they are.`);
  if (own) {
    if (given !== undefined) throw new ToolInputError('fitTempo takes “beats” or “own”, not both.');
    return { song: putClip(s, track.id, withBpm(clip, undefined, s)), text: `Gave a recording ${where} its own speed back`, made: [] };
  }
  const here = tempoAt(s, shown.from), { beats, bpm } = given === undefined ? guessBeats(shown.secs, here, barAt(s, shown.from).length) : { beats: given, bpm: bpmOf(given, shown.secs) };
  const speed = speedAt(s, shown.from, bpm), n = Math.round(beats * 100) / 100;
  if (speed < MIN_SPEED || speed > MAX_SPEED) {
    throw new ToolInputError(`${n} beats would make it ${Math.round(bpm)} bpm, too far from the song’s ${Math.round(here)}: a recording can go ${SPEEDS_TEXT}.`);
  }
  return { song: putClip(s, track.id, withBpm(clip, bpm, s)), text: `Fitted a recording ${where} to the tempo, as ${n} beats`, made: [] };
}
