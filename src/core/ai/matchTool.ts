// The assistant's tool that matches an instrument to a recorded sound by trying its knobs. Here are the tool, the check of its input and the words for what
// came of it; core/soundMatch.ts is the search, and ai/instrumentMatcher.ts does the work. See decision 162.
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import type { Likeness } from '../analysis/likeness';
import { trackName, type Song, type Track } from '../song';
import { noteRoute } from '../songPlayback';
import { shapingKnobs, type Match, type ShapingKnob } from '../soundMatch';
import { likeAsked, type LikeAsked } from './analysisTool';
import { Fields } from './opFields';
import { pitchOf } from './operations';
import { ToolInputError, trackIn } from './toolInput';

/** The most instruments that can be named to start from. */
const MOST_STARTS = 12;

/** The tool. */
export const MATCH_TOOL: BetaTool = {
  name: 'match_sound', eager_input_streaming: true,
  description: `Turns the knobs of a track's instrument until one note on it sounds as much as it can like one note of a sample. It plays a few hundred notes silently, compares each with the sample as analyze_sound does with like, and keeps the settings that come nearest. That finds envelopes, filters, mixes of oscillators and effects better than you can by turning knobs a few at a time, but it changes no cables and no waveforms, and does not choose models or tunings: so first choose or build an instrument whose modules can make such a sound, then call this, and then judge what is still different and change the patch if need be. Use it when the user asks for a sound like that of a recording or a sample. The note must sound alone, without other instruments or a voice: a sample of one note, or likeFrom and likeTo around one, whose places analyze_sound tells as its hits. note is the pitch heard there, which analyze_sound tells too; for a drum, the note that plays it on that instrument. With startFrom it tries several instruments, turns the knobs of the best of them, and gives the track the one that comes nearest, as setInstrument does: name those whose kind of sound is right. With modules it turns only the knobs of these. It takes about a minute, so call it once for a sound, and tell the user before. It returns how alike it was and is, from 0 to 100, what is still different, and the knobs turned with their new values; the song has them already. Above about 85 the two are hard to tell apart in a mix; below 60 the instrument cannot make that sound. The number says nothing of notes other than this one: tell the user to listen.`,
  input_schema: {
    type: 'object', additionalProperties: false,
    properties: {
      track: { type: 'string', description: 'The track (id or name) whose instrument is matched.' },
      like: { type: 'string', description: 'The sample (id or name) with the sound to come near to.' },
      likeFrom: { type: 'number', description: 'Where the note begins in the sample, in seconds.' },
      likeTo: { type: 'number', description: 'Where it ends.' },
      note: { type: ['string', 'number'], description: 'The note to play, such as "A2", or as MIDI counts.' },
      startFrom: { type: 'array', items: { type: 'string' }, description: `Names of instruments to try, built-in or saved, at most ${MOST_STARTS}. The track's own is not tried then, unless it is named "own".` },
      modules: { type: 'array', items: { type: 'string' }, description: 'Ids of the modules on the rack of the track whose knobs may be turned; all if left out. Not with startFrom.' },
    },
    required: ['track', 'like', 'note'],
  },
};

/** What is asked for. */
export interface MatchAsk { track: Track; like: LikeAsked; pitch: number; startFrom?: string[]; only?(k: ShapingKnob): boolean }

/** Reads the tool's input for a song. */
export function matchAsked(s: Song, input: unknown): MatchAsk {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ToolInputError('The input must be an object.');
  const f = new Fields(input as Record<string, unknown>, MATCH_TOOL.name), track = trackIn(s, f.str('track')), like = likeAsked(f), given = f.raw('note'), pitch = pitchOf(given);
  const startFrom = f.has('startFrom') ? f.strings('startFrom') : undefined, modules = f.has('modules') ? f.strings('modules') : undefined;
  f.done();
  if (!like) throw new ToolInputError('“like” must name a sample.');
  if (pitch === undefined) throw new ToolInputError(`“note” must be a pitch such as “C4”, not ${JSON.stringify(given)}.`);
  if (track.isGroup) throw new ToolInputError(`${trackName(track)} is a group: name a track that plays notes.`);
  if (startFrom) {
    if (modules) throw new ToolInputError('“modules” are of the instrument of the track, so they do not go with “startFrom”.');
    if (!startFrom.length || startFrom.length > MOST_STARTS) throw new ToolInputError(`“startFrom” must name 1 to ${MOST_STARTS} instruments.`);
    return { track, like, pitch, startFrom };
  }
  if (!noteRoute(track.instrument).names.length) throw new ToolInputError(`Nothing in the instrument of ${trackName(track)} plays notes. Give it one first, or name some in “startFrom”.`);
  const knobs = shapingKnobs(track.instrument), unknown = modules?.find(id => !knobs.some(k => k.module === id));
  if (unknown !== undefined) throw new ToolInputError(`No module “${unknown}” with knobs that shape the sound is on the rack of ${trackName(track)}. Those that have some: ${[...new Set(knobs.map(k => k.module))].join(', ')}.`);
  if (!knobs.length) throw new ToolInputError(`The instrument of ${trackName(track)} has no knobs that shape its sound.`);
  return { track, like, pitch, ...(modules ? { only: (k: ShapingKnob) => modules.includes(k.module) } : {}) };
}

const alike = ({ score, tone, course, attack }: Likeness) => `${score} (tone ${tone}${course === undefined ? '' : `, course ${course}`}${attack === undefined ? '' : `, attack ${attack}`})`;

/** What is told of it. stopped: the time ran out. */
export function matchedText({ before, now, turned, patch, from, tries, note }: Match, other: boolean, stopped: boolean): string {
  const value = (k: ShapingKnob) => { const v = k.at.in(patch)?.modules.find(m => m.id === k.module)?.params[k.param.id] ?? k.param.def; return k.param.fmt ? `${+v.toPrecision(4)} (${k.param.fmt(v)})` : `${+v.toPrecision(4)}`; };
  return [
    `Alike before: ${alike(before)}. Now: ${alike(now)}. ${tries} notes were played, with the key held ${note.hold.toFixed(2)} s.${stopped ? ' The time ran out: calling it again goes on from here.' : ''}`,
    ...(other ? [`The track has the instrument “${from.name}” now.`] : []),
    now.differs.length ? `Still different, as the instrument beside the sample: ${now.differs.map(d => d.text).join('; ')}.` : 'Nothing stands out as different.',
    turned.length ? `Knobs turned: ${turned.map(k => `${k.at.prefix}${k.module}.${k.param.id} = ${value(k)}`).join('; ')}.` : 'No knob makes it more alike, so none was turned.',
  ].join('\n');
}
